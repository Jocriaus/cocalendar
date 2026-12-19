import { useEffect, useMemo, useState } from 'react'
import type { ReactNode } from 'react'
import { ChevronDownIcon, Clock, X } from 'lucide-react'
import { cn } from '#/lib/utils'
import { Input } from './Input'
import { useFormField } from '#/hooks'
import type { BaseFieldProps } from '#/types'
import type {
  FieldDescriptionPlacement,
  FieldLabelPosition,
} from '#/types/field-wrapper.types'
import { BaseFieldWrapper } from './common/BaseFieldWrapper'
import { Button } from './ui/Button'
import { Popover, PopoverContent, PopoverTrigger } from './ui/Popover'
import { ScrollArea } from './ui/scroll-area'

export interface TimePickerProps extends BaseFieldProps {
  id?: string
  name?: string
  /** "HH:mm" (24-hour); "HH:mm:ss" is accepted and trimmed */
  value?: string | null
  defaultValue?: string | null
  placeholder?: string
  /** Inclusive "HH:mm" bounds for the choices offered */
  minTime?: string
  maxTime?: string
  minuteStep?: number
  /**
   * `picker` opens hour, minute and AM/PM columns; `input` is four digit
   * slots (HH:MM) typed like a code, followed by an AM/PM toggle.
   * @default 'picker'
   */
  mode?: 'picker' | 'input'

  disabled?: boolean
  useForm?: boolean
  showDirty?: boolean
  clearable?: boolean

  wrapperClassName?: string
  buttonClassName?: string
  popoverContentClassName?: string
  labelClassName?: string
  descriptionClassName?: string
  descriptionPlacement?: FieldDescriptionPlacement
  labelPosition?: FieldLabelPosition
  customMessage?: ReactNode

  /** Fires with "HH:mm", or an empty string when cleared */
  onChange?: (value: string) => void
  onValueChange?: (value: string) => void
}

const HOURS_12 = [12, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11]

const pad = (num: number) => String(num).padStart(2, '0')

/** Minutes since midnight from "HH:mm" or "HH:mm:ss"; null when malformed. */
export function parseTimeValue(val: unknown): number | null {
  if (typeof val !== 'string') return null
  const match = /^(\d{1,2}):(\d{2})(?::\d{2})?$/.exec(val.trim())
  if (!match) return null
  const hours = Number(match[1])
  const minutes = Number(match[2])
  if (hours > 23 || minutes > 59) return null
  return hours * 60 + minutes
}

export function formatTimeValue(minutes: number): string {
  return `${pad(Math.floor(minutes / 60) % 24)}:${pad(minutes % 60)}`
}

function displayTime(minutes: number): string {
  const hours24 = Math.floor(minutes / 60) % 24
  const hour12 = hours24 % 12 === 0 ? 12 : hours24 % 12
  return `${hour12}:${pad(minutes % 60)} ${hours24 >= 12 ? 'PM' : 'AM'}`
}

type Period = 'AM' | 'PM'

const to24Hour = (hour12: number, period: Period) =>
  period === 'PM' ? (hour12 === 12 ? 12 : hour12 + 12) : hour12 % 12

/** "HHMM" in 12-hour form plus the period, for the digit slots. */
function splitDigits(minutes: number | null): {
  digits: string
  period: Period
} {
  if (minutes === null) return { digits: '', period: 'AM' }
  const hours24 = Math.floor(minutes / 60) % 24
  const hour12 = hours24 % 12 === 0 ? 12 : hours24 % 12
  return {
    digits: `${pad(hour12)}${pad(minutes % 60)}`,
    period: hours24 >= 12 ? 'PM' : 'AM',
  }
}

/** Minutes since midnight for four typed digits, or null when not a valid 12-hour time. */
function digitsToMinutes(digits: string, period: Period): number | null {
  if (!/^\d{4}$/.test(digits)) return null
  const hour12 = Number(digits.slice(0, 2))
  const minute = Number(digits.slice(2))
  if (hour12 < 1 || hour12 > 12 || minute > 59) return null
  return to24Hour(hour12, period) * 60 + minute
}

/**
 * Input mode: four digit slots typed like a code (HH:MM) and an AM/PM toggle.
 * A complete, valid entry commits at once; deleting every digit clears the
 * value; a partial entry leaves the last committed time in place.
 */
