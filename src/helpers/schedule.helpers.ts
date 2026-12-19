export const WEEKDAYS = [
  'Mon',
  'Tue',
  'Wed',
  'Thu',
  'Fri',
  'Sat',
  'Sun',
] as const
export type Weekday = (typeof WEEKDAYS)[number]

export const WEEKDAY_LABELS: Record<Weekday, string> = {
  Mon: 'Monday',
  Tue: 'Tuesday',
  Wed: 'Wednesday',
  Thu: 'Thursday',
  Fri: 'Friday',
  Sat: 'Saturday',
  Sun: 'Sunday',
}

/** Index into WEEKDAYS for a weekday name or a YYYY-MM-DD date; -1 when unknown. */
export function weekdayIndex(value: string | null | undefined): number {
  if (!value) return -1
  const day = value.trim().toLowerCase()
  const index = WEEKDAYS.findIndex((weekday) =>
    day.startsWith(weekday.toLowerCase()),
  )
  if (index >= 0) return index
  if (!/^\d{4}-\d{2}-\d{2}$/.test(day)) return -1
  const parsed = new Date(`${day}T12:00:00`)
  if (Number.isNaN(parsed.getTime())) return -1
  return (parsed.getDay() + 6) % 7
}

/** Minutes since midnight for "HH:mm", "HH:mm:ss" or "h:mm AM"; null when unparseable. */
export function timeToMinutes(value: string | null | undefined): number | null {
  if (!value) return null
  const match = value
    .trim()
    .match(/^([0-2]?\d):([0-5]\d)(?::[0-5]\d)?\s*(AM|PM)?$/i)
  if (!match) return null
  let hour = Number(match[1])
  if (match[3]) {
    if (hour < 1 || hour > 12) return null
    hour = (hour % 12) + (match[3].toUpperCase() === 'PM' ? 12 : 0)
  } else if (hour > 23) {
    return null
  }
  return hour * 60 + Number(match[2])
}

/** "7:30 AM" from minutes since midnight or a time string. */
export function formatClockTime(value: number | string): string {
  const minutes = typeof value === 'number' ? value : timeToMinutes(value)
  if (minutes === null) return String(value)
  const hour = Math.floor(minutes / 60) % 24
  const minute = minutes % 60
  return `${hour % 12 || 12}:${String(minute).padStart(2, '0')} ${hour >= 12 ? 'PM' : 'AM'}`
}

/** "7 AM" for an hour of the day. */
export function formatHourLabel(hour: number): string {
  const normalized = hour % 24
  return `${normalized % 12 || 12} ${normalized >= 12 ? 'PM' : 'AM'}`
}

export function formatTimeRange(start: number | string, end: number | string) {
  return `${formatClockTime(start)} - ${formatClockTime(end)}`
}

/**
 * Minutes since midnight for a vertical offset inside a day column, snapped
 * down to `step` and kept inside the range.
 */
export function offsetToMinutes(
  offsetY: number,
  range: Pick<TimeRange, 'rangeStart' | 'rangeEnd'>,
  hourHeight: number,
  step = 30,
): number {
  const raw = range.rangeStart + (offsetY / hourHeight) * 60
  const snapped = Math.floor(raw / step) * step
  return Math.min(Math.max(snapped, range.rangeStart), range.rangeEnd - step)
}

export interface TimedSlot {
  /** Unique per slot. */
  key: string
  /** Slots in the same group never count as overlapping each other. */
  group: string
  /** Index into WEEKDAYS. */
  day: number
  /** Minutes since midnight. */
  start: number
  end: number
}

export interface SlotLayout {
  top: number
  height: number
  /** Percent of the day column. */
  left: number
  width: number
  overlaps: boolean
}

export interface TimeRange {
  /** Minutes since midnight, whole hours. */
  rangeStart: number
  rangeEnd: number
  startHour: number
  hourCount: number
}

/** Whole-hour range that covers every slot and at least the default window. */
export function slotTimeRange(
  slots: readonly TimedSlot[],
  defaultStart = 7 * 60,
  defaultEnd = 19 * 60,
): TimeRange {
  const earliest = Math.min(defaultStart, ...slots.map((slot) => slot.start))
  const latest = Math.max(defaultEnd, ...slots.map((slot) => slot.end))
  const startHour = Math.floor(earliest / 60)
  const endHour = Math.ceil(latest / 60)
  return {
    rangeStart: startHour * 60,
    rangeEnd: endHour * 60,
    startHour,
    hourCount: Math.max(1, endHour - startHour),
  }
}

function overlaps(first: TimedSlot, second: TimedSlot) {
  return (
    first.group !== second.group &&
    first.day === second.day &&
    first.start < second.end &&
    second.start < first.end
  )
}

/**
 * Positions slots inside a day column. Slots that share time are placed in
 * side-by-side lanes; slots of different groups that share time are flagged.
 */
export function layoutSlots<T extends TimedSlot>(
  slots: readonly T[],
  {
    rangeStart,
    hourHeight,
    minHeight = 24,
  }: { rangeStart: number; hourHeight: number; minHeight?: number },
): Array<T & SlotLayout> {
  const conflicting = new Set<string>()
  slots.forEach((first, index) => {
    slots.slice(index + 1).forEach((second) => {
      if (overlaps(first, second)) {
        conflicting.add(first.key)
        conflicting.add(second.key)
      }
    })
  })

  const result: Array<T & SlotLayout> = []
  for (let day = 0; day < WEEKDAYS.length; day += 1) {
    const items = slots
      .filter((slot) => slot.day === day)
      .sort(
        (first, second) => first.start - second.start || first.end - second.end,
      )
    let cluster: T[] = []
    let clusterEnd = -1
    const flush = () => {
      if (!cluster.length) return
      const laneEnds: number[] = []
      const placed = cluster.map((slot) => {
        let lane = laneEnds.findIndex((end) => end <= slot.start)
        if (lane < 0) lane = laneEnds.length
        laneEnds[lane] = slot.end
        return { slot, lane }
      })
      const laneCount = laneEnds.length
      placed.forEach(({ slot, lane }) => {
        result.push({
          ...slot,
          top: ((slot.start - rangeStart) / 60) * hourHeight,
          height: Math.max(
            minHeight,
            ((slot.end - slot.start) / 60) * hourHeight,
          ),
          left: lane * (100 / laneCount),
          width: 100 / laneCount,
          overlaps: conflicting.has(slot.key),
        })
      })
      cluster = []
      clusterEnd = -1
    }
    items.forEach((slot) => {
      if (cluster.length && slot.start >= clusterEnd) flush()
      cluster.push(slot)
      clusterEnd = Math.max(clusterEnd, slot.end)
    })
    flush()
  }
  return result
}
