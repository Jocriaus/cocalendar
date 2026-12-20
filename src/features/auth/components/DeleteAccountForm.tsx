'use client'

import { toast } from 'sonner'
import { Button, FormCard, Input } from '#/components'
import { useMutationTools } from '#/hooks'
import type { DeleteAccountDto } from '../auth.schema'
import { DeleteAccountSchema } from '../auth.schema'
import { useDeleteAccountMutation } from '../auth.query'

export const DeleteAccountForm = () => {
  const { confirm, safeMutate } = useMutationTools()
  const { mutateAsync: deleteAccount } = useDeleteAccountMutation()

  const onSubmit = async ({ password }: DeleteAccountDto) => {
    const confirmed = await confirm({
      title: 'Delete your account?',
      message:
        'Your schedule, connected calendars and the events you organized are deleted, and you leave every group. This cannot be undone.',
      confirmLabel: 'Delete account',
      variant: 'destructive',
    })
    if (!confirmed) return

    const { success, message } = await safeMutate(deleteAccount, { password })
    if (!success) return toast.error(message)
    toast.success(message)
  }

  return (
    <FormCard<DeleteAccountDto>
      size="2xl"
      schema={DeleteAccountSchema}
      defaultValues={{ password: '' }}
      onSubmit={onSubmit}
      title={<h2 className="text-lg font-semibold">Delete account</h2>}
      description="Deletes your schedule, your connected calendars and the events you organized, and takes you out of every group. A group you own must go to another member, or be deleted, first."
      contentClassName="space-y-3"
      footer={
        <Button type="submit" variant="destructive">
          Delete account
        </Button>
      }
    >
      <Input
        name="password"
        type="password"
        label="Password"
        autoComplete="current-password"
        placeholder="Your password"
      />
    </FormCard>
  )
}