function TimeDigitsInput({
  id,
  selected,
  disabled,
  clearable,
  hasError,
  ariaDescribedBy,
  dirty,
  step,
  onCommit,
}: {
  id?: string
  selected: number | null
  disabled: boolean
  clearable: boolean
  hasError: boolean
  ariaDescribedBy?: string
  dirty: boolean
  /** Minutes moved per arrow key press */
  step: number
  onCommit: (minutes: number | null) => void
}) {
  const fromValue = splitDigits(selected)
  const [digits, setDigits] = useState(fromValue.digits)
  const [period, setPeriod] = useState<Period>(fromValue.period)

  // Follow outside changes (reset, picker elsewhere) without fighting typing.
  useEffect(() => {
    setDigits(fromValue.digits)
    setPeriod(fromValue.period)
  }, [fromValue.digits, fromValue.period])

  // Shown as HH:MM; only the digits are kept in state.
  const masked =
    digits.length > 2 ? `${digits.slice(0, 2)}:${digits.slice(2)}` : digits
  const complete = digits.length === 4
  const invalid = complete && digitsToMinutes(digits, period) === null

  const onDigits = (raw: string) => {
    let next = raw.replace(/\D/g, '').slice(0, 4)
    // Deleting the colon alone would change nothing; take the hour digit before it.
    if (next === digits && raw.length < masked.length)
      next = digits.slice(0, 1) + digits.slice(2)
    setDigits(next)
    if (next.length === 0) return onCommit(null)
    const minutes = digitsToMinutes(next, period)
    if (minutes !== null) onCommit(minutes)
  }

  const onPeriod = (next: Period) => {
    setPeriod(next)
    const minutes = digitsToMinutes(digits, next)
    if (minutes !== null) onCommit(minutes)
  }

  // Up and Down move by the step, wrapping past midnight; noon when empty.
  const onArrow = (event: React.KeyboardEvent<HTMLInputElement>) => {
    if (event.key !== 'ArrowUp' && event.key !== 'ArrowDown') return
    event.preventDefault()
    const base = selected ?? 12 * 60
    const delta = event.key === 'ArrowUp' ? step : -step
    const day = 24 * 60
    onCommit((((base + delta) % day) + day) % day)
  }

  return (
    <div className="flex flex-wrap items-center gap-2">
      <Input
        useForm={false}
        id={id}
        type="text"
        inputMode="numeric"
        autoComplete="off"
        maxLength={5}
        placeholder="HH:MM"
        aria-label="Time, hours and minutes"
        aria-invalid={hasError || invalid || undefined}
        aria-describedby={ariaDescribedBy}
        prefixIcon={<Clock aria-hidden="true" />}
        value={masked}
        disabled={disabled}
        onChange={(event) => onDigits(event.target.value)}
        onKeyDown={onArrow}
        wrapperClassName="w-28"
        className={cn('tabular-nums', dirty && 'ring-1 ring-amber-300/40')}
      />

      <div
        role="radiogroup"
        aria-label="AM or PM"
        className="flex h-9.5 rounded-xl border border-input p-0.5"
      >
        {(['AM', 'PM'] as const).map((option) => (
          <Button
            key={option}
            type="button"
            role="radio"
            aria-checked={period === option}
            size="sm"
            disabled={disabled}
            variant={period === option ? 'default' : 'ghost'}
            className="h-full rounded-lg px-3 text-xs"
            onClick={() => onPeriod(option)}
          >
            {option}
          </Button>
        ))}
      </div>

      {clearable && selected !== null && !disabled && (
        <Button
          type="button"
          variant="ghost"
          size="icon-sm"
          aria-label="Clear time"
          onClick={() => onCommit(null)}
        >
          <X className="size-3.5" aria-hidden="true" />
        </Button>
      )}

      {invalid && (
        <p className="w-full text-xs text-destructive" role="alert">
          Enter hours 01 to 12 and minutes 00 to 59.
        </p>
      )}
    </div>
  )
}

/**
 * Hour, minute and AM/PM columns in a popover, the time half of the
 * DateTimePicker, keeping a "HH:mm" string in the form.
 */
