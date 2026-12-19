import type { ReactElement } from 'react'
import { Ellipsis } from 'lucide-react'
import { cn } from 'cn'
import type { DataTableAction } from '#/types/datatable.types'
import { Dropdown, DropdownEntries, dropdownSurfaceClass } from '../Dropdown'
import type { DropdownEntry } from '../Dropdown'
import { Button, buttonVariants } from '../ui/Button'
import {
  ContextMenu,
  ContextMenuContent,
  ContextMenuTrigger,
} from '../ui/context-menu'

const isHidden = <TData,>(action: DataTableAction<TData>, row: TData) =>
  typeof action.hidden === 'function' ? action.hidden(row) : !!action.hidden

// Recursive so a submenu's items get the same row binding and hiding.
function toDropdownEntries<TData>(
  actions: readonly DataTableAction<TData>[],
  row: TData,
  disabled: boolean,
): DropdownEntry[] {
  return actions
    .filter((action) => !isHidden(action, row))
    .map(({ label, icon, variant, className, onClick, items, ...action }) => ({
      label,
      className,
      icon,
      variant,
      disabled: disabled || action.disabled,
      onClick: onClick && (() => onClick(row)),
      items: items && toDropdownEntries(items, row, disabled),
    }))
}

/**
 * Right-click (or long-press on touch) a row for the same actions as its
 * Actions column. The visible buttons stay, since nobody can see this exists.
 */
export function DataTableRowMenu<TData>({
  row,
  actions,
  disabled,
  children,
}: {
  row: TData
  actions: readonly DataTableAction<TData>[]
  disabled: boolean
  children: ReactElement
}) {
  const entries = toDropdownEntries(actions, row, disabled)
  if (!entries.length) return children

  return (
    <ContextMenu disabled={disabled}>
      {/* Long-press would otherwise also start selecting the row's text. */}
      <ContextMenuTrigger
        render={children}
        className="pointer-coarse:select-none"
      />
      <ContextMenuContent className={cn('min-w-50 p-1', dropdownSurfaceClass)}>
        <DropdownEntries items={entries} itemClassName="py-1 px-1.5" />
      </ContextMenuContent>
    </ContextMenu>
  )
}

interface DataTableActionsProps<TData> {
  row: TData
  rowId: string
  actions: readonly DataTableAction<TData>[]
  actionType: 'dropdown' | 'inline'
  disabled: boolean
}

export function DataTableActions<TData>({
  row,
  rowId,
  actions,
  actionType,
  disabled,
}: DataTableActionsProps<TData>) {
  const visibleActions = actions.filter((action) => !isHidden(action, row))

  if (!visibleActions.length) return null

  return (
    <div
      className="inline-flex items-center gap-1"
      data-table-interactive
      onClick={(event) => event.stopPropagation()}
      onKeyDown={(event) => event.stopPropagation()}
    >
      {actionType === 'dropdown' ? (
        <Dropdown
          disabled={disabled}
          itemClassName="py-1 px-1.5"
          className="min-w-50"
          trigger={
            <span
              className={buttonVariants({ variant: 'ghost', size: 'icon' })}
            >
              <Ellipsis aria-hidden="true" />
              <span className="sr-only">Actions for row {rowId}</span>
            </span>
          }
          items={toDropdownEntries(visibleActions, row, disabled)}
        />
      ) : (
        visibleActions.map(
          ({
            label,
            icon: Icon,
            onClick,
            variant,
            disabled: actionDisabled,
            className,
          }) => (
            <Button
              key={label}
              variant={variant === 'destructive' ? 'destructive' : 'ghost'}
              size="sm"
              className={className}
              disabled={disabled || actionDisabled}
              onClick={() => onClick?.(row)}
            >
              {Icon && <Icon className="size-4" />}
              {label}
            </Button>
          ),
        )
      )}
    </div>
  )
}
