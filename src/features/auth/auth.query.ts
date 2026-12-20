import {
  useIsMutating,
  useMutation,
  useQuery,
  useQueryClient,
} from '@tanstack/react-query'
import type { QueryClient } from '@tanstack/react-query'
import type { AxiosError } from 'axios'
import { useSyncExternalStore } from 'react'
import { refreshSession } from '#/lib/axios'
import { AuthService } from './auth.service'
import type {
  ChangePasswordDto,
  DeleteAccountDto,
  ForgotPasswordDto,
  LoginDto,
  RegisterDto,
  ResetPasswordDto,
} from './auth.schema'
import { useAuthStore } from './auth.store'
import {
  authKeys,
  endSession,
  getStoredAccessToken,
  hasStoredSession,
  invalidateSessionWork,
  isAccessTokenExpiring,
  publishSessionChange,
  setStoredAccessToken,
  setStoredSession,
  subscribeToSession,
} from './auth.session'
import type { SessionResponse } from './auth.session'
import type { LoginResponse, MessageResponse } from './auth.types'

export { authKeys } from './auth.session'

const SCOPE_ID = 'auth-session'
// How long a /user/me answer counts as fresh.
const SESSION_STALE_MS = 3 * 60_000

/** Keeps the token from a login or register answer, if it is still current. */
function startSession(
  response: LoginResponse,
  version: number,
  client: QueryClient,
) {
  if (version !== useAuthStore.getState().version) return
  setStoredAccessToken(response.accessToken, response.access_expires_in)
  setStoredSession()
  publishSessionChange('login')
  // The cached "signed out" answer would otherwise count as fresh and
  // /user/me would not run once this mutation settles.
  void client.resetQueries({ queryKey: authKeys.me(), exact: true })
}

export const useLoginMutation = () => {
  const client = useQueryClient()
  return useMutation<LoginResponse, AxiosError, LoginDto>({
    mutationKey: authKeys.all,
    scope: { id: SCOPE_ID },
    mutationFn: async (credentials: LoginDto) => {
      const version = invalidateSessionWork(client)
      const response = await AuthService.LOGIN(credentials)
      startSession(response, version, client)
      return response
    },
  })
}

export const useRegisterMutation = () => {
  const client = useQueryClient()
  return useMutation<LoginResponse, AxiosError, RegisterDto>({
    mutationKey: authKeys.all,
    scope: { id: SCOPE_ID },
    mutationFn: async (body: RegisterDto) => {
      const version = invalidateSessionWork(client)
      const response = await AuthService.REGISTER(body)
      startSession(response, version, client)
      return response
    },
  })
}

export const useLogoutAllMutation = () => {
  const client = useQueryClient()
  return useMutation<MessageResponse, AxiosError, void>({
    mutationKey: authKeys.all,
    scope: { id: SCOPE_ID },
    mutationFn: async (): Promise<MessageResponse> => {
      // Unlike a plain logout this must reach the server. If it fails, the
      // other devices are still signed in, so this one stays signed in too.
      if (isAccessTokenExpiring()) await refreshSession()
      const response = await AuthService.LOGOUT_ALL()
      endSession('logout', client)
      return response
    },
  })
}

export const useDeleteAccountMutation = () => {
  const client = useQueryClient()
  return useMutation<MessageResponse, AxiosError, DeleteAccountDto>({
    mutationKey: authKeys.all,
    scope: { id: SCOPE_ID },
    mutationFn: async (body): Promise<MessageResponse> => {
      if (isAccessTokenExpiring()) await refreshSession()
      const response = await AuthService.DELETE_ACCOUNT(body)
      endSession('logout', client)
      return response
    },
  })
}

export const useLogoutMutation = () => {
  const client = useQueryClient()
  return useMutation<MessageResponse, AxiosError, void>({
    mutationKey: authKeys.all,
    scope: { id: SCOPE_ID },
    mutationFn: async (): Promise<MessageResponse> => {
      const version = invalidateSessionWork(client)
      try {
        // Revoking the refresh cookie is best effort: this device signs out
        // even when the server can't be reached or the cookie already expired.
        return await AuthService.LOGOUT()
      } catch {
        return { message: 'Signed out on this device.' }
      } finally {
        if (version === useAuthStore.getState().version)
          endSession('logout', client)
      }
    },
  })
}

export const useRequestResetPasswordLink = () =>
  useMutation<MessageResponse, AxiosError, ForgotPasswordDto>({
    mutationKey: ['password-reset-link'],
    mutationFn: AuthService.FORGOT_PASSWORD,
  })

export const useResetPasswordMutation = () =>
  useMutation<MessageResponse, AxiosError, ResetPasswordDto>({
    mutationKey: ['reset-password'],
    gcTime: 0,
    mutationFn: AuthService.RESET_PASSWORD,
  })

export function useChangePasswordMutation() {
  return useMutation<MessageResponse, AxiosError, ChangePasswordDto>({
    mutationKey: ['change-password'],
    gcTime: 0,
    mutationFn: AuthService.CHANGE_PASSWORD,
  })
}

export const useCurrentUserQuery = (enabled = true) => {
  const hasSession = useSyncExternalStore(
    subscribeToSession,
    hasStoredSession,
    () => false,
  )

  const changing = useIsMutating({ mutationKey: authKeys.all }) > 0

  return useQuery<SessionResponse | null, AxiosError>({
    queryKey: authKeys.me(),
    // No abort signal: navigating or restarting this query must never abort
    // the session check mid-flight. A canceled query still ignores the late
    // answer, and the session version guard drops one from a replaced session.
    queryFn: async () => {
      if (!hasStoredSession()) return null
      // A reload starts with no token in memory; the refresh cookie gets one.
      if (!getStoredAccessToken()) await refreshSession()
      return AuthService.ME()
    },
    staleTime: SESSION_STALE_MS,
    retry: false,
    enabled: enabled && hasSession && !changing,
    refetchOnMount: 'always',
    refetchOnWindowFocus: 'always',
  })
}
