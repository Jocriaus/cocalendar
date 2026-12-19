import { useState } from 'react'
import type { ChangeEvent, KeyboardEvent, ReactNode } from 'react'
import { Eye, EyeOff, MoreHorizontal } from 'lucide-react'
import { cn } from '#/lib/utils'
import { sanitize } from '#/helpers'
import { useFormField } from '#/hooks'
import { BaseFieldWrapper } from './common/BaseFieldWrapper'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuTrigger,
} from './ui/DropdownMenu'
import {
  InputGroup,
  InputGroupAddon,
  InputGroupButton,
  InputGroupInput,
  InputGroupText,
} from './ui/InputGroup'
import {
  cleanGradeValue,
  cleanNumbersOnlyValue,
  defaultPlaceholder,
  isAllowedInputKey,
  shouldBlockGradeDot,
} from '../helpers/input.helpers'
import type { InputProps, PrefixSuffixType } from '../types/input.types'

export const Input = ({
  name,
  label,
  description,
  type,
  placeholder,

  wrapperClassName,
  inputClassName,
  labelClassName,
  descriptionClassName,
  inputGroupClassName,

  prefix,
  prefixType = 'default',
  prefixIcon,
  prefixButtonProps,
  suffix,
  suffixType = 'default',
  suffixIcon,
  suffixButtonProps,
  items,
  customMessage = null,
  descriptionPlacement = 'start',
  labelPosition = 'top',

  numbersOnly = false,
  asGrade = false,
  allowAnyCharacters = false,

  useForm = true,
  showDirty = false,
  required = false,

  isInvalid = false,

  onChange,
  onKeyDown,
  ...rest
}: InputProps) => {
  const [showPassword, setShowPassword] = useState(false)
  const { registeredProps, errorMessage, hasError, isDirty } = useFormField(
    name,
    { useForm },
  )

  const targetId = rest.id || name
  const descriptionId =
    targetId && description ? `${targetId}-description` : undefined
  const errorId = targetId && errorMessage ? `${targetId}-error` : undefined
  const ariaDescribedBy =
    [descriptionId, errorId].filter(Boolean).join(' ') || undefined
  const hasPrefix = Boolean(prefix || prefixIcon)
  const hasSuffix = Boolean(suffix || suffixIcon)

  const renderAddon = (
    content: ReactNode,
    addonType: PrefixSuffixType,
    icon: ReactNode,
    buttonProps: InputProps['prefixButtonProps'],
    align: 'start' | 'end',
  ) => {
    switch (addonType) {
      case 'dropdown':
        return (
          <DropdownMenu>
            <DropdownMenuTrigger
              disabled={rest.disabled}
              render={<InputGroupButton variant="ghost" type="button" />}
            >
              {icon || <MoreHorizontal className="size-4" />}
            </DropdownMenuTrigger>
            <DropdownMenuContent align={align}>
              {items || content}
            </DropdownMenuContent>
          </DropdownMenu>
        )

      case 'button':
        return (
          <InputGroupButton
            {...buttonProps}
            type="button"
            disabled={rest.disabled || buttonProps?.disabled}
            className={cn('w-auto min-w-7 px-1.5', buttonProps?.className)}
          >
            {icon ?? content}
          </InputGroupButton>
        )

      case 'icon':
        return (
          <InputGroupText
            className="flex items-center [&_svg]:size-4"
            aria-hidden="true"
          >
            {icon ?? content}
          </InputGroupText>
        )

      case 'text':
        return <InputGroupText>{content}</InputGroupText>

      default:
        return content
    }
  }

  const handleKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
    if (asGrade) {
      if (!isAllowedInputKey(e.key, e.ctrlKey || e.metaKey)) {
        e.preventDefault()
      }
      if (shouldBlockGradeDot(e.key, e.currentTarget.value)) {
        e.preventDefault()
      }
    } else if (numbersOnly) {
      if (!isAllowedInputKey(e.key, e.ctrlKey || e.metaKey)) {
        e.preventDefault()
      }
    }
    onKeyDown?.(e)
  }

  const handleChange = async (e: ChangeEvent<HTMLInputElement>) => {
    if (asGrade) {
      e.target.value = cleanGradeValue(e.target.value)
    } else if (numbersOnly) {
      e.target.value = cleanNumbersOnlyValue(e.target.value)
    }

    // Fields that opt in (search boxes) keep every character people type.
    if (!allowAnyCharacters) e.target.value = sanitize(e.target.value)

    if (registeredProps.onChange) {
      await registeredProps.onChange(e)
    }

    onChange?.(e)
  }

  const inputHasError = hasError || isInvalid || false

  return (
    <BaseFieldWrapper
      id={targetId}
      name={name}
      label={label}
      description={description}
      disabled={rest.disabled}
      wrapperClassName={wrapperClassName}
      labelClassName={labelClassName}
      descriptionClassName={descriptionClassName}
      descriptionPlacement={descriptionPlacement}
      labelPosition={labelPosition}
      customMessage={customMessage}
      errorMessage={errorMessage}
      hasError={inputHasError}
      isDirty={isDirty}
      showDirty={showDirty}
      descriptionId={descriptionId}
      errorId={errorId}
      required={required}
    >
      <InputGroup
        aria-invalid={inputHasError}
        aria-describedby={ariaDescribedBy}
        className={cn(
          'overflow-hidden',
          inputGroupClassName,
          showDirty &&
            isDirty &&
            'bg-amber-50/80 border-amber-300 ring-1 ring-amber-300/40',
        )}
      >
        {hasPrefix && (
          <InputGroupAddon>
            {renderAddon(
              prefix,
              prefixType,
              prefixIcon,
              prefixButtonProps,
              'start',
            )}
          </InputGroupAddon>
        )}

        <InputGroupInput
          {...registeredProps}
          inputMode={numbersOnly ? 'decimal' : undefined}
          {...rest}
          id={targetId}
          name={name}
          type={
            type === 'password' ? (showPassword ? 'text' : 'password') : type
          }
          placeholder={
            placeholder ??
            defaultPlaceholder({ type, numbersOnly, asGrade, label })
          }
          className={cn(
            inputClassName,
            hasPrefix && 'pl-0',
            hasSuffix && 'pr-0',
          )}
          aria-invalid={inputHasError}
          aria-describedby={ariaDescribedBy}
          onKeyDown={handleKeyDown}
          onChange={handleChange}
        />

        {(hasSuffix || type === 'password') && (
          <InputGroupAddon align="inline-end" className="gap-1">
            {hasSuffix &&
              renderAddon(
                suffix,
                suffixType,
                suffixIcon,
                suffixButtonProps,
                'end',
              )}
            {type === 'password' && (
              <InputGroupButton
                variant="ghost"
                type="button"
                disabled={rest.disabled}
                onClick={() => setShowPassword((prev) => !prev)}
                tabIndex={-1}
                aria-label={showPassword ? 'Hide password' : 'Show password'}
                aria-pressed={showPassword}
              >
                {showPassword ? (
                  <EyeOff className="size-4" />
                ) : (
                  <Eye className="size-4" />
                )}
              </InputGroupButton>
            )}
          </InputGroupAddon>
        )}
      </InputGroup>
    </BaseFieldWrapper>
  )
}

export { Input as InputBase }
export type { InputProps }
