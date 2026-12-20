import type { PointerEvent, ReactNode } from 'react'
import { useEffect, useRef, useState } from 'react'
import { format } from 'date-fns'
import { cn } from 'cn'
import {
  WEEKDAYS,
  WEEKDAY_LABELS,
  formatHourLabel,
  formatTimeRange,
  offsetToMinutes,
} from '#/helpers/schedule.helpers'
import type {
  SlotLayout,
  TimeRange,
  TimedSlot,
} from '#/helpers/schedule.helpers'

export interface WeeklyCalendarProps<T extends TimedSlot & SlotLayout> {
  blocks: readonly T[]
  range: TimeRange
  /** Pixels per hour. */
  hourHeight: number
  /** Indices into WEEKDAYS to show as columns. */
  days: readonly number[]
  renderBlock: (block: T) => ReactNode
  /** Accessible name for the whole grid. */
  label: string
  className?: string
  emptyContent?: ReactNode
  /**
   * A range swept on empty grid space: the day index and start and end in
   * minutes. A plain click selects `defaultMinutes`; dragging sets the length.
   * Also turns on the hover outline.
   */
  onSlotSelect?: (day: number, start: number, end: number) => void
  /** Length of a click without a drag, and of the hover outline. @default 60 */
  defaultMinutes?: number
  /** 'YYYY-MM-DD' per column, indexed like WEEKDAYS, shown in the header. */
  dates?: readonly string[]
  /** The column to mark as today. */
  today?: string
  /**
   * Drawn behind the blocks in each hour of each column, such as how many
   * people are free. It never takes the pointer, so dragging still works.
   */
  renderHour?: (day: number, start: number, end: number) => ReactNode
}

const dateOf = (date: string) => {
  const [year, month, day] = date.split('-').map(Number)
  return new Date(year, month - 1, day)
}

/** The grid step the pointer snaps to, in minutes. */
export const SLOT_STEP = 30

interface Range {
  start: number
  end: number
}

/**
 * The range a drag covers, from the anchored cell to the cell under the
 * pointer, snapped to the step and stopped at the nearest block. A drag that
 * never leaves its cell is a click and takes `defaultMinutes`. Null when the
 * anchor itself sits on a block.
 */
export function dragRange(
  anchor: number,
  current: number,
  {
    day,
    blocks,
    range,
    step = SLOT_STEP,
    defaultMinutes = 60,
  }: {
    day: number
    blocks: readonly TimedSlot[]
    range: Pick<TimeRange, 'rangeStart' | 'rangeEnd'>
    step?: number
    defaultMinutes?: number
  },
): Range | null {
  const onDay = blocks.filter((block) => block.day === day)
  if (onDay.some((block) => anchor >= block.start && anchor < block.end))
    return null

  let start: number
  let end: number
  if (current === anchor) {
    start = anchor
    end = anchor + defaultMinutes
  } else if (current > anchor) {
    start = anchor
    end = current + step
  } else {
    start = current
    end = anchor + step
  }
  start = Math.max(start, range.rangeStart)
  end = Math.min(end, range.rangeEnd)

  // Never cover a plotted block: shrink towards the anchor.
  for (const block of onDay) {
    if (block.start >= anchor + step && block.start < end) end = block.start
    if (block.end <= anchor && block.end > start) start = block.end
  }
  if (end - start < step) end = start + step
  return { start, end }
}

