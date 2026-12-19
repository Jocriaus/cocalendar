import type { ComponentProps } from 'react'
import { cn } from '#/lib/utils'
import { Avatar as UIAvatar, AvatarFallback, AvatarImage } from './ui/avatar'

const sizes = {
  sm: 'size-8',
  md: 'size-10',
  lg: 'size-12',
} as const

interface AvatarProps extends Omit<
  ComponentProps<typeof UIAvatar>,
  'children' | 'size'
> {
  src?: string
  alt?: string | null
  size?: keyof typeof sizes
  fallbackClassName?: string
}

const getInitials = (name?: string) => {
  const parts = name?.trim().split(/\s+/).filter(Boolean) ?? []
  if (parts.length === 0) return '?'
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase()
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase()
}

export const Avatar = ({
  src,
  alt,
  size = 'md',
  className,
  fallbackClassName,
  ...props
}: AvatarProps) => (
  <UIAvatar
    className={cn(
      sizes[size],
      'relative flex overflow-hidden rounded-full',
      className,
    )}
    {...props}
  >
    <AvatarImage src={src} alt={alt || ''} />
    <AvatarFallback
      className={cn(
        'flex size-full items-center justify-center border-2 border-primary/10 bg-primary/10 text-sm font-bold text-primary',
        fallbackClassName,
      )}
    >
      {getInitials(alt || '')}
    </AvatarFallback>
  </UIAvatar>
)
