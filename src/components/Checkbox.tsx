import { useId, useState } from 'react'
import { cn } from '#/lib/utils'
import { useFormField } from '#/hooks'
import { Checkbox as CheckboxPrimitive } from './ui/Checkbox'
import { BaseFieldWrapper } from './common/BaseFieldWrapper'
import type { CheckboxProps } from '../types/checkbox.types'

export const Checkbox = ({
  id,
  name,
  label,
  description,
  disabled = false,
  checked: checkedProp,
  defaultChecked = false,
  wrapperClassName,
  labelClassName,
  descriptionClassName,
  className,
  checkboxClassName,
  labelPosition = 'right',
  descriptionPlacement = 'start',
  customMessage = null,
  useForm = true,
  showDirty = false,
  onCheckedChange,
  onChange,
  'aria-describedby': describedBy,
  'aria-invalid': ariaInvalid,
  ...rest
}: CheckboxProps) => {
  const generatedId = useId()
  const fieldId = id ?? name ?? generatedId
  const [uncontrolledChecked, setUncontrolledChecked] = useState(defaultChecked)
  const { isConnected, value, setValue, errorMessage, hasError, isDirty } =
    useFormField<boolean>(name, { useForm })

  const isFormBound = isConnected && checkedProp === undefined
  const currentChecked = isFormBound
    ? Boolean(value)
    : checkedProp !== undefined
      ? checkedProp
      : uncontrolledChecked

  const descriptionId = description ? `${fieldId}-description` : undefined
  const errorId = errorMessage ? `${fieldId}-error` : undefined
  const ariaDescribedBy =
    [describedBy, descriptionId, errorId].filter(Boolean).join(' ') || undefined

  const handleCheckedChange: NonNullable<CheckboxProps['onCheckedChange']> = (
    nextChecked,
    details,
  ) => {
    if (disabled) return

    onCheckedChange?.(nextChecked, details)
    if (details.isCanceled) return

    if (isFormBound) {
      setValue(nextChecked)
    } else if (checkedProp === undefined) {
      setUncontrolledChecked(nextChecked)
    }

    onChange?.(nextChecked)
  }

  return (
    <BaseFieldWrapper
      id={fieldId}
      name={name}
      label={label}
      description={description}
      disabled={disabled}
      wrapperClassName={wrapperClassName}
      labelClassName={cn('select-none', labelClassName)}
      containerClassName="gap-2"
      descriptionClassName={descriptionClassName}
      descriptionPlacement={descriptionPlacement}
      labelPosition={labelPosition}
      customMessage={customMessage}
      errorMessage={errorMessage}
      hasError={hasError}
      isDirty={isDirty}
      showDirty={showDirty}
      descriptionId={descriptionId}
      errorId={errorId}
    >
      <CheckboxPrimitive
        {...rest}
        id={fieldId}
        name={name}
        disabled={disabled}
        checked={currentChecked}
        onCheckedChange={handleCheckedChange}
        aria-invalid={hasError || ariaInvalid}
        aria-describedby={ariaDescribedBy}
        className={cn(
          showDirty && isDirty && 'ring-2 ring-amber-400 ring-offset-1',
          hasError && 'ring-2 ring-destructive ring-offset-1',
          className,
          checkboxClassName,
        )}
      />
    </BaseFieldWrapper>
  )
}

export { Checkbox as CheckboxBase }
export type { CheckboxProps }
