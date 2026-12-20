import Link from 'next/link'
import type { ComponentProps } from 'react'
import { cn } from '#/lib/utils'

/** An inline text link on the sign-in pages. */
export const AuthLink = ({
  className,
  ...props
}: ComponentProps<typeof Link>) => (
  <Link
    className={cn(
      'rounded-sm font-medium text-primary underline-offset-4 hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring',
      className,
    )}
    {...props}
  />
)
