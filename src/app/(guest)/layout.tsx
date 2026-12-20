import { Suspense } from 'react'
import { GuestLayout } from '#/components/layouts/GuestLayout'

// GuestLayout reads the path, which /join/[token] only knows per request.
export default function Layout({ children }: { children: React.ReactNode }) {
  return (
    <Suspense fallback={null}>
      <GuestLayout>{children}</GuestLayout>
    </Suspense>
  )
}
