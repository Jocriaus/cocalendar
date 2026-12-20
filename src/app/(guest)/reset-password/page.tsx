import { Suspense } from 'react'
import type { Metadata } from 'next'
import { ResetPasswordForm } from '#/features/auth/components/ResetPasswordForm'

export const metadata: Metadata = { title: 'Set a new password' }

// The form reads ?token= from the address, which only the browser has.
export default function ResetPasswordPage() {
  return (
    <Suspense fallback={null}>
      <ResetPasswordForm />
    </Suspense>
  )
}
