import type { ReactElement, ReactNode } from 'react'
import type { LucideIcon } from 'lucide-react'
import type { BaseComponentProps } from '#/types'
import { cn } from '#/lib/utils'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from './ui/Dialog'
import { ScrollArea } from './ui/scroll-area'
import { Skeleton } from './ui/skeleton'

export function ModalLoadingSkeleton() {
  return (
    <div role="status" className="flex flex-col gap-6">
      <span className="sr-only">Loading</span>
      <div
        aria-hidden="true"
        className="flex flex-col gap-6 **:data-[slot=skeleton]:animation-duration-[2.4s] **:data-[slot=skeleton]:motion-reduce:animate-none"
      >
        <div className="flex flex-col gap-2">
          <Skeleton className="h-4 w-2/3" />
          <Skeleton className="h-3 w-5/6 [animation-delay:-200ms]" />
        </div>
        <div className="flex flex-col gap-4">
          <div className="flex flex-col gap-2">
            <Skeleton className="h-3 w-1/4 [animation-delay:-400ms]" />
            <Skeleton className="h-10 w-full rounded-lg [animation-delay:-600ms]" />
          </div>
          <div className="flex flex-col gap-2">
            <Skeleton className="h-3 w-1/3 [animation-delay:-800ms]" />
            <Skeleton className="h-10 w-full rounded-lg [animation-delay:-1000ms]" />
          </div>
          <Skeleton className="h-20 w-full rounded-lg [animation-delay:-1200ms]" />
        </div>
        <div className="flex justify-end gap-2">
          <Skeleton className="h-9 w-20 rounded-lg [animation-delay:-1400ms]" />
          <Skeleton className="h-9 w-28 rounded-lg [animation-delay:-1600ms]" />
        </div>
      </div>
    </div>
  )
}

export const modalSizes = {
  sm: 'sm:max-w-sm',
  md: 'sm:max-w-md',
  lg: 'sm:max-w-lg',
  xl: 'sm:max-w-xl',
  '2xl': 'sm:max-w-2xl',
  '3xl': 'sm:max-w-3xl',
  '4xl': 'sm:max-w-4xl',
  '5xl': 'sm:max-w-5xl',
  '6xl': 'sm:max-w-6xl',
} as const

/**
 * Phones only: caps the modal at 70vh and lets the body scroll while the
 * header and buttons stay put. Each level is a shrinkable flex column, and
 * the scroll viewport takes the leftover space instead of a fixed height.
 */
export const mobileModalClasses = {
  content: 'max-sm:flex max-sm:max-h-[80vh] max-sm:flex-col',
  column: 'max-sm:flex max-sm:min-h-0 max-sm:flex-col',
  scrollArea:
    'max-sm:min-h-0 max-sm:max-h-none max-sm:[&>[data-slot=scroll-area-viewport]]:min-h-0 max-sm:[&>[data-slot=scroll-area-viewport]]:flex-1',
} as const

export interface ModalProps extends BaseComponentProps {
  size?: keyof typeof modalSizes
  open?: boolean
  onOpenChange?: (open: boolean) => void
  defaultOpen?: boolean
  isLoading?: boolean
  trigger?: ReactNode
  children?: ReactNode
  showCloseButton?: boolean
  hasScrollArea?: boolean
}

export const Modal = ({
  open,
  onOpenChange,
  defaultOpen,
  isLoading = false,
  trigger,
  icon,
  title,
  description,
  label,
  message,
  footer,
  children,
  size = 'md',
  showCloseButton = true,
  className,
  wrapperClassName,
  containerClassName,
  contentClassName,
  headerClassName,
  footerClassName,
  titleClassName,
  descriptionClassName,
  labelClassName,
  messageClassName,
  hasScrollArea = true,
}: ModalProps) => {
  const Icon =
    typeof icon === 'function' ||
    (icon && typeof icon === 'object' && 'render' in icon)
      ? (icon as LucideIcon)
      : null

  const hasHeader = Boolean(icon || title || description)
  const body = (
    <>
      {label && <div className={labelClassName}>{label}</div>}
      {contentClassName ? (
        <div className={contentClassName}>{children}</div>
      ) : (
        children
      )}
      {message && <div className={messageClassName}>{message}</div>}
    </>
  )

  return (
    <Dialog
      open={open}
      onOpenChange={(nextOpen, eventDetails) => {
        if (!nextOpen && isLoading) {
          eventDetails.cancel()
          return
        }
        onOpenChange?.(nextOpen)
      }}
      defaultOpen={defaultOpen}
    >
      {trigger && <DialogTrigger render={trigger as ReactElement} />}
      <DialogContent
        aria-busy={isLoading}
        showCloseButton={showCloseButton && !isLoading}
        className={cn(
          mobileModalClasses.content,
          modalSizes[size],
          wrapperClassName,
          className,
        )}
      >
        {hasHeader && (
          <DialogHeader className={headerClassName}>
            {Icon ? <Icon aria-hidden="true" /> : (icon as ReactNode)}

            {title && (
              <DialogTitle className={titleClassName}>{title}</DialogTitle>
            )}
            {description && (
              <DialogDescription className={descriptionClassName}>
                {description}
              </DialogDescription>
            )}
          </DialogHeader>
        )}

        {isLoading && <ModalLoadingSkeleton />}

        <div
          hidden={isLoading}
          inert={isLoading}
          className={mobileModalClasses.column}
        >
          {Boolean(children) && hasScrollArea ? (
            <ScrollArea
              className={cn(
                '-mx- flex max-h-[65vh] flex-col',
                mobileModalClasses.scrollArea,
              )}
              scrollbarClassName="translate-x-3.5"
            >
              <div className={cn('p-1', containerClassName)}>{body}</div>
            </ScrollArea>
          ) : containerClassName ? (
            <div className={containerClassName}>{body}</div>
          ) : (
            body
          )}
        </div>

        {footer && !isLoading && (
          <DialogFooter className={footerClassName}>{footer}</DialogFooter>
        )}
      </DialogContent>
    </Dialog>
  )
}
