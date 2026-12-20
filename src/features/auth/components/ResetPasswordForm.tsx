'use client'

import { useEffect, useState } from 'react'
import { useRouter, useSearchParams } from 'next/navigation'
import { isAxiosError } from 'axios'
import { toast } from 'sonner'
import { Button, ErrorState, FormCard, Input } from '#/components'
import { useMutationTools } from '#/hooks'
import type { ResetPasswordForm as ResetValues } from '../auth.schema'
import { ResetPasswordSchema } from '../auth.schema'
import { useResetPasswordMutation } from '../auth.query'
import { AuthLink } from './AuthLink'

const isLinkRefused = (error: unknown) =>
  isAxiosError(error) && error.response?.status === 410

export const ResetPasswordForm = () => {
  const router = useRouter()
  const searchParams = useSearchParams()
  // The token is read once, then the address is rewritten without it so the
  // back button, bookmarks and screenshots do not carry a live reset link.
  const [token] = useState(() => searchParams.get('token') ?? '')
  const [refused, setRefused] = useState(false)
  const { safeMutate } = useMutationTools()
  const { mutateAsync: resetPassword } = useResetPasswordMutation()

  useEffect(() => {
    if (token)
      window.history.replaceState(window.history.state, '', '/reset-password')
  }, [token])

  const onSubmit = async ({ newPassword }: ResetValues) => {
    const outcome = await safeMutate(resetPassword, { token, newPassword })
    if (!outcome.success) {
      if (isLinkRefused(outcome.error)) return setRefused(true)
      return toast.error(outcome.message)
    }

    toast.success(
      outcome.message || 'Password changed. Sign in with your new password.',
    )
    router.replace('/login')
  }

  if (!token || refused) {
    return (
      <ErrorState
        className="min-h-0 py-4"
        label="Reset link"
        illustrationText="Link"
        title={
          refused
            ? 'This reset link has expired or was already used'
            : 'This reset link is not complete'
        }
        message="Request a new link and use it within 30 minutes."
        footer={null}
        onBack={() => router.replace('/forgot-password')}
        backLabel="Request a new link"
      />
    )
  }

  return (
    <FormCard<ResetValues>
      size="md"
      schema={ResetPasswordSchema}
      defaultValues={{ newPassword: '', confirmPassword: '' }}
      onSubmit={onSubmit}
      title={
        <h1 className="text-2xl font-bold tracking-tight">
          Set a new password
        </h1>
      }
      description="Choose a new password with at least 8 characters. Every device signed in to your account will be signed out."
      cardClassName="shadow-lg"
      contentClassName="space-y-3"
      footerClassName="flex flex-col gap-4"
      className="max-w-md"
      footer={
        <>
          <Button type="submit" className="h-11 w-full">
            Set new password
          </Button>
          <AuthLink href="/login" className="text-sm">
            Back to sign in
          </AuthLink>
        </>
      }
    >
      <Input
        name="newPassword"
        type="password"
        label="New password"
        autoComplete="new-password"
        placeholder="At least 8 characters"
      />
      <Input
        name="confirmPassword"
        type="password"
        label="Confirm new password"
        autoComplete="new-password"
        placeholder="Enter your new password again"
      />
    </FormCard>
  )
}
