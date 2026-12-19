'use client'

import Link from 'next/link'
import { usePathname, useRouter } from 'next/navigation'
import type { LucideIcon } from 'lucide-react'
import {
  ChevronsUpDown,
  LogOut,
  MonitorSmartphone,
  Settings,
} from 'lucide-react'
import {
  Sidebar as SidebarPrimitive,
  SidebarContent,
  SidebarFooter,
  SidebarGroup,
  SidebarGroupContent,
  SidebarHeader,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarRail,
  useSidebar,
} from './ui/sidebar'
import { Avatar } from './Avatar'
import { Dropdown } from './Dropdown'
import { Wordmark } from './Wordmark'

export interface NavItem {
  href: string
  label: string
  icon: LucideIcon
}

export interface SidebarUser {
  name: string
  email: string
}

export const Sidebar = ({
  user,
  items,
  onLogout,
  onLogoutAll,
}: {
  user: SidebarUser | null
  items: NavItem[]
  onLogout?: () => void
  onLogoutAll?: () => void
}) => {
  const { setOpenMobile } = useSidebar()
  const pathname = usePathname()
  const router = useRouter()
  const name = user?.name ?? 'Account'

  return (
    <SidebarPrimitive collapsible="icon" className="py-2">
      <SidebarHeader className="mb-2">
        <Link
          href="/groups"
          onClick={() => setOpenMobile(false)}
          aria-label="CoCalendar home"
          className="flex h-10 items-center rounded-md px-2 focus-visible:outline-2 focus-visible:outline-ring group-data-[collapsible=icon]:justify-center group-data-[collapsible=icon]:px-0"
        >
          <Wordmark className="group-data-[collapsible=icon]:hidden" />
          <span
            aria-hidden="true"
            className="hidden text-lg font-extrabold text-primary group-data-[collapsible=icon]:inline"
          >
            C
          </span>
        </Link>
      </SidebarHeader>

      <SidebarContent>
        <SidebarGroup>
          <SidebarGroupContent>
            <SidebarMenu>
              {items.map(({ href, label, icon: Icon }) => (
                <SidebarMenuItem key={href}>
                  <SidebarMenuButton
                    isActive={
                      pathname === href || pathname.startsWith(`${href}/`)
                    }
                    tooltip={label}
                    render={
                      <Link href={href} onClick={() => setOpenMobile(false)} />
                    }
                  >
                    <Icon aria-hidden="true" />
                    <span>{label}</span>
                  </SidebarMenuButton>
                </SidebarMenuItem>
              ))}
            </SidebarMenu>
          </SidebarGroupContent>
        </SidebarGroup>
      </SidebarContent>

      <SidebarFooter className="border-t">
        <Dropdown
          side="top"
          align="end"
          trigger={
            <span className="flex w-full min-w-0 items-center gap-3 rounded-md p-2 hover:bg-sidebar-accent group-data-[collapsible=icon]:size-8 group-data-[collapsible=icon]:justify-center group-data-[collapsible=icon]:p-0">
              <Avatar alt={name} size="sm" className="shrink-0" />
              <span className="min-w-0 flex-1 text-start leading-5 group-data-[collapsible=icon]:hidden">
                <span className="block truncate text-sm font-semibold">
                  {name}
                </span>
                <span className="block truncate text-xs text-muted-foreground">
                  {user?.email}
                </span>
              </span>
              <ChevronsUpDown
                className="size-4 shrink-0 text-muted-foreground group-data-[collapsible=icon]:hidden"
                aria-hidden="true"
              />
              <span className="sr-only">Open account menu for {name}</span>
            </span>
          }
          items={[
            {
              label: 'Settings',
              icon: Settings,
              onClick: () => {
                setOpenMobile(false)
                router.push('/settings')
              },
            },
            { type: 'separator', hidden: !onLogout },
            {
              label: 'Sign out',
              icon: LogOut,
              variant: 'destructive',
              hidden: !onLogout,
              onClick: () => {
                setOpenMobile(false)
                onLogout?.()
              },
            },
            {
              label: 'Sign out everywhere',
              icon: MonitorSmartphone,
              variant: 'destructive',
              hidden: !onLogoutAll,
              onClick: () => {
                setOpenMobile(false)
                onLogoutAll?.()
              },
            },
          ]}
        />
      </SidebarFooter>
      <SidebarRail />
    </SidebarPrimitive>
  )
}
