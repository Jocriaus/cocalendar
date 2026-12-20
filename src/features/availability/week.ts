import { format } from 'date-fns'
import { addDays, utcToZoned } from '#/lib/timezone'

/** A calendar day as a local Date, for formatting only. */
export const localDate = (date: string) => {
  const [year, month, day] = date.split('-').map(Number)
  return new Date(year, month - 1, day)
}

export const formatDay = (date: string, pattern = 'EEE, MMM d') =>
  format(localDate(date), pattern)

/** "Dec 21 - 27, 2026", or "Dec 28 - Jan 3, 2027" across months. */
export function weekLabel(monday: string) {
  const sunday = addDays(monday, 6)
  const sameMonth = monday.slice(0, 7) === sunday.slice(0, 7)
  return `${formatDay(monday, 'MMM d')} - ${formatDay(sunday, sameMonth ? 'd, yyyy' : 'MMM d, yyyy')}`
}

const DAY_MS = 24 * 60 * 60 * 1000

/** Days from `monday` to `date`. */
export const dayIndex = (monday: string, date: string) =>
  Math.round((Date.parse(date) - Date.parse(monday)) / DAY_MS)

/**
 * Where a UTC span sits on the week grid as `timeZone` sees it: the column
 * and the minutes. A span past midnight is cut at the end of its first day.
 * Null when it starts outside the week.
 */
export function gridSpan(
  start: string,
  end: string,
  monday: string,
  timeZone: string,
) {
  const from = utcToZoned(start, timeZone)
  const to = utcToZoned(end, timeZone)
  const day = dayIndex(monday, from.date)
  if (day < 0 || day > 6) return null
  return {
    day,
    start: from.minute,
    end: to.date === from.date ? to.minute : 1440,
  }
}

const clock = (minutes: number) => {
  const hour = Math.floor(minutes / 60) % 24
  const minute = minutes % 60
  return {
    text: `${hour % 12 || 12}${minute ? `:${String(minute).padStart(2, '0')}` : ''}`,
    period: hour >= 12 ? 'PM' : 'AM',
  }
}

/** "9 - 10:30 AM", short enough for a card in a narrow column. */
export function shortTimeRange(start: number, end: number) {
  const from = clock(start)
  const to = clock(end)
  return from.period === to.period
    ? `${from.text} - ${to.text} ${to.period}`
    : `${from.text} ${from.period} - ${to.text} ${to.period}`
}

/** "HH:mm" for minutes since midnight; 1440 is written "00:00". */
export const minutesToTime = (minutes: number) =>
  `${String(Math.floor(minutes / 60) % 24).padStart(2, '0')}:${String(minutes % 60).padStart(2, '0')}`

/** Minutes for "HH:mm"; an end of "00:00" means midnight, 1440. */
export function timeToMinutes(value: string, asEnd = false) {
  const match = /^(\d{2}):(\d{2})$/.exec(value)
  if (!match) return null
  const minutes = Number(match[1]) * 60 + Number(match[2])
  return asEnd && minutes === 0 ? 1440 : minutes
}
