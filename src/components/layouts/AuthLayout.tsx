'use client'

import type { ReactNode } from 'react'
import { usePathname } from 'next/navigation'
import { LogOut } from 'lucide-react'
import { cn } from '#/lib/utils'
import { useScreen } from '#/hooks/use-screen'
import { usePageMetaStore } from '#/stores/page-meta-store'
import { PracticeBanner } from '#/features/practice/components/PracticeBanner'
import { RootLayout } from './RootLayout'
import type { NavItem, SidebarUser } from '../Sidebar'
import { Sidebar } from '../Sidebar'
import { SidebarProvider, SidebarTrigger } from '../ui/sidebar'
import { PageHeader } from '../PageHeader'
import { Breadcrumbs } from '../Breadcrumbs'
import { Button } from '../ui/Button'

interface AuthLayoutProps {
  children: ReactNode
  user: SidebarUser | null
  navItems: NavItem[]
  onLogout?: () => void
  onLogoutAll?: () => void
}

// The signed-in shell: sidebar, header with breadcrumbs, page title.
export const AuthLayout = ({
  children,
  user,
  navItems,
  onLogout,
  onLogoutAll,
}: AuthLayoutProps) => {
  const { isMobile, isTablet, isDesktop } = useScreen()
  const meta = usePageMetaStore((state) => state.meta)
  const pathname = usePathname()
  const breadcrumbs = meta.breadcrumbs ?? []

  return (
    <SidebarProvider>
      <Sidebar
        user={user}
        items={navItems}
        onLogout={onLogout}
        onLogoutAll={onLogoutAll}
      />

      <div className="relative isolate min-w-0 flex-1 bg-white">
        {/* One sticky block, so the practice banner stays above the header
            on every page instead of scrolling away. */}
        <div className="sticky top-0 z-20">
          <PracticeBanner />
          <header className="flex min-h-14 items-center justify-between gap-3 border-b bg-white px-3 sm:px-4">
            {/* Below desktop the sidebar is a drawer, opened from here. */}
            {!isDesktop && <SidebarTrigger className="size-11 shrink-0" />}

            {isMobile && meta.title && (
              <span className="min-w-0 flex-1 truncate text-base font-semibold">
                {meta.title}
              </span>
            )}

            {(isTablet || isDesktop) && breadcrumbs.length > 0 && (
              <div className="min-w-0 flex-1 overflow-hidden [&_ol]:flex-nowrap! [&_li]:shrink!">
                <Breadcrumbs items={breadcrumbs} currentPath={pathname} />
              </div>
            )}

            {onLogout && (
              <div className="ml-auto flex shrink-0 items-center gap-2">
                <Button
                  variant="ghost"
                  size="icon"
                  className="size-11 lg:size-9"
                  aria-label="Sign out"
                  title="Sign out"
                  onClick={onLogout}
                >
                  <LogOut aria-hidden="true" />
                </Button>
              </div>
            )}
          </header>
        </div>

        <RootLayout className={cn('z-10 h-auto min-h-[calc(100svh-3.5rem)]')}>
          <div className="mx-auto max-w-7xl space-y-4 py-2">
            {meta.header !== false && (
              <PageHeader header={meta.title} description={meta.description} />
            )}
            {children}
          </div>
        </RootLayout>
      </div>
    </SidebarProvider>
  )
}