export const TimePicker = ({
  id,
  name,
  label,
  description,
  placeholder = 'Select time',
  value: valueProp,
  defaultValue,
  minTime,
  maxTime,
  minuteStep = 5,
  mode = 'picker',

  disabled = false,
  useForm = true,
  showDirty = false,
  clearable = false,

  wrapperClassName,
  labelClassName,
  descriptionClassName,
  buttonClassName,
  popoverContentClassName,
  descriptionPlacement = 'start',
  labelPosition = 'top',
  customMessage = null,

  onChange,
  onValueChange,
}: TimePickerProps) => {
  const [open, setOpen] = useState(false)
  const [uncontrolled, setUncontrolled] = useState<string>(defaultValue ?? '')

  const { isConnected, value, setValue, errorMessage, hasError, isDirty } =
    useFormField<unknown>(name, { useForm })
  const isFormBound = isConnected && valueProp === undefined

  const current = isFormBound
    ? value
    : valueProp !== undefined
      ? valueProp
      : uncontrolled
  const selected = parseTimeValue(current)

  const minMinutes = parseTimeValue(minTime) ?? 0
  const maxMinutes = parseTimeValue(maxTime) ?? 23 * 60 + 59
  const withinBounds = (minutes: number) =>
    minutes >= minMinutes && minutes <= maxMinutes

  const targetId = id || name
  const descriptionId =
    targetId && description ? `${targetId}-description` : undefined
  const errorId = targetId && errorMessage ? `${targetId}-error` : undefined
  const ariaDescribedBy =
    [descriptionId, errorId].filter(Boolean).join(' ') || undefined

  // Columns reflect the selection, or noon until something is picked.
  const hours24 = selected === null ? 12 : Math.floor(selected / 60)
  const currentMinutes = selected === null ? 0 : selected % 60
  const currentHour12 = hours24 % 12 === 0 ? 12 : hours24 % 12
  const currentPeriod: 'AM' | 'PM' = hours24 >= 12 ? 'PM' : 'AM'

  const step = Math.max(1, Math.min(30, minuteStep))
  const minuteOptions = useMemo(() => {
    const list: number[] = []
    for (let i = 0; i < 60; i += step) list.push(i)
    return list
  }, [step])

  const commit = (minutes: number | null) => {
    if (minutes !== null && !withinBounds(minutes)) return
    const next = minutes === null ? '' : formatTimeValue(minutes)
    if (isFormBound) setValue(next)
    else if (valueProp === undefined) setUncontrolled(next)
    onChange?.(next)
    onValueChange?.(next)
  }

  const to24 = (hour12: number, period: 'AM' | 'PM') =>
    period === 'PM' ? (hour12 === 12 ? 12 : hour12 + 12) : hour12 % 12

  const selectHour = (hour12: number) =>
    commit(to24(hour12, currentPeriod) * 60 + currentMinutes)
  const selectMinute = (minute: number) => commit(hours24 * 60 + minute)
  const selectPeriod = (period: 'AM' | 'PM') =>
    commit(to24(currentHour12, period) * 60 + currentMinutes)

  const setNow = () => {
    const now = new Date()
    const rounded = Math.round(now.getMinutes() / step) * step
    commit(now.getHours() * 60 + Math.min(rounded, 59))
  }

  const clear = (event: React.MouseEvent | React.KeyboardEvent) => {
    event.stopPropagation()
    event.preventDefault()
    commit(null)
  }

  const hourAllowed = (hour12: number) => {
    const start = to24(hour12, currentPeriod) * 60
    return start + 59 >= minMinutes && start <= maxMinutes
  }
  const minuteAllowed = (minute: number) => withinBounds(hours24 * 60 + minute)
  const periodAllowed = (period: 'AM' | 'PM') => {
    const start = period === 'AM' ? 0 : 12 * 60
    return start + 12 * 60 - 1 >= minMinutes && start <= maxMinutes
  }

  const choice = (active: boolean, enabled: boolean) =>
    cn(
      'h-9.5 w-full shrink-0 rounded-2xl text-sm font-medium',
      active && 'shadow-xs text-primary-foreground',
      !enabled && 'opacity-40',
    )

  const wrapperProps = {
    id: targetId,
    name,
    label,
    description,
    disabled,
    wrapperClassName,
    labelClassName,
    descriptionClassName,
    descriptionPlacement,
    labelPosition,
    customMessage,
    errorMessage,
    hasError,
    isDirty,
    showDirty,
    descriptionId,
    errorId,
  }

  if (mode === 'input')
    return (
      <BaseFieldWrapper {...wrapperProps}>
        <TimeDigitsInput
          id={targetId}
          selected={selected}
          disabled={disabled}
          clearable={clearable}
          hasError={hasError}
          ariaDescribedBy={ariaDescribedBy}
          dirty={showDirty && isDirty}
          step={step}
          onCommit={commit}
        />
      </BaseFieldWrapper>
    )

  return (
    <BaseFieldWrapper {...wrapperProps}>
      <Popover open={open} onOpenChange={setOpen}>
        <PopoverTrigger
          render={
            <Button
              id={targetId}
              type="button"
              variant="outline"
              disabled={disabled}
              data-empty={selected === null}
              aria-invalid={hasError}
              aria-describedby={ariaDescribedBy}
              className={cn(
                'h-9.5 w-full justify-between rounded-xl border border-gray-300 text-left font-normal data-[empty=true]:text-muted-foreground',
                showDirty &&
                  isDirty &&
                  'border-amber-300 bg-amber-50/80 ring-1 ring-amber-300/40',
                buttonClassName,
              )}
            >
              <span className="flex items-center gap-2 truncate">
                <Clock className="size-4 shrink-0 text-muted-foreground" />
                {selected === null ? (
                  <span>{placeholder}</span>
                ) : (
                  <span className="tabular-nums">{displayTime(selected)}</span>
                )}
              </span>
              <div className="flex items-center gap-1">
                {clearable && selected !== null && !disabled && (
                  <span
                    role="button"
                    tabIndex={0}
                    onClick={clear}
                    onKeyDown={(event) => {
                      if (event.key === 'Enter' || event.key === ' ')
                        clear(event)
                    }}
                    className="rounded-full p-0.5 transition-colors hover:bg-muted/80"
                    aria-label="Clear time"
                  >
                    <X className="size-3.5 text-muted-foreground hover:text-foreground" />
                  </span>
                )}
                <ChevronDownIcon
                  data-icon="inline-end"
                  className={cn(
                    'size-4 text-muted-foreground transition-transform duration-200',
                    open && 'rotate-180',
                  )}
                />
              </div>
            </Button>
          }
        />
        <PopoverContent
          className={cn(
            'w-auto border-border/80 bg-popover p-0 shadow-xl',
            popoverContentClassName,
          )}
          align="start"
        >
          <div className="flex flex-col gap-2.5 bg-muted/10 p-3">
            <div className="flex gap-2 text-center">
              <div className="flex flex-col gap-2">
                <span className="text-xs font-medium uppercase tracking-wider text-muted-foreground">
                  Hr
                </span>
                <ScrollArea
                  showScrollBar={false}
                  className="flex max-h-48 max-w-10 flex-col"
                >
                  {HOURS_12.map((hour) => (
                    <Button
                      key={hour}
                      type="button"
                      size="icon"
                      variant={currentHour12 === hour ? 'default' : 'ghost'}
                      disabled={!hourAllowed(hour)}
                      className={choice(
                        currentHour12 === hour && selected !== null,
                        hourAllowed(hour),
                      )}
                      onClick={() => selectHour(hour)}
                    >
                      {pad(hour)}
                    </Button>
                  ))}
                </ScrollArea>
              </div>

              <div className="flex flex-col gap-2">
                <span className="text-xs font-medium uppercase tracking-wider text-muted-foreground">
                  Min
                </span>
                <ScrollArea
                  showScrollBar={false}
                  className="flex max-h-48 max-w-10 flex-col"
                >
                  {minuteOptions.map((minute) => {
                    const active =
                      selected !== null &&
                      Math.abs(currentMinutes - minute) < Math.max(1, step / 2)
                    return (
                      <Button
                        key={minute}
                        type="button"
                        size="icon"
                        variant={active ? 'default' : 'ghost'}
                        disabled={!minuteAllowed(minute)}
                        className={choice(active, minuteAllowed(minute))}
                        onClick={() => selectMinute(minute)}
                      >
                        {pad(minute)}
                      </Button>
                    )
                  })}
                </ScrollArea>
              </div>

              <div className="flex flex-col gap-2">
                <span className="text-xs font-medium uppercase tracking-wider text-muted-foreground">
                  Ampm
                </span>
                <div className="flex h-48 w-13 flex-col gap-1 rounded-lg border border-border/50 bg-background/50 p-1">
                  {(['AM', 'PM'] as const).map((period) => (
                    <Button
                      key={period}
                      type="button"
                      size="icon"
                      variant={
                        currentPeriod === period && selected !== null
                          ? 'default'
                          : 'ghost'
                      }
                      disabled={!periodAllowed(period)}
                      className={cn(
                        choice(
                          currentPeriod === period && selected !== null,
                          periodAllowed(period),
                        ),
                        'text-xs',
                      )}
                      onClick={() => selectPeriod(period)}
                    >
                      {period}
                    </Button>
                  ))}
                </div>
              </div>
            </div>

            <div className="flex items-center justify-between gap-2 border-t border-border/60 pt-2">
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="h-6 px-3 text-xs"
                onClick={setNow}
              >
                Now
              </Button>
              <Button
                type="button"
                size="sm"
                className="h-7 px-3 text-xs"
                onClick={() => setOpen(false)}
              >
                Done
              </Button>
            </div>
          </div>
        </PopoverContent>
      </Popover>
    </BaseFieldWrapper>
  )
}
