import { isAxiosError } from 'axios'
import type { QueryClient } from '@tanstack/react-query'
import { queryClient } from '#/lib/query-client'
import { useAuthStore } from './auth.store'
import { SessionChangeSchema } from './auth.schema'
import type { SessionChange } from './auth.schema'
import type { AuthUser } from './auth.types'

export type { SessionChange } from './auth.schema'

export type SessionResponse = AuthUser
export const SESSION_STORAGE_KEY = 'cocalendar:session-change'
export const SESSION_STATUS_STORAGE_KEY = 'cocalendar:authenticated'
// Refresh this long before the access token runs out.
const REFRESH_LEAD_MS = 30_000

export function isSessionTokenError(error: unknown) {
  return (
    isAxiosError<{ message?: unknown } | null | undefined>(error) &&
    (error.response?.status === 401 ||
      (error.response?.status === 403 &&
        error.response.data?.message === 'Invalid or expired token.'))
  )
}

// The access token lives in memory only, where a script reading storage can't
// find it. A reload gets a new one from the HttpOnly refresh cookie.
let memoryToken: string | null = null
let tokenExpiresAt = 0
// The signed-in flag (not a token) also stays in memory, for browsers where
// localStorage throws. Then only this tab keeps the session.
let memorySession = false
let storageFailed = false

export function getStoredAccessToken() {
  return memoryToken
}

/** `expiresIn` is the API's `access_expires_in`, in seconds. */
export function setStoredAccessToken(accessToken: string, expiresIn?: number) {
  memoryToken = accessToken
  tokenExpiresAt = expiresIn ? Date.now() + expiresIn * 1000 : 0
}

/** True when the token is about to expire or already has, e.g. after sleep. */
export function isAccessTokenExpiring() {
  return (
    memoryToken !== null &&
    tokenExpiresAt > 0 &&
    tokenExpiresAt - Date.now() < REFRESH_LEAD_MS
  )
}

/** Marks this browser as signed in, so the session is restored on reload. */
export function setStoredSession() {
  memorySession = true
  try {
    window.localStorage.setItem(SESSION_STATUS_STORAGE_KEY, 'true')
  } catch {
    storageFailed = true
  }
}

function clearStoredSession() {
  memoryToken = null
  tokenExpiresAt = 0
  memorySession = false
  try {
    window.localStorage.removeItem(SESSION_STATUS_STORAGE_KEY)
  } catch {}
}

export function subscribeToSession(onChange: () => void) {
  const unsubscribe = useAuthStore.subscribe(onChange)
  const onStorage = (event: StorageEvent) => {
    if (event.key === SESSION_STATUS_STORAGE_KEY || event.key === null)
      onChange()
  }
  window.addEventListener('storage', onStorage)
  return () => {
    unsubscribe()
    window.removeEventListener('storage', onStorage)
  }
}

export function hasStoredSession() {
  try {
    // While storage works it is the truth, so another tab's logout counts.
    return (
      window.localStorage.getItem(SESSION_STATUS_STORAGE_KEY) === 'true' ||
      (storageFailed && memorySession)
    )
  } catch {
    return memorySession
  }
}

export const authKeys = {
  all: ['auth'] as const,
  me: () => [...authKeys.all, 'me'] as const,
}

const isSessionQuery = (key: readonly unknown[]) =>
  key[0] === 'auth' && key[1] === 'me'

export function invalidateSessionWork(client: QueryClient = queryClient) {
  const version = useAuthStore.getState().version + 1
  useAuthStore.setState({ version })
  void client.cancelQueries()
  return version
}

export function publishSessionChange(reason: SessionChange) {
  try {
    window.localStorage.setItem(
      SESSION_STORAGE_KEY,
      JSON.stringify({ id: crypto.randomUUID(), reason }),
    )
  } catch {}
}

export function readSessionChange(value: string | null): SessionChange | null {
  try {
    return SessionChangeSchema.parse(JSON.parse(value ?? 'null')).reason
  } catch {}

  return null
}

export function applySession(
  response: SessionResponse,
  version: number,
  client: QueryClient = queryClient,
) {
  const state = useAuthStore.getState()
  if (version !== state.version) return

  if (state.user?.id !== response.id) {
    if (state.user) invalidateSessionWork(client)

    client.removeQueries({
      predicate: (query) => !isSessionQuery(query.queryKey),
    })
  }

  if (client.getQueryData(authKeys.me()) !== response)
    client.setQueryData(authKeys.me(), response)
  setStoredSession()
  state.setAuth(response)
}

export function endSession(
  cause: 'logout' | 'expired',
  client: QueryClient = queryClient,
  broadcast = true,
) {
  invalidateSessionWork(client)

  client.removeQueries({
    predicate: (query) => !isSessionQuery(query.queryKey),
  })

  client.setQueryData(authKeys.me(), null)
  clearStoredSession()
  useAuthStore.getState().logout(cause)

  if (broadcast) publishSessionChange(cause)
}

export function handleSessionFailure(
  error: unknown,
  client: QueryClient = queryClient,
  broadcast = false,
) {
  if (isSessionTokenError(error)) {
    endSession(
      useAuthStore.getState().logoutCause ?? 'expired',
      client,
      broadcast,
    )
  } else {
    // The server could not answer. The session is kept; the error screen
    // offers a retry.
    useAuthStore.setState({ status: 'error' })
  }
}
