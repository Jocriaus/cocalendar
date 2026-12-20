// @vitest-environment happy-dom
import { AxiosError } from 'axios'
import { QueryClient } from '@tanstack/react-query'
import type * as ReactQuery from '@tanstack/react-query'
import type * as React from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { refreshSession } from '#/lib/axios'
import {
  useCurrentUserQuery,
  useLogoutAllMutation,
  useLogoutMutation,
} from '#/features/auth/auth.query'
import { useAuthStore } from '#/features/auth/auth.store'
import {
  SESSION_STATUS_STORAGE_KEY,
  getStoredAccessToken,
  setStoredAccessToken,
} from '#/features/auth/auth.session'

const mocks = vi.hoisted(() => ({
  logout: vi.fn(),
  logoutAll: vi.fn(),
  refresh: vi.fn(),
  me: vi.fn(),
  queryClient: undefined as QueryClient | undefined,
}))

vi.mock('@tanstack/react-query', async (importOriginal) => ({
  ...(await importOriginal<typeof ReactQuery>()),
  useQueryClient: () => mocks.queryClient,
  useMutation: (options: unknown) => options,
  // The hooks hand back their options, so a test can call queryFn directly.
  useQuery: (options: unknown) => options,
  useIsMutating: () => 0,
}))
vi.mock('react', async (importOriginal) => ({
  ...(await importOriginal<typeof React>()),
  useSyncExternalStore: (_subscribe: unknown, read: () => unknown) => read(),
}))
vi.mock('#/features/auth/auth.service', () => ({
  AuthService: {
    LOGOUT: mocks.logout,
    LOGOUT_ALL: mocks.logoutAll,
    REFRESH: mocks.refresh,
    ME: mocks.me,
  },
}))

const initialState = useAuthStore.getState()

function logout() {
  return (
    useLogoutMutation() as unknown as {
      mutationFn: () => Promise<{ message: string }>
    }
  ).mutationFn()
}

describe('logout', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    mocks.queryClient = new QueryClient()
    setStoredAccessToken('token')
    window.localStorage.setItem(SESSION_STATUS_STORAGE_KEY, 'true')
    useAuthStore.setState({
      version: 3,
      status: 'authenticated',
      isAuthenticated: true,
      logoutCause: null,
    })
  })

  afterEach(() => {
    mocks.queryClient?.clear()
    useAuthStore.setState(initialState)
    window.localStorage.clear()
  })

  it('signs out on this device when the server call fails', async () => {
    mocks.logout.mockRejectedValue(new AxiosError('Network Error'))

    await expect(logout()).resolves.toEqual({
      message: 'Signed out on this device.',
    })
    expect(useAuthStore.getState()).toMatchObject({
      status: 'unauthenticated',
      isAuthenticated: false,
      logoutCause: 'logout',
    })
    expect(getStoredAccessToken()).toBeNull()
    expect(window.localStorage.getItem(SESSION_STATUS_STORAGE_KEY)).toBeNull()
  })

  it('still signs out and returns the server message on success', async () => {
    mocks.logout.mockResolvedValue({ message: 'Logged out' })

    await expect(logout()).resolves.toEqual({ message: 'Logged out' })
    expect(useAuthStore.getState().status).toBe('unauthenticated')
  })
})

describe('logout everywhere', () => {
  const logoutAll = () =>
    (
      useLogoutAllMutation() as unknown as {
        mutationFn: () => Promise<{ message: string }>
      }
    ).mutationFn()

  beforeEach(() => {
    vi.clearAllMocks()
    mocks.queryClient = new QueryClient()
    setStoredAccessToken('token')
    window.localStorage.setItem(SESSION_STATUS_STORAGE_KEY, 'true')
    useAuthStore.setState({ status: 'authenticated', isAuthenticated: true })
  })

  afterEach(() => {
    mocks.queryClient?.clear()
    useAuthStore.setState(initialState)
    window.localStorage.clear()
  })

  it('stays signed in when the server refuses, since other devices still are', async () => {
    mocks.logoutAll.mockRejectedValue(new AxiosError('Network Error'))

    await expect(logoutAll()).rejects.toThrow('Network Error')
    expect(useAuthStore.getState().status).toBe('authenticated')
    expect(getStoredAccessToken()).toBe('token')
  })

  it('signs this device out once the server confirms', async () => {
    mocks.logoutAll.mockResolvedValue({
      message: 'Signed out on every device.',
    })

    await expect(logoutAll()).resolves.toEqual({
      message: 'Signed out on every device.',
    })
    expect(useAuthStore.getState().status).toBe('unauthenticated')
    expect(getStoredAccessToken()).toBeNull()
  })
})

