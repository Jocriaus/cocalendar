import type { ComponentType, ReactNode } from 'react'
import { cn } from '#/lib/utils'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuSub,
  DropdownMenuSubContent,
  DropdownMenuSubTrigger,
  DropdownMenuTrigger,
} from './ui/dropdown-menu'

export type DropdownEntry =
  | { type: 'separator'; hidden?: boolean }
  | { type: 'label'; label: ReactNode; hidden?: boolean }
  | {
      type?: 'item'
      label: string
      icon?: ComponentType<{ className?: string }>
      shortcut?: string
      variant?: 'default' | 'destructive'
      disabled?: boolean
      hidden?: boolean
      onClick?: () => void
      items?: DropdownEntry[] // makes this a submenu
      className?: string
    }

export type DropdownGroup = {
  label?: string
  items: DropdownEntry[]
  separator?: boolean
}

export interface DropdownProps {
  trigger: ReactNode
  header?: ReactNode
  headerClassName?: string
  items?: DropdownEntry[]
  groups?: DropdownGroup[]
  children?: ReactNode
  align?: 'start' | 'center' | 'end'
  side?: 'top' | 'right' | 'bottom' | 'left'
  open?: boolean
  onOpenChange?: (open: boolean) => void
  disabled?: boolean
  className?: string
  itemClassName?: string
}

const itemClass = 'cursor-pointer py-1.5 font-medium rounded-xl'
const surfaceClass =
  'bg-popover text-popover-foreground border border-border rounded-xl shadow-lg ring-0! before:hidden [--popover:inherit]! [--popover-foreground:inherit]! [--border:inherit]!'

function renderEntry(
  entry: DropdownEntry,
  index: number,
  itemClassName?: string,
): ReactNode {
  if (entry.hidden) return null

  if (entry.type === 'separator') {
    return <DropdownMenuSeparator key={index} />
  }

  if (entry.type === 'label') {
    return <DropdownMenuLabel key={index}>{entry.label}</DropdownMenuLabel>
  }

  const Icon = entry.icon
  const icon = Icon && <Icon className="size-4" />
  const subItems = entry.items?.filter((sub) => !sub.hidden)

  if (subItems?.length) {
    return (
      <DropdownMenuSub key={entry.label}>
        <DropdownMenuSubTrigger
          disabled={entry.disabled}
          className={cn(
            itemClass,
            'text-gray-800! hover:bg-gray-100!',
            itemClassName,
            entry.className,
          )}
        >
          {icon}
          <span>{entry.label}</span>
        </DropdownMenuSubTrigger>
        <DropdownMenuSubContent className={cn('w-56 p-1.5', surfaceClass)}>
          <DropdownMenuGroup>
            {subItems.map((sub, subIndex) =>
              renderEntry(sub, subIndex, itemClassName),
            )}
          </DropdownMenuGroup>
        </DropdownMenuSubContent>
      </DropdownMenuSub>
    )
  }

  const destructive = entry.variant === 'destructive'

  return (
    <DropdownMenuItem
      key={entry.label}
      disabled={entry.disabled}
      variant={entry.variant}
      onClick={entry.onClick}
      className={cn(
        itemClass,
        destructive
          ? 'hover:bg-destructive/10!'
          : 'text-gray-900! hover:bg-gray-50!',
        itemClassName,
        entry.className,
      )}
    >
      {icon}
      <span>{entry.label}</span>
      {entry.shortcut && (
        <span className="ml-auto text-xs tracking-widest text-muted-foreground">
          {entry.shortcut}
        </span>
      )}
    </DropdownMenuItem>
  )
}

/**
 * A Dropdown's surface and items without its trigger, so a menu opened some
 * other way (right-click, long-press) looks and behaves the same.
 */
export const dropdownSurfaceClass = surfaceClass

export function DropdownEntries({
  items,
  itemClassName,
}: {
  items: DropdownEntry[]
  itemClassName?: string
}) {
  return (
    <DropdownMenuGroup>
      {items.map((entry, index) => renderEntry(entry, index, itemClassName))}
    </DropdownMenuGroup>
  )
}

export function Dropdown({
  trigger,
  header,
  headerClassName,
  items,
  groups,
  children,
  align = 'end',
  side = 'bottom',
  disabled,
  className,
  itemClassName,
  ...props
}: DropdownProps) {
  return (
    <DropdownMenu {...props}>
      <DropdownMenuTrigger
        disabled={disabled}
        className="outline-none cursor-pointer focus-visible:ring-1 focus-visible:ring-ring disabled:pointer-events-none disabled:opacity-50"
      >
        {trigger}
      </DropdownMenuTrigger>

      <DropdownMenuContent
        align={align}
        side={side}
        className={cn('min-w-56 p-1', surfaceClass, className)}
      >
        {header && (
          <div className={headerClassName}>
            <DropdownMenuGroup>
              <DropdownMenuLabel className="font-normal py-2 px-2">
                {header}
              </DropdownMenuLabel>
            </DropdownMenuGroup>
            <DropdownMenuSeparator />
          </div>
        )}

        {groups?.map((group, i) => (
          <div key={group.label ?? i}>
            <DropdownMenuGroup>
              {group.label && (
                <DropdownMenuLabel>{group.label}</DropdownMenuLabel>
              )}
              {group.items.map((entry, index) =>
                renderEntry(entry, index, itemClassName),
              )}
            </DropdownMenuGroup>
            {group.separator && <DropdownMenuSeparator />}
          </div>
        ))}

        {items && (
          <DropdownMenuGroup>
            {items.map((entry, index) =>
              renderEntry(entry, index, itemClassName),
            )}
          </DropdownMenuGroup>
        )}
        {children}
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
