import axios, { CanceledError } from 'axios'
import type {
  AxiosError,
  AxiosInstance,
  InternalAxiosRequestConfig,
} from 'axios'
import {
  authKeys,
  handleSessionFailure,
  isSessionTokenError,
  getStoredAccessToken,
  setStoredAccessToken,
} from '#/features/auth/auth.session'
import { AuthService } from '#/features/auth/auth.service'
import { useAuthStore } from '#/features/auth/auth.store'
import type { PermissionCode, TokenResponse } from '#/features/auth/auth.types'
import {
  isPracticeRefusal,
  isPracticeWrite,
  practiceRefusal,
} from '#/features/practice/practice.guard'
import { isPracticing } from '#/features/practice/practice.store'
import { queryClient } from './query-client'

interface SessionRequestConfig extends InternalAxiosRequestConfig {
  _retry?: boolean
  _sessionVersion?: number
}

const isAuthRoute = (url: string | undefined) => /\/auth\//.test(url ?? '')

const rereadAccount = () =>
  queryClient.invalidateQueries({ queryKey: authKeys.me(), exact: true })

/**
 * A 403 `permission_required` for a permission this page still thinks the
 * account holds in that group: a role was changed since. Once the page's copy
 * lacks it too, the account is not read again, so a refused request can't loop.
 */
function isStalePermission(error: AxiosError) {
  if (error.response?.status !== 403) return false
  const body = error.response.data as
    | { code?: unknown; permission?: unknown; groupId?: unknown }
    | null
    | undefined
  if (
    body?.code !== 'permission_required' ||
    typeof body.permission !== 'string' ||
    typeof body.groupId !== 'number'
  )
    return false
  const membership = useAuthStore
    .getState()
    .user?.memberships.find((m) => m.groupId === body.groupId)
  return Boolean(
    membership?.permissions.includes(body.permission as PermissionCode),
  )
}

let refreshRequest: { version: number; promise: Promise<void> } | null = null

// The routes that set or clear the refresh cookie.
const isAuthMutation = (url: string | undefined) =>
  /\/auth\/(register|login|refresh|logout|logout-all|delete-account)(?:[/?]|$)/.test(
    url ?? '',
  )

const needsBearer = (url: string | undefined) =>
  /\/auth\/(logout-all|delete-account)(?:[/?]|$)/.test(url ?? '')

const isRefreshInProgress = (error: unknown) =>
  axios.isAxiosError<{ code?: unknown } | null | undefined>(error) &&
  error.response?.status === 409 &&
  error.response.data?.code === 'REFRESH_IN_PROGRESS'

// Shared by every tab of this app, so only one refreshes at a time.
const REFRESH_LOCK = 'cocalendar:refresh'

async function requestRefresh() {
  try {
    return await AuthService.REFRESH()
  } catch (error) {
    if (!isRefreshInProgress(error)) throw error
    // Another tab is rotating the cookie. Shortly the browser holds the new one.
    await new Promise((resolve) =>
      setTimeout(resolve, 250 + Math.random() * 250),
    )
    return AuthService.REFRESH()
  }
}

async function lockedRefresh(): Promise<TokenResponse> {
  // Older browsers and the test environment have no Web Locks.
  const locks = navigator.locks as LockManager | null | undefined
  return locks
    ? await locks.request(REFRESH_LOCK, requestRefresh)
    : requestRefresh()
}

/**
 * Trades the refresh cookie for a new access token. Concurrent callers in the
 * same session version share one request.
 */
