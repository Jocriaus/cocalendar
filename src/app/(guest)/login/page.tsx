import type { Metadata } from 'next'
import { LoginForm } from '#/features/auth/components/LoginForm'

// The layout holds this page back until the browser knows whether someone
// is signed in, so there is no instant shell to validate.
export const instant = false

export const metadata: Metadata = { title: 'Sign in' }

export default function LoginPage() {
  return <LoginForm />
}
