import type { ComponentProps, ReactNode } from 'react'
import type { Checkbox } from '#/components/ui/Checkbox'
import type { BaseFieldProps } from './common.types'
import type {
  FieldDescriptionPlacement,
  FieldLabelPosition,
} from './field-wrapper.types'

export interface CheckboxProps
  extends Omit<ComponentProps<typeof Checkbox>, 'className'>, BaseFieldProps {
  /** Automatically bind to the surrounding react-hook-form context. */
  useForm?: boolean
  showDirty?: boolean
  labelPosition?: FieldLabelPosition
  descriptionPlacement?: FieldDescriptionPlacement
  customMessage?: ReactNode
  checkboxClassName?: string
  onChange?: (checked: boolean) => void
}
