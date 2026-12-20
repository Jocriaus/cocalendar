import { redirect } from 'next/navigation'

// Nothing to show: always a redirect.
export const instant = false

// Signed-out visitors are sent on to /login by the app layout.
export default function Home() {
  redirect('/groups')
}
