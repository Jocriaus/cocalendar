import type { ReactNode } from 'react'
import type { BaseFieldProps } from './common.types'

export interface ToggleOption<TValue extends string = string> {
  value: TValue
  label: ReactNode
  /** Small secondary text inside the pill, e.g. a count */
  hint?: ReactNode
  disabled?: boolean
}

/** One pill, or with `multiple` several: the form then holds a list. */
export type ToggleValue<TValue extends string = string> = TValue | '' | TValue[]

/** Pill group bound to react-hook-form, for compact choices. */
export interface ToggleGroupFieldProps<
  TValue extends string = string,
> extends BaseFieldProps {
  name?: string
  options: ToggleOption<TValue>[]
  /** Lets several pills be pressed at once. */
  multiple?: boolean
  value?: ToggleValue<TValue>
  defaultValue?: ToggleValue<TValue>
  /** @default true */
  useForm?: boolean
  showDirty?: boolean
  required?: boolean
  groupClassName?: string
  itemClassName?: string
  customMessage?: ReactNode
  onValueChange?: (value: ToggleValue<TValue>) => void
}
