import type { Metadata } from 'next'
import { ForgotPasswordForm } from '#/features/auth/components/ForgotPasswordForm'

// The layout holds this page back until the browser knows whether someone
// is signed in, so there is no instant shell to validate.
export const instant = false

export const metadata: Metadata = { title: 'Reset your password' }

export default function ForgotPasswordPage() {
  return <ForgotPasswordForm />
}
