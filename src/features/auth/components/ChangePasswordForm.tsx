'use client'

import { useState } from 'react'
import { toast } from 'sonner'
import { Button, FormCard, Input } from '#/components'
import { useMutationTools } from '#/hooks'
import type { ChangePasswordForm as ChangeValues } from '../auth.schema'
import { ChangePasswordSchema } from '../auth.schema'
import { useChangePasswordMutation } from '../auth.query'

export const ChangePasswordForm = () => {
  // A new key clears the fields after a change.
  const [formKey, setFormKey] = useState(0)
  const { confirm, safeMutate } = useMutationTools()
  const { mutateAsync: changePassword } = useChangePasswordMutation()

  const onSubmit = async ({ currentPassword, newPassword }: ChangeValues) => {
    const confirmed = await confirm({
      title: 'Change password?',
      message:
        'Save your new password? Your other devices will be signed out and must sign in again.',
      confirmLabel: 'Change password',
    })
    if (!confirmed) return

    const { success, message } = await safeMutate(changePassword, {
      currentPassword,
      newPassword,
    })
    if (!success) return toast.error(message)
    toast.success(message)
    setFormKey((key) => key + 1)
  }

  return (
    <FormCard<ChangeValues>
      key={formKey}
      size="2xl"
      schema={ChangePasswordSchema}
      defaultValues={{
        currentPassword: '',
        newPassword: '',
        confirmPassword: '',
      }}
      onSubmit={onSubmit}
      title={<h2 className="text-lg font-semibold">Change password</h2>}
      description="Use at least 8 characters. Your other devices will be signed out."
      contentClassName="space-y-3"
      footer={<Button type="submit">Change password</Button>}
    >
      <Input
        name="currentPassword"
        type="password"
        label="Current password"
        autoComplete="current-password"
        placeholder="Your current password"
      />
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