describe('access token', () => {
  const refreshInProgress = () =>
    new AxiosError('Conflict', 'ERR_BAD_REQUEST', undefined, undefined, {
      status: 409,
      data: { code: 'REFRESH_IN_PROGRESS' },
    } as never)

  beforeEach(() => {
    vi.clearAllMocks()
    mocks.queryClient = new QueryClient()
  })

  afterEach(() => {
    vi.useRealTimers()
    useAuthStore.setState(initialState)
    window.localStorage.clear()
  })

  it('never reaches localStorage or sessionStorage', () => {
    setStoredAccessToken('secret', 600)

    expect(getStoredAccessToken()).toBe('secret')
    expect(window.localStorage.length).toBe(0)
    expect(window.sessionStorage.length).toBe(0)
  })

  it('retries once when another tab is refreshing', async () => {
    vi.useFakeTimers()
    mocks.refresh
      .mockRejectedValueOnce(refreshInProgress())
      .mockResolvedValueOnce({ accessToken: 'fresh', access_expires_in: 600 })

    const refreshed = refreshSession()
    await vi.advanceTimersByTimeAsync(500)
    await refreshed

    expect(mocks.refresh).toHaveBeenCalledTimes(2)
    expect(getStoredAccessToken()).toBe('fresh')
  })

  it('shares one refresh between callers', async () => {
    mocks.refresh.mockResolvedValue({
      accessToken: 'fresh',
      access_expires_in: 600,
    })

    await Promise.all([refreshSession(), refreshSession()])

    expect(mocks.refresh).toHaveBeenCalledTimes(1)
  })

  it('refreshes before /user/me after a reload, when memory holds no token', async () => {
    window.localStorage.setItem(SESSION_STATUS_STORAGE_KEY, 'true')
    useAuthStore.getState().logout()
    mocks.refresh.mockResolvedValue({
      accessToken: 'fresh',
      access_expires_in: 600,
    })
    mocks.me.mockImplementation(() =>
      Promise.resolve({ token: getStoredAccessToken() }),
    )

    const { queryFn } = useCurrentUserQuery() as unknown as {
      queryFn: () => Promise<unknown>
    }

    // /user/me ran with the refreshed token already in place.
    await expect(queryFn()).resolves.toEqual({ token: 'fresh' })
  })
})

describe('session storage fallback', () => {
  afterEach(() => {
    vi.restoreAllMocks()
    window.localStorage.clear()
  })

  it('keeps the session flag in memory when localStorage refuses writes', async () => {
    // A fresh module, so the failure flag starts clean.
    vi.resetModules()
    const session = await import('#/features/auth/auth.session')
    const refuse = vi
      .spyOn(window.localStorage, 'setItem')
      .mockImplementation(() => {
        throw new DOMException('Quota exceeded', 'QuotaExceededError')
      })

    try {
      expect(() => session.setStoredAccessToken('fresh-token')).not.toThrow()
      expect(() => session.setStoredSession()).not.toThrow()
      expect(session.getStoredAccessToken()).toBe('fresh-token')
      expect(session.hasStoredSession()).toBe(true)
    } finally {
      // Restored here: the shared localStorage would keep refusing otherwise.
      refuse.mockRestore()
    }
  })

  it('trusts localStorage while it works, so another tab can sign this one out', async () => {
    vi.resetModules()
    const session = await import('#/features/auth/auth.session')

    session.setStoredSession()
    expect(session.hasStoredSession()).toBe(true)
    // Another tab logs out and clears the shared flag.
    window.localStorage.removeItem(SESSION_STATUS_STORAGE_KEY)
    expect(session.hasStoredSession()).toBe(false)
  })
})
