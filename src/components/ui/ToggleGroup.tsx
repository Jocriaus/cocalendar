import { ToggleGroup as ToggleGroupPrimitive } from '@base-ui/react/toggle-group'
import type { ToggleGroupProps as ToggleGroupRootProps } from '@base-ui/react/toggle-group'
import { Toggle as TogglePrimitive } from '@base-ui/react/toggle'
import type { ToggleProps as ToggleRootProps } from '@base-ui/react/toggle'
import { cn } from '#/lib/utils'

export type ToggleGroupProps = ToggleGroupRootProps<string>
export type ToggleProps = ToggleRootProps<string>

export function ToggleGroup({ className, ...props }: ToggleGroupProps) {
  return (
    <ToggleGroupPrimitive
      data-slot="toggle-group"
      className={cn('flex flex-wrap gap-1.5', className)}
      {...props}
    />
  )
}

export function Toggle({ className, ...props }: ToggleProps) {
  return (
    <TogglePrimitive
      data-slot="toggle"
      className={cn(
        'inline-flex h-9 min-w-9 cursor-pointer items-center justify-center gap-1.5 rounded-lg border border-border bg-background px-3 text-sm font-medium text-foreground transition-colors outline-none select-none',
        'hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background',
        'data-pressed:border-primary data-pressed:bg-primary data-pressed:text-primary-foreground data-pressed:hover:bg-primary/90',
        'data-disabled:cursor-not-allowed data-disabled:opacity-50',
        'aria-invalid:border-destructive',
        className,
      )}
      {...props}
    />
  )
}
