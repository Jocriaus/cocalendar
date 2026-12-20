'use client'

import type { ReactNode } from 'react'
import { QueryClientProvider } from '@tanstack/react-query'
import { Toaster } from 'sonner'
import { queryClient } from '#/lib/query-client'
import { ConfirmationDialog } from '#/components/ConfirmationDialog'
import { TooltipProvider } from '#/components/ui/Tooltip'
import { AuthSessionBoundary } from '#/features/auth/components/AuthSessionBoundary'

export function Providers({ children }: { children: ReactNode }) {
  return (
    <QueryClientProvider client={queryClient}>
      <AuthSessionBoundary>
        <TooltipProvider>{children}</TooltipProvider>
        <ConfirmationDialog />
      </AuthSessionBoundary>
      <Toaster richColors />
    </QueryClientProvider>
  )
}
