'use client'

import { useRouter } from 'next/navigation'
import { toast } from 'sonner'
import { FormModal, Input } from '#/components'
import { useMutationTools } from '#/hooks'
import { useCreateGroupMutation } from '../groups.query'
import type { GroupNameForm } from '../groups.schema'
import { GroupNameSchema } from '../groups.schema'

export function CreateGroupDialog({
  open,
  onClose,
}: {
  open: boolean
  onClose: () => void
}) {
  const router = useRouter()
  const { safeMutate } = useMutationTools()
  const create = useCreateGroupMutation()

  const onSubmit = async ({ name }: GroupNameForm) => {
    const outcome = await safeMutate(create.mutateAsync, { name })
    if (!outcome.success) return toast.error(outcome.message)
    toast.success(`${outcome.result.name} is ready. Invite people next.`)
    onClose()
    router.push(`/groups/${outcome.result.id}`)
  }

  return (
    <FormModal<GroupNameForm>
      open={open}
      onOpenChange={(next) => {
        if (!next && !create.isPending) onClose()
      }}
      isLoading={create.isPending}
      title="New group"
      description="You will be its owner. Invite people once it exists."
      schema={GroupNameSchema}
      defaultValues={{ name: '' }}
      onSubmit={onSubmit}
      submitText="Create group"
      closeOnSuccess={false}
    >
      <Input
        name="name"
        label="Group name"
        placeholder="For example, Thursday book club"
        autoComplete="off"
      />
    </FormModal>
  )
}
