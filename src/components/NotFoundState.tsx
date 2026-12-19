import type { ReactNode } from 'react'
import { ArrowLeft, SearchX } from 'lucide-react'
import { Empty } from './Empty'
import { Button } from './ui/Button'
import { StateIllustration } from './common/StateIllustration'
import { cn } from '#/lib/utils'

export interface NotFoundStateProps {
  label?: ReactNode
  footer?: ReactNode
  title?: ReactNode
  message?: ReactNode
  onBack?: () => void
  backLabel?: string
  className?: string
}

export const NotFoundState = ({
  label = 'Not found',
  footer = 'Return to the list to find another item.',
  title = 'Not found',
  message = 'The item may have been removed, or the link may be incorrect.',
  onBack,
  backLabel = 'Go back',
  className,
}: NotFoundStateProps) => (
  <section
    className={cn(
      'relative isolate mx-auto flex min-h-[calc(100svh-12rem)] max-w-5xl items-center justify-center px-4 py-12 sm:px-6 sm:py-16',
      className,
    )}
  >
    <div className="relative z-10 w-full max-w-lg text-center">
      <StateIllustration text="404" icon={SearchX} />
      {label && (
        <p className="text-primary mb-3 text-xs font-semibold tracking-[0.2em] uppercase">
          {label}
        </p>
      )}
      <Empty
        variant="ghost"
        icon={null}
        title={title}
        description={message}
        className="gap-0 p-0 [&>div:last-child]:gap-3 [&>div:last-child]:pt-8"
        titleClassName="text-2xl sm:text-3xl font-semibold tracking-tight"
        descriptionClassName="mt-4 max-w-sm text-sm leading-6 wrap-anywhere sm:text-base"

        action={
          onBack && (
            <Button className="h-11 gap-2 px-6" onClick={onBack}>
              <ArrowLeft aria-hidden="true" />
              {backLabel}
            </Button>
          )
        }
      />
      {footer && (
        <p className="text-muted-foreground mt-6 text-xs leading-5">{footer}</p>
      )}
    </div>
  </section>
)
