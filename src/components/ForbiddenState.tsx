import type { ReactNode } from 'react'
import { createPortal } from 'react-dom'
import Link from 'next/link'
import { ArrowLeft, ShieldBan } from 'lucide-react'
import { Empty } from './Empty'
import { Button } from './ui/Button'
import { StateIllustration } from './common/StateIllustration'
import { cn } from '#/lib/utils'
import { AuthAtmosphere } from './background/AuthAtmosphere'

export interface ForbiddenStateProps {
  label?: ReactNode
  footer?: ReactNode
  title?: ReactNode
  message?: ReactNode
  className?: string
}

export const ForbiddenState = ({
  label = 'Access denied',
  footer = 'If you need access, please contact your administrator.',
  title = 'You do not have access to this page',
  message = 'Your account does not have permission to view this page.',
  className,
}: ForbiddenStateProps) =>
  createPortal(
    <section
      className={cn(
        'fixed inset-0 isolate z-50 flex min-h-svh flex-col items-center overflow-y-auto bg-background px-4 py-12 sm:px-6 sm:py-16',
        className,
      )}
    >
      <AuthAtmosphere />
      <div className="relative z-10 my-auto w-full max-w-lg shrink-0 text-center">
        <StateIllustration text="Denied" icon={ShieldBan} />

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
            <Button
              render={<Link href="/" />}
              nativeButton={false}
              size="lg"
              className="h-11 gap-2 px-6"
            >
              <ArrowLeft aria-hidden="true" />
              Go Home
            </Button>
          }
        />
        {footer && (
          <p className="text-muted-foreground mt-6 text-xs leading-5">
            {footer}
          </p>
        )}
      </div>
    </section>,
    document.body,
  )
