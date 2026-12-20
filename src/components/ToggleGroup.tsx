import { useState } from 'react'
import { cn } from '#/lib/utils'
import { useFormField } from '#/hooks'
import { Toggle, ToggleGroup as ToggleGroupPrimitive } from './ui/ToggleGroup'
import { BaseFieldWrapper } from './common/BaseFieldWrapper'
import type {
  ToggleGroupFieldProps,
  ToggleOption,
  ToggleValue,
} from '../types/toggle-group.types'

export function ToggleGroup<TValue extends string = string>({
  name,
  label,
  description,
  options,
  multiple = false,
  disabled = false,
  required = false,
  value: valueProp,
  defaultValue = multiple ? [] : '',
  useForm = true,
  showDirty = false,
  groupClassName,
  itemClassName,
  customMessage = null,
  onValueChange,
  wrapperClassName,
  containerClassName,
  labelClassName,
  descriptionClassName,
}: ToggleGroupFieldProps<TValue>) {
  const [uncontrolledValue, setUncontrolledValue] =
    useState<ToggleValue<TValue>>(defaultValue)
  const { isConnected, value, setValue, errorMessage, hasError, isDirty } =
    useFormField<ToggleValue<TValue>>(name, { useForm })

  const isFormBound = isConnected && valueProp === undefined
  const currentValue: ToggleValue<TValue> = isFormBound
    ? (value ?? defaultValue)
    : valueProp !== undefined
      ? valueProp
      : uncontrolledValue
  const pressed: TValue[] = Array.isArray(currentValue)
    ? currentValue
    : currentValue === ''
      ? []
      : [currentValue]

  const descriptionId = name && description ? `${name}-description` : undefined
  const errorId = name && errorMessage ? `${name}-error` : undefined

  // base-ui reports an array. A single field keeps one value, so a re-click
  // clears it; a multiple field keeps the whole list.
  const handleValueChange = (group: TValue[]) => {
    if (disabled) return
    const next: ToggleValue<TValue> = multiple ? group : (group[0] ?? '')
    if (isFormBound) setValue(next)
    else if (valueProp === undefined) setUncontrolledValue(next)
    onValueChange?.(next)
  }

  return (
    <BaseFieldWrapper
      id={name}
      name={name}
      label={label}
      description={description}
      disabled={disabled}
      required={required}
      wrapperClassName={wrapperClassName}
      containerClassName={containerClassName}
      labelClassName={labelClassName}
      descriptionClassName={descriptionClassName}
      customMessage={customMessage}
      errorMessage={errorMessage}
      hasError={hasError}
      isDirty={isDirty}
      showDirty={showDirty}
      descriptionId={descriptionId}
      errorId={errorId}
    >
      <ToggleGroupPrimitive
        id={name}
        multiple={multiple}
        disabled={disabled}
        value={pressed}
        onValueChange={(group: string[]) =>
          handleValueChange(group as TValue[])
        }
        // The label's `for` cannot point at a group, so it names it here.
        aria-label={typeof label === 'string' ? label : undefined}
        aria-invalid={hasError || undefined}
        aria-describedby={
          [descriptionId, errorId].filter(Boolean).join(' ') || undefined
        }
        className={groupClassName}
      >
        {options.map((option: ToggleOption<TValue>) => (
          <Toggle
            key={String(option.value)}
            value={option.value}
            disabled={option.disabled}
            aria-invalid={hasError || undefined}
            className={cn(
              option.hint !== undefined && 'h-auto flex-col gap-0 py-1.5',
              itemClassName,
            )}
          >
            <span className="leading-4">{option.label}</span>
            {option.hint !== undefined && (
              <span className="mt-1 text-xs leading-3 font-normal opacity-70">
                {option.hint}
              </span>
            )}
          </Toggle>
        ))}
      </ToggleGroupPrimitive>
    </BaseFieldWrapper>
  )
}

export type { ToggleGroupFieldProps, ToggleOption, ToggleValue }
