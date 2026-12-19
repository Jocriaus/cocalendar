'use client'

import { Checkbox, FormCard, Input } from '#/components'
import type { LoginDto } from '../auth.schema'
import { LoginSchema } from '../auth.schema'

export const LoginForm = () => {
  const handleLogin = async (_data: LoginDto) => {
    // Phase 2 sends this to POST /api/v1/auth/login.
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
      className="max-w-md"
      primaryAction={{ label: 'Sign in', className: 'h-11 w-full' }}
    >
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
        autoComplete="current-password"
        placeholder="Your password"
      />
      <Checkbox name="remember" label="Keep me signed in on this device" />
    </FormCard>
  )
}
