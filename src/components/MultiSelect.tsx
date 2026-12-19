import { useMemo, useRef } from 'react'
import { X } from 'lucide-react'
import { multiValues } from '#/helpers/filters.helpers'
import { useFormField } from '#/hooks'
import { BaseFieldWrapper } from './common/BaseFieldWrapper'
import {
  Combobox,
  ComboboxChip,
  ComboboxChipRemove,
  ComboboxChips,
  ComboboxCollection,
  ComboboxEmpty,
  ComboboxGroup,
  ComboboxGroupLabel,
  ComboboxInput,
  ComboboxItem,
  ComboboxItemIndicator,
  ComboboxList,
  ComboboxPopup,
  ComboboxPortal,
  ComboboxPositioner,
  ComboboxValue,
} from './ui/Combobox'

export interface MultiSelectOption {
  value: string
  label: string
}

export interface MultiSelectGroup {
  label: string
  options: MultiSelectOption[]
}

export interface MultiSelectProps {
  name: string
  label: string
  options: MultiSelectOption[] | MultiSelectGroup[]
  placeholder?: string
  disabled?: boolean
}

// Base UI's shape for a headed group of items.
interface ItemGroup {
  value: string
  items: MultiSelectOption[]
}

const isGrouped = (
  options: MultiSelectOption[] | MultiSelectGroup[],
): options is MultiSelectGroup[] =>
  options.length > 0 && 'options' in options[0]

/**
 * Picks several options. The form holds them joined by commas ("a,b"), the
 * shape the API's list filters take and a filter's URL can carry.
 */
export function MultiSelect({
  name,
  label,
  options,
  placeholder = 'Any',
  disabled,
}: MultiSelectProps) {
  const field = useFormField<string>(name)
  const chips = useRef<HTMLDivElement>(null)
  const joined = typeof field.value === 'string' ? field.value : ''

  const flat = isGrouped(options)
    ? options.flatMap((group) => group.options)
    : options
  const items: MultiSelectOption[] | ItemGroup[] = isGrouped(options)
    ? options.map((group) => ({ value: group.label, items: group.options }))
    : options

  // Base UI drops the typed text whenever the value changes identity, and
  // callers rebuild their options every render.
  const flatKey = JSON.stringify(flat)
  const selected = useMemo(() => {
    const picked = multiValues(joined)
    return (JSON.parse(flatKey) as MultiSelectOption[]).filter((option) =>
      picked.includes(option.value),
    )
  }, [joined, flatKey])

  const item = (option: MultiSelectOption) => (
    <ComboboxItem key={option.value} value={option}>
      {option.label}
      <ComboboxItemIndicator />
    </ComboboxItem>
  )

  return (
    <BaseFieldWrapper id={name} name={name} label={label} disabled={disabled}>
      <Combobox<MultiSelectOption, true>
        multiple
        items={items}
        value={selected}
        disabled={disabled}
        isItemEqualToValue={(option, picked) => option.value === picked.value}
        itemToStringLabel={(option) => option.label}
        itemToStringValue={(option) => option.value}
        onValueChange={(next) =>
          field.setValue(next.map((option) => option.value).join(','))
        }
      >
        <ComboboxChips
          ref={chips}
          className="min-h-9 rounded-xl border border-input bg-white px-3 focus-within:border-ring focus-within:ring-1 focus-within:ring-ring"
        >
          <ComboboxValue>
            {(value: MultiSelectOption[]) => (
              <>
                {value.map((option) => (
                  <ComboboxChip key={option.value} aria-label={option.label}>
                    {option.label}
                    <ComboboxChipRemove aria-label={`Remove ${option.label}`}>
                      <X className="size-3" aria-hidden="true" />
                    </ComboboxChipRemove>
                  </ComboboxChip>
                ))}
                <ComboboxInput
                  id={name}
                  placeholder={value.length ? '' : placeholder}
                  className="min-w-16 flex-1"
                />
              </>
            )}
          </ComboboxValue>
        </ComboboxChips>

        <ComboboxPortal>
          {/* Anchored to the whole box, not to the input after the chips. */}
          <ComboboxPositioner anchor={chips}>
            <ComboboxPopup>
              <ComboboxEmpty>No match.</ComboboxEmpty>
              <ComboboxList>
                {isGrouped(options)
                  ? (group: ItemGroup) => (
                      <ComboboxGroup key={group.value} items={group.items}>
                        <ComboboxGroupLabel>{group.value}</ComboboxGroupLabel>
                        <ComboboxCollection>{item}</ComboboxCollection>
                      </ComboboxGroup>
                    )
                  : item}
              </ComboboxList>
            </ComboboxPopup>
          </ComboboxPositioner>
        </ComboboxPortal>
      </Combobox>
    </BaseFieldWrapper>
  )
}
