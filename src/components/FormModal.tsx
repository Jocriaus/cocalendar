import type { ReactElement, ReactNode } from 'react'
import { useState } from 'react'
import type { LucideIcon } from 'lucide-react'
import type { FieldValues, UseFormReturn } from 'react-hook-form'
import type { BaseComponentProps } from '#/types'
import { cn } from '#/lib/utils'
import type { FormProps } from './Form'
import { Form } from './Form'
import { Button } from './ui/Button'
import { ModalLoadingSkeleton, mobileModalClasses, modalSizes } from './Modal'
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from './ui/Dialog'
import { ScrollArea } from './ui/scroll-area'

export interface FormModalProps<TFieldValues extends FieldValues = FieldValues>
  extends
    Omit<FormProps<TFieldValues>, 'children' | 'title' | 'action'>,
    BaseComponentProps<
      ReactNode | ((form: UseFormReturn<TFieldValues>) => ReactNode)
    > {
  size?: keyof typeof modalSizes
  open?: boolean
  onOpenChange?: (open: boolean) => void
  defaultOpen?: boolean
  isLoading?: boolean
  trigger?: ReactNode
  modalClassName?: string
  showCloseButton?: boolean
  submitText?: string
  cancelText?: string
  closeOnSuccess?: boolean
  children?: ReactNode | ((form: UseFormReturn<TFieldValues>) => ReactNode)
  hasScrollArea?: boolean
}

export const FormModal = <TFieldValues extends FieldValues = FieldValues>({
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
  action,
  className,
  modalClassName,
  wrapperClassName,
  containerClassName,
  contentClassName,
  headerClassName,
  footerClassName,
  titleClassName,
  descriptionClassName,
  labelClassName,
  messageClassName,
  size = 'md',
  showCloseButton = false,
  submitText = 'Submit',
  cancelText = 'Cancel',
  closeOnSuccess = false,
  children,
  onSuccess,
  hasScrollArea = true,
  ...formProps
}: FormModalProps<TFieldValues>) => {
  const [uncontrolledOpen, setUncontrolledOpen] = useState(defaultOpen ?? false)
  const isControlled = open !== undefined
  const isOpen = isControlled ? open : uncontrolledOpen

  const handleOpenChange = (newOpen: boolean) => {
    if (!isControlled) {
      setUncontrolledOpen(newOpen)
    }
    onOpenChange?.(newOpen)
  }

  const Icon =
    typeof icon === 'function' ||
    (icon && typeof icon === 'object' && 'render' in icon)
      ? (icon as LucideIcon)
      : null
  const hasHeader = Boolean(icon || title || description)

  return (
    <Dialog
      open={isOpen}
      onOpenChange={(nextOpen, eventDetails) => {
        if (!nextOpen && isLoading) {
          eventDetails.cancel()
          return
        }
        handleOpenChange(nextOpen)
      }}
    >
      {trigger && <DialogTrigger render={trigger as ReactElement} />}
      <DialogContent
        aria-busy={isLoading}
        showCloseButton={showCloseButton && !isLoading}
        className={cn(
          'px-5',
          mobileModalClasses.content,
          modalSizes[size],
          wrapperClassName,
          className,
          modalClassName,
        )}
      >
        <Form<TFieldValues>
          {...formProps}
          // Form spreads props after its own class, so keep its w-full here.
          className={cn('w-full', mobileModalClasses.column)}
          onSubmit={(values, event) => {
            if (isLoading) return
            return formProps.onSubmit(values, event)
          }}
          onSuccess={(form) => {
            onSuccess?.(form)
            if (closeOnSuccess) {
              handleOpenChange(false)
            }
          }}
        >
          {(form) => {
            const body = (
              <>
                {label && <div className={labelClassName}>{label}</div>}

                <div className={contentClassName}>
                  {typeof children === 'function' ? children(form) : children}
                </div>

                {message && <div className={messageClassName}>{message}</div>}
              </>
            )

            const renderedFooter =
              typeof footer === 'function'
                ? footer(form)
                : (footer ?? (
                    <>
                      {cancelText && (
                        <DialogClose
                          disabled={isLoading}
                          render={
                            <Button
                              variant="outline"
                              type="button"
                              disabled={isLoading}
                            >
                              {cancelText}
                            </Button>
                          }
                        />
                      )}
                      {submitText && (
                        <Button type="submit" disabled={isLoading}>
                          {submitText}
                        </Button>
                      )}
                    </>
                  ))

            return (
              <div className="flex flex-col gap-6 max-sm:min-h-0">
                {hasHeader && (
                  <DialogHeader className={headerClassName}>
                    {Icon ? <Icon aria-hidden="true" /> : (icon as ReactNode)}
                    {title && (
                      <DialogTitle className={titleClassName}>
                        {title}
                      </DialogTitle>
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
                  {Boolean(children) &&
                    (hasScrollArea ? (
                      <ScrollArea
                        className={cn(
                          '-mx- flex max-h-[65vh] flex-col',
                          mobileModalClasses.scrollArea,
                        )}
                        scrollbarClassName="translate-x-3.5"
                      >
                        <div className={cn('p-1', containerClassName)}>
                          {body}
                        </div>
                      </ScrollArea>
                    ) : containerClassName ? (
                      <div className={containerClassName}>{body}</div>
                    ) : (
                      body
                    ))}
                </div>

                {!isLoading && (
                  <DialogFooter className={footerClassName}>
                    {renderedFooter}
                  </DialogFooter>
                )}
              </div>
            )
          }}
        </Form>
      </DialogContent>
    </Dialog>
  )
}