/** A positioned weekly grid. Cards are supplied by the caller. */
export function WeeklyCalendar<T extends TimedSlot & SlotLayout>({
  blocks,
  range,
  hourHeight,
  days,
  renderBlock,
  label,
  className,
  emptyContent,
  onSlotSelect,
  defaultMinutes = 60,
  dates,
  today,
  renderHour,
}: WeeklyCalendarProps<T>) {
  const [hover, setHover] = useState<{ day: number; minutes: number } | null>(
    null,
  )
  const [drag, setDrag] = useState<{
    day: number
    anchor: number
    current: number
  } | null>(null)
  const interactive = Boolean(onSlotSelect)
  // Only bare grid space counts; pointer events on cards keep their own handlers.
  const onGridSpace = (event: PointerEvent<HTMLDivElement>) =>
    event.target === event.currentTarget
  /**
   * The snapped minute under the pointer, measured from the column's place
   * on screen. offsetY and pointer capture behave differently across browsers
   * and inside scroll containers, which broke the drag.
   */
  const minutesAt = (column: HTMLElement, clientY: number) =>
    offsetToMinutes(
      clientY - column.getBoundingClientRect().top,
      range,
      hourHeight,
      SLOT_STEP,
    )
  const options = { blocks, range, defaultMinutes }

  // The drag is followed on the window, so leaving the column or releasing
  // outside it still ends it. Refs keep the listeners stable during the drag.
  const dragColumn = useRef<HTMLElement | null>(null)
  const latest = useRef({ drag, options, onSlotSelect, minutesAt })
  latest.current = { drag, options, onSlotSelect, minutesAt }
  const dragging = drag !== null

  useEffect(() => {
    if (!dragging) return
    const move = (event: globalThis.PointerEvent) => {
      const { drag: current, minutesAt: at } = latest.current
      const column = dragColumn.current
      if (!current || !column) return
      const minutes = at(column, event.clientY)
      if (minutes !== current.current) setDrag({ ...current, current: minutes })
    }
    const finish = () => {
      const {
        drag: current,
        options: opts,
        onSlotSelect: select,
      } = latest.current
      setDrag(null)
      dragColumn.current = null
      if (!current) return
      const picked = dragRange(current.anchor, current.current, {
        day: current.day,
        ...opts,
      })
      if (picked) select?.(current.day, picked.start, picked.end)
    }
    const cancel = () => {
      setDrag(null)
      dragColumn.current = null
    }
    const escape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') cancel()
    }
    window.addEventListener('pointermove', move)
    window.addEventListener('pointerup', finish)
    window.addEventListener('pointercancel', cancel)
    window.addEventListener('keydown', escape)
    return () => {
      window.removeEventListener('pointermove', move)
      window.removeEventListener('pointerup', finish)
      window.removeEventListener('pointercancel', cancel)
      window.removeEventListener('keydown', escape)
    }
  }, [dragging])

  const outlineFor = (day: number): Range | null => {
    if (drag) {
      if (drag.day !== day) return null
      return dragRange(drag.anchor, drag.current, { day, ...options })
    }
    if (hover?.day !== day) return null
    return dragRange(hover.minutes, hover.minutes, { day, ...options })
  }

  const height = range.hourCount * hourHeight
  const columns = `3.25rem repeat(${days.length}, minmax(7rem, 1fr))`
  const hours = Array.from(
    { length: range.hourCount + 1 },
    (_, index) => range.startHour + index,
  )

  return (
    <div
      role="group"
      aria-label={label}
      className={cn('relative min-w-0', className)}
    >
      <div className="min-w-max">
        <div
          className="sticky top-0 z-20 grid border-b border-border bg-card"
          style={{ gridTemplateColumns: columns }}
        >
          {/* The time column stays put while the days scroll sideways. */}
          <div aria-hidden="true" className="sticky left-0 z-30 bg-card" />
          {days.map((day) => {
            const date = dates?.[day]
            const isToday = Boolean(date && date === today)
            return (
              <div
                key={day}
                className="border-l border-border/60 py-2 text-center"
              >
                <span className="text-sm font-semibold">{WEEKDAYS[day]}</span>
                {date ? (
                  <>
                    <span
                      aria-hidden="true"
                      className={cn(
                        'ml-1.5 inline-flex min-w-6 justify-center rounded-full px-1 text-sm tabular-nums text-muted-foreground',
                        isToday &&
                          'bg-primary font-semibold text-primary-foreground',
                      )}
                    >
                      {format(dateOf(date), 'd')}
                    </span>
                    <span className="sr-only">
                      {format(dateOf(date), 'EEEE, MMMM d')}
                      {isToday ? ', today' : ''}
                    </span>
                  </>
                ) : (
                  <span className="sr-only">
                    {WEEKDAY_LABELS[WEEKDAYS[day]]}
                  </span>
                )}
              </div>
            )
          })}
        </div>

        <div
          className="relative grid py-3"
          style={{ gridTemplateColumns: columns }}
        >
          <div
            className="sticky left-0 z-20 bg-card"
            style={{ height }}
            aria-hidden="true"
          >
            {hours.map((hour) => (
              <span
                key={hour}
                className="absolute right-2 -translate-y-1/2 text-[11px] leading-none text-muted-foreground"
                style={{ top: (hour - range.startHour) * hourHeight }}
              >
                {formatHourLabel(hour)}
              </span>
            ))}
          </div>

          {days.map((day) => {
            const outline = outlineFor(day)
            return (
              <div
                key={day}
                data-day={WEEKDAYS[day]}
                className={cn(
                  'relative border-l border-border/60',
                  interactive && 'cursor-cell touch-none select-none',
                )}
                style={{ height }}
                onPointerMove={
                  interactive && !dragging
                    ? (event) => {
                        if (!onGridSpace(event)) return setHover(null)
                        setHover({
                          day,
                          minutes: minutesAt(
                            event.currentTarget,
                            event.clientY,
                          ),
                        })
                      }
                    : undefined
                }
                onPointerLeave={interactive ? () => setHover(null) : undefined}
                onPointerDown={
                  interactive
                    ? (event) => {
                        if (!onGridSpace(event) || event.button !== 0) return
                        const anchor = minutesAt(
                          event.currentTarget,
                          event.clientY,
                        )
                        if (!dragRange(anchor, anchor, { day, ...options }))
                          return
                        // No text selection or native drag while sweeping.
                        event.preventDefault()
                        dragColumn.current = event.currentTarget
                        setHover(null)
                        setDrag({ day, anchor, current: anchor })
                      }
                    : undefined
                }
              >
                {renderHour &&
                  hours.slice(0, -1).map((hour, index) => (
                    <div
                      key={hour}
                      className="pointer-events-none absolute inset-x-0"
                      style={{ top: index * hourHeight, height: hourHeight }}
                    >
                      {renderHour(day, hour * 60, hour * 60 + 60)}
                    </div>
                  ))}
                {outline && (
                  <div
                    aria-hidden="true"
                    className={cn(
                      'pointer-events-none absolute inset-x-1 z-10 flex items-start rounded-lg border-2 border-dashed border-primary/60 bg-primary/5 px-2 py-1 text-[11px] font-semibold text-primary',
                      drag && 'border-solid bg-primary/10',
                    )}
                    style={{
                      top:
                        ((outline.start - range.rangeStart) / 60) * hourHeight,
                      height: ((outline.end - outline.start) / 60) * hourHeight,
                    }}
                  >
                    + {formatTimeRange(outline.start, outline.end)}
                    {/* The edge that stretches while dragging. */}
                    {drag && (
                      <span className="absolute bottom-1 left-1/2 h-1 w-6 -translate-x-1/2 rounded-full bg-primary/60" />
                    )}
                  </div>
                )}
                {hours.map((hour, index) => (
                  <span
                    key={hour}
                    aria-hidden="true"
                    className={cn(
                      'pointer-events-none absolute inset-x-0 border-t border-border/50',
                      index === hours.length - 1 && 'hidden',
                    )}
                    style={{ top: index * hourHeight }}
                  >
                    <span
                      className="pointer-events-none absolute inset-x-0 border-t border-dashed border-border/30"
                      style={{ top: hourHeight / 2 }}
                    />
                  </span>
                ))}
                {blocks
                  .filter((block) => block.day === day)
                  .map((block) => renderBlock(block))}
              </div>
            )
          })}

          {blocks.length === 0 && emptyContent && (
            <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
              {emptyContent}
            </div>
          )}
        </div>
      </div>
    </div>
  )
}
