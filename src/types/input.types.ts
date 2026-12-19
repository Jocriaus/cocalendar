import type { ComponentProps, HTMLInputTypeAttribute, ReactNode } from 'react'
import type { BaseFieldProps } from './common.types'
import type { InputGroupButtonProps } from '#/components/ui/InputGroup'
import type {
  FieldDescriptionPlacement,
  FieldLabelPosition,
} from './field-wrapper.types'

export type PrefixSuffixType =
  'default' | 'text' | 'dropdown' | 'icon' | 'button'
export type DescriptionPlacement = FieldDescriptionPlacement

export interface InputProps
  extends
    Omit<
      ComponentProps<'input'>,
      'prefix' | 'suffix' | 'onChange' | 'onKeyDown'
    >,
    BaseFieldProps {
  name?: string
  type?: HTMLInputTypeAttribute
  placeholder?: string

  inputClassName?: string
  inputGroupClassName?: string

  prefix?: ReactNode
  prefixType?: PrefixSuffixType
  prefixIcon?: ReactNode
  prefixButtonProps?: Omit<InputGroupButtonProps, 'children' | 'type'>
  suffix?: ReactNode
  suffixType?: PrefixSuffixType
  suffixIcon?: ReactNode
  suffixButtonProps?: Omit<InputGroupButtonProps, 'children' | 'type'>
  items?: ReactNode
  customMessage?: ReactNode
  descriptionPlacement?: DescriptionPlacement
  labelPosition?: FieldLabelPosition

  numbersOnly?: boolean
  /**
   * Skips the default stripping of `<` and `>`. Only for text that is never
   * rendered as HTML and is sent as data, such as a search box.
   */
  allowAnyCharacters?: boolean
  asGrade?: boolean

  useForm?: boolean
  showDirty?: boolean

  isInvalid?: boolean

  onChange?: (e: React.ChangeEvent<HTMLInputElement>) => void
  onKeyDown?: (e: React.KeyboardEvent<HTMLInputElement>) => void
}
