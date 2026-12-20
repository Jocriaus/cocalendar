import { toast } from 'sonner'
import { useMutationTools } from '#/hooks'
import { useLogoutAllMutation, useLogoutMutation } from './auth.query'

/** Sign out here, or everywhere, each after a confirmation. */
export function useSignOut() {
  const { confirm, safeMutate } = useMutationTools()
  const { mutateAsync: logoutApi } = useLogoutMutation()
  const { mutateAsync: logoutAllApi } = useLogoutAllMutation()

  const signOut = async () => {
    const confirmed = await confirm({
      title: 'Sign out?',
      message:
        'End your session on this device? Anything unsaved on this page will be lost.',
      confirmLabel: 'Sign out',
    })
    if (!confirmed) return

    const { success, message } = await safeMutate(logoutApi)
    if (!success) toast.error(message)
  }

  const signOutEverywhere = async () => {
    const confirmed = await confirm({
      title: 'Sign out everywhere?',
      message:
        'End your session on this device and on every other device you are signed in on? Anything unsaved on this page will be lost.',
      confirmLabel: 'Sign out everywhere',
    })
    if (!confirmed) return

    const { success, message } = await safeMutate(logoutAllApi)
    if (!success) return toast.error(message)
    // Nothing on this screen shows that the other devices were signed out.
    toast.success(message)
  }

  return { signOut, signOutEverywhere }
}
