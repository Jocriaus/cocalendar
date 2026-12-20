'use client'

import { useEffect } from 'react'
import type { ReactNode } from 'react'
import { useIsMutating, useQueryClient } from '@tanstack/react-query'
import { refreshSession } from '#/lib/axios'
import { useCurrentUserQuery } from '../auth.query'
import {
  applySession,
  authKeys,
  endSession,
  hasStoredSession,
  handleSessionFailure,
  isAccessTokenExpiring,
  readSessionChange,
  SESSION_STORAGE_KEY,
} from '../auth.session'
import { useAuthStore } from '../auth.store'

export function AuthSessionBoundary({ children }: { children: ReactNode }) {
  const client = useQueryClient()
  const query = useCurrentUserQuery()
  const status = useAuthStore((state) => state.status)
  const changing = useIsMutating({ mutationKey: authKeys.all }) > 0

  useEffect(() => {
    if (
      hasStoredSession() ||
      status === 'unauthenticated' ||
      changing ||
      client.isMutating({ mutationKey: authKeys.all }) > 0
    )
      return

    endSession(useAuthStore.getState().logoutCause ?? 'expired', client, false)
  }, [query.isEnabled, status, changing, client])

  useEffect(() => {
    if (!query.isEnabled || !hasStoredSession()) return
    if (query.isPending) useAuthStore.setState({ status: 'checking' })
    else if (query.isFetching) return
    else if (query.isError) handleSessionFailure(query.error, client)
    else if (query.data)
      applySession(query.data, useAuthStore.getState().version, client)
  }, [
    query.isEnabled,
    query.isPending,
    query.isFetching,
    query.isError,
    query.error,
    query.data,
    query.dataUpdatedAt,
    client,
  ])

  useEffect(() => {
    // Only a visible tab renews early, so the server's idle limit can still
    // end a session nobody is looking at. A failure is handled by the refresh.
    const refreshIfDue = () => {
      if (document.visibilityState === 'visible' && isAccessTokenExpiring())
        void refreshSession().catch(() => {})
    }

    const timer = window.setInterval(refreshIfDue, 10_000)
    document.addEventListener('visibilitychange', refreshIfDue)

    return () => {
      window.clearInterval(timer)
      document.removeEventListener('visibilitychange', refreshIfDue)
    }
  }, [])

  useEffect(() => {
    const onStorage = (event: StorageEvent) => {
      if (event.key !== SESSION_STORAGE_KEY) return
      const reason = readSessionChange(event.newValue)

      if (!reason) return

      try {
        if (window.localStorage.getItem(SESSION_STORAGE_KEY) !== event.newValue)
          return
      } catch {}

      if (!hasStoredSession()) {
        endSession(reason === 'logout' ? 'logout' : 'expired', client, false)
        return
      }

      // Still signed in, perhaps as someone else: re-check without unmounting.
      // The same account keeps its open pages and drafts; if the account
      // changed, applySession drops the old account's data when /user/me answers.
      void client.refetchQueries({ queryKey: authKeys.me(), exact: true })
    }

    window.addEventListener('storage', onStorage)

    return () => {
      window.removeEventListener('storage', onStorage)
    }
  }, [client])

  return children
}
