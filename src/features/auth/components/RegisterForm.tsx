'use client'

import { toast } from 'sonner'
import { Button, FormCard, Input } from '#/components'
import { useMutationTools } from '#/hooks'
import type { RegisterForm as RegisterValues } from '../auth.schema'
import { RegisterSchema } from '../auth.schema'
import { useRegisterMutation } from '../auth.query'
import { AuthLink } from './AuthLink'

// Event times are shown in this zone until the person changes it.
function browserTimeZone() {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC'
  } catch {
    return 'UTC'
  }
}

export const RegisterForm = () => {
  const { safeMutate } = useMutationTools()
  const { mutateAsync: registerApi } = useRegisterMutation()

  // On success the guest layout sees the session and moves on.
  const handleRegister = async (data: RegisterValues) => {
    const { success, message } = await safeMutate(registerApi, {
      ...data,
      timeZone: browserTimeZone(),
    })
    if (!success) toast.error(message)
  }

  return (
    <FormCard<RegisterValues>
      size="md"
      schema={RegisterSchema}
      defaultValues={{ name: '', email: '', password: '' }}
      onSubmit={handleRegister}
      title={
        <h1 className="text-2xl font-bold tracking-tight">Create an account</h1>
      }
      description="Plan events with your groups around everyone's free time."
      cardClassName="shadow-lg"
      contentClassName="space-y-3"
      footerClassName="flex flex-col gap-4"
      className="max-w-md"
      footer={
        <>
          <Button type="submit" className="h-11 w-full">
            Create account
          </Button>
          <p className="text-sm text-muted-foreground">
            Already have an account? <AuthLink href="/login">Sign in</AuthLink>
          </p>
        </>
      }
    >
      <Input
        name="name"
        label="Name"
        autoComplete="name"
        placeholder="Your full name"
      />
      <Input
        name="email"
        type="email"
        label="Email"
        autoComplete="email"
        placeholder="you@example.com"
      />
      <Input
        name="password"
        type="password"
        label="Password"
        autoComplete="new-password"
        placeholder="At least 8 characters"
      />
    </FormCard>
  )
}
