'use client'

import { Card } from '#/components'
import { Button } from '#/components/ui/Button'
import { useSignOut } from '#/features/auth'
import { ChangePasswordForm } from '#/features/auth/components/ChangePasswordForm'
import { DeleteAccountForm } from '#/features/auth/components/DeleteAccountForm'
import { CalendarConnections } from '#/features/calendars/components/CalendarConnections'
import { usePageMeta } from '#/hooks/use-page-meta'

export const Settings = () => {
  usePageMeta({
    title: 'Settings',
    description:
      'Your connected calendars, your password, the devices you are signed in on, and deleting your account.',
  })
  const { signOutEverywhere } = useSignOut()

  return (
    <div className="grid max-w-2xl gap-4">
      <CalendarConnections />
      <ChangePasswordForm />

      <Card
        size="2xl"
        title={<h2 className="text-lg font-semibold">Sign out everywhere</h2>}
        description="Ends your session on this device and on every other device. Use it if you signed in somewhere you no longer trust."
        footer={
          <Button
            variant="destructive"
            onClick={() => void signOutEverywhere()}
          >
            Sign out everywhere
          </Button>
        }
        contentClassName="hidden"
      />

      <DeleteAccountForm />
    </div>
  )
}
