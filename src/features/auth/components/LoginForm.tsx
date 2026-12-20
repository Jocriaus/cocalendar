'use client'

import { useState } from 'react'
import { toast } from 'sonner'
import { Button, Checkbox, FormCard, Input } from '#/components'
import { useMutationTools } from '#/hooks'
import type { LoginDto } from '../auth.schema'
import { LoginSchema } from '../auth.schema'
import { useLoginMutation } from '../auth.query'
import { AuthLink } from './AuthLink'

export const LoginForm = () => {
  const [isLoginError, setLoginError] = useState(false)
  const { safeMutate } = useMutationTools()
  const { mutateAsync: loginApi } = useLoginMutation()

  // On success the guest layout sees the session and moves on.
  const handleLogin = async (data: LoginDto) => {
    setLoginError(false)
    const { success, message } = await safeMutate(loginApi, data)
    if (!success) {
      setLoginError(true)
      toast.error(message)
    }
  }

  return (
    <FormCard<LoginDto>
      size="md"
      schema={LoginSchema}
      defaultValues={{ email: '', password: '', remember: false }}
      onSubmit={handleLogin}
      title={<h1 className="text-2xl font-bold tracking-tight">Sign in</h1>}
      description="Use the email and password of your CoCalendar account."
      // The only card on the page, lifted off the grid behind it.
      cardClassName="shadow-lg"
      contentClassName="space-y-3"
      footerClassName="flex flex-col gap-4"
      className="max-w-md"
      footer={
        <>
          <Button type="submit" className="h-11 w-full">
            Sign in
          </Button>
          <p className="text-sm text-muted-foreground">
            New to CoCalendar?{' '}
            <AuthLink href="/register">Create an account</AuthLink>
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
        isInvalid={isLoginError}
      />
      <Input
        name="password"
        type="password"
        label="Password"
        autoComplete="current-password"
        placeholder="Your password"
        isInvalid={isLoginError}
      />
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Checkbox name="remember" label="Keep me signed in on this device" />
        <AuthLink href="/forgot-password" className="text-sm">
          Forgot password?
        </AuthLink>
      </div>
    </FormCard>
  )
}