export function refreshSession(): Promise<void> {
  const version = useAuthStore.getState().version
  if (refreshRequest?.version === version) return refreshRequest.promise

  const promise = lockedRefresh()
    .then((data) => {
      if (version !== useAuthStore.getState().version) return
      setStoredAccessToken(data.accessToken, data.access_expires_in)
      // A role change reaches an open tab here, within one token lifetime. A
      // reload is already reading the account, so it is left alone.
      if (!queryClient.isFetching({ queryKey: authKeys.me(), exact: true }))
        void rereadAccount()
    })
    .catch((refreshError: unknown) => {
      if (
        version === useAuthStore.getState().version &&
        !axios.isCancel(refreshError)
      ) {
        handleSessionFailure(
          refreshError,
          queryClient,
          useAuthStore.getState().status !== 'checking',
        )
      }
      throw refreshError
    })
    .finally(() => {
      // An older refresh finishing must not clear a newer refresh promise.
      if (refreshRequest?.promise === promise) refreshRequest = null
    })

  refreshRequest = { version, promise }
  return promise
}

// The API sits on the same origin, so the refresh cookie rides along.
export const api: AxiosInstance = axios.create({
  baseURL: '/api',
  timeout: 30_000,
  withCredentials: true,
  headers: { 'Content-Type': 'application/json' },
})

api.interceptors.request.use((config: SessionRequestConfig) => {
  // The API's CSRF check rejects the cookie routes without it: a cross-site
  // form can't set this header.
  if (isAuthRoute(config.url))
    config.headers.set('X-Requested-With', 'XMLHttpRequest')

  // A practice run saves nothing: a write stops here, before it is sent.
  if (isPracticing() && isPracticeWrite(config)) throw practiceRefusal(config)

  // Keep the original session version when replaying a request after refresh.
  config._sessionVersion ??= useAuthStore.getState().version
  if (config._sessionVersion !== useAuthStore.getState().version) {
    throw new CanceledError('Session changed')
  }

  // Block protected requests while login/logout/refresh changes the cookies.
  if (
    queryClient.isMutating({ mutationKey: authKeys.all }) > 0 &&
    !isAuthMutation(config.url)
  ) {
    throw new CanceledError('Authentication is changing')
  }

  // logout-all and delete-account are the cookie routes that also need the
  // bearer token.
  if (!isAuthMutation(config.url) || needsBearer(config.url)) {
    const accessToken = getStoredAccessToken()
    config.headers.set(
      'Authorization',
      accessToken ? `Bearer ${accessToken}` : undefined,
    )
  }

  return config
})

api.interceptors.response.use(
  (response) => {
    const config = response.config as SessionRequestConfig

    // An old account's response must not enter the current account's cache.
    if (config._sessionVersion !== useAuthStore.getState().version) {
      throw new CanceledError('Session changed')
    }

    return response
  },
  async (error: AxiosError) => {
    const request = error.config as SessionRequestConfig | undefined

    // Recovery needs the original request; canceled work must stay canceled.
    if (!request || axios.isCancel(error)) return Promise.reject(error)
    // Made in this page, not by the API: nothing below applies to it.
    if (isPracticeRefusal(error)) return Promise.reject(error)

    // Ignore failures from a session that has already been replaced.
    if (request._sessionVersion !== useAuthStore.getState().version) {
      return Promise.reject(new CanceledError('Session changed'))
    }

    if (isStalePermission(error)) {
      void rereadAccount()
      return Promise.reject(error)
    }

    // Recover expired tokens; ordinary permission failures must not refresh.
    if (!isSessionTokenError(error) || isAuthMutation(request.url))
      return Promise.reject(error)

    // All requests, including queued ones, get at most one replay.
    if (request._retry) {
      handleSessionFailure(
        error,
        queryClient,
        useAuthStore.getState().status !== 'checking',
      )
      return Promise.reject(error)
    }

    request._retry = true

    // If the token changed since this request left, a refresh already finished:
    // replay with it instead of spending the refresh cookie again.
    const sentToken = String(request.headers.Authorization ?? '').replace(
      /^Bearer /,
      '',
    )
    const storedToken = getStoredAccessToken()
    if (storedToken && storedToken !== sentToken) return api(request)

    // Replay with the refreshed access token; the request guard rechecks its version.
    await refreshSession()
    return api(request)
  },
)

export default api
