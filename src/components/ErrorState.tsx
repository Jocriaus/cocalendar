import type { ReactNode } from 'react'
import { ArrowLeft, RefreshCw, TriangleAlert } from 'lucide-react'
import { Empty } from './Empty'
import { Button } from './ui/Button'
import { StateIllustration } from './common/StateIllustration'
import { cn } from '#/lib/utils'

export interface ErrorStateProps {
  label?: ReactNode
  footer?: ReactNode
  title?: ReactNode
  message?: ReactNode
  /** The big faded word behind the icon; keep it short so it fits on phones. */
  illustrationText?: string
  onBack?: () => void
  backLabel?: string
  className?: string
  footerClassName?: string
  onRetry?: () => void
  retryLabel?: string
  isRetrying?: boolean
  /** One more button, shown between Retry and Back */
  extraAction?: ReactNode
}

export const ErrorState = ({
  label = 'Request error',
  footer = 'If this keeps happening, please contact your administrator.',
  title = 'Unable to load details',
  message = 'Something went wrong. Please try again.',
  illustrationText = 'Oops',
  onBack,
  backLabel = 'Go back',
  className,
  footerClassName,
  onRetry,
  retryLabel = 'Try again',
  isRetrying = false,
  extraAction,
}: ErrorStateProps) => (
  <section
    className={cn(
      'relative isolate mx-auto flex min-h-[calc(100svh-12rem)] max-w-5xl items-center justify-center px-4 py-12 sm:px-6 sm:py-16',
      className,
    )}
  >
    <div className="relative z-10 w-full max-w-lg text-center">
      <StateIllustration text={illustrationText} icon={TriangleAlert} />
      {label && (
        <p className="text-primary mb-3 text-xs font-semibold tracking-[0.2em] uppercase">
          {label}
        </p>
      )}
      <Empty
        variant="ghost"
        icon={null}
        title={title}
        description={<span role="alert">{message}</span>}
        className="gap-0 p-0 [&>div:last-child]:gap-3 [&>div:last-child]:pt-8"
        titleClassName="text-2xl sm:text-3xl font-semibold tracking-tight"
        descriptionClassName="mt-4 max-w-sm text-sm leading-6 wrap-anywhere sm:text-base"
        action={
          onRetry && (
            <Button
              className="h-11 gap-2 px-6"
              onClick={onRetry}
              disabled={isRetrying}
            >
              <RefreshCw
                aria-hidden="true"
                className={cn(isRetrying && 'motion-safe:animate-spin')}
              />
              {isRetrying ? 'Retrying...' : retryLabel}
            </Button>
          )
        }
        secondaryAction={
          (extraAction || onBack) && (
            <>
              {extraAction}
              {onBack && (
                <Button
                  className="h-11 gap-2 px-6"
                  variant="outline"
                  onClick={onBack}
                >
                  <ArrowLeft aria-hidden="true" />
                  {backLabel}
                </Button>
              )}
            </>
          )
        }
      />
      {footer && (
        <p
          className={cn(
            'text-muted-foreground mt-6 text-xs leading-5',
            footerClassName,
          )}
        >
          {footer}
        </p>
      )}
    </div>
  </section>
)
