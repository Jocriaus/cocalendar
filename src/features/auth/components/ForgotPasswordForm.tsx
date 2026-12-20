'use client'

import { useState } from 'react'
import { toast } from 'sonner'
import { Button, Card, FormCard, Input } from '#/components'
import { useMutationTools } from '#/hooks'
import type { ForgotPasswordDto } from '../auth.schema'
import { ForgotPasswordSchema } from '../auth.schema'
import { useRequestResetPasswordLink } from '../auth.query'
import { AuthLink } from './AuthLink'

export const ForgotPasswordForm = () => {
  const [sentMessage, setSentMessage] = useState<string | null>(null)
  const { safeMutate } = useMutationTools()
  const { mutateAsync: requestLink } = useRequestResetPasswordLink()

  const handleRequest = async (data: ForgotPasswordDto) => {
    const { success, message } = await safeMutate(requestLink, data)
    if (!success) return toast.error(message)
    setSentMessage(
      message ?? 'If that email has an account, a reset link is on its way.',
    )
  }

  // The same answer whether or not the email has an account.
  if (sentMessage)
    return (
      <Card
        size="md"
        wrapperClassName="w-full max-w-md shadow-lg"
        title={
          <h1 className="text-2xl font-bold tracking-tight">
            Check your email
          </h1>
        }
        footer={
          <AuthLink href="/login" className="text-sm">
            Back to sign in
          </AuthLink>
        }
      >
        <p className="text-sm text-muted-foreground">
          {sentMessage} The link works once, for 30 minutes.
        </p>
      </Card>
    )

  return (
    <FormCard<ForgotPasswordDto>
      size="md"
      schema={ForgotPasswordSchema}
      defaultValues={{ email: '' }}
      onSubmit={handleRequest}
      title={
        <h1 className="text-2xl font-bold tracking-tight">
          Reset your password
        </h1>
      }
      description="Enter the email of your account and we will send you a link to set a new password."
      cardClassName="shadow-lg"
      contentClassName="space-y-3"
      footerClassName="flex flex-col gap-4"
      className="max-w-md"
      footer={
        <>
          <Button type="submit" className="h-11 w-full">
            Send reset link
          </Button>
          <p className="text-sm text-muted-foreground">
            Remembered it? <AuthLink href="/login">Back to sign in</AuthLink>
          </p>
        </>
      }
    >
      <Input
        name="email"
        type="email"
        label="Email"
        autoComplete="email"
        placeholder="you@example.com"
      />
    </FormCard>
  )
}
