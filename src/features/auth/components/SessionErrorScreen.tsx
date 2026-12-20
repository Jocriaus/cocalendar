'use client'

import { isAxiosError } from 'axios'
import { useRouter } from 'next/navigation'
import { ErrorState } from '#/components/ErrorState'
import { useCurrentUserQuery } from '../auth.query'
import { endSession } from '../auth.session'

export function SessionErrorScreen({ retry }: { retry: () => void }) {
  const router = useRouter()
  // Subscribe only. A fetching observer here would refetch on mount, flip the
  // session back to checking, unmount this screen, and loop on every failure.
  const sessionQuery = useCurrentUserQuery(false)
  const onBackToSignIn = () => {
    endSession('logout')
    router.replace('/login')
  }
  const isRateLimited =
    isAxiosError(sessionQuery.error) &&
    sessionQuery.error.response?.status === 429

  return (
    <main className="flex min-h-dvh w-full flex-col items-center justify-center px-6 py-8">
      <ErrorState
        className="min-h-0 max-w-none px-0 py-8"
        // "Wait" tells people what to do: the limit clears on its own.
        illustrationText={isRateLimited ? 'Wait..' : undefined}
        label={isRateLimited ? 'Rate limited' : 'Session check'}
        title={
          isRateLimited
            ? 'Taking a short break'
            : 'Unable to check your session'
        }
        message={
          isRateLimited
            ? 'Too many session checks were made. Try again in a few minutes. You are still signed in.'
            : 'Check your connection and try again. You are still signed in.'
        }
        footer={null}
        onRetry={retry}
        retryLabel="Try again"
        isRetrying={sessionQuery.isFetching}
        onBack={onBackToSignIn}
        backLabel="Back to sign in"
      />
    </main>
  )
}
