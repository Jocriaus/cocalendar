import { cn } from '#/lib/utils'

// The product name set in type stands in for a logo until one is made.
export const Wordmark = ({ className }: { className?: string }) => (
  <span
    className={cn(
      'font-heading text-xl font-extrabold tracking-tight text-foreground',
      className,
    )}
  >
    Co<span className="text-primary">Calendar</span>
  </span>
)
