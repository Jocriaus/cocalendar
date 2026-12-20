import { weekdayOf } from './timezone'

export const ENTRY_KINDS = ['weekly', 'once'] as const
export type EntryKind = (typeof ENTRY_KINDS)[number]

/** When a schedule entry happens, in its owner's time zone. No title. */
export interface EntryTiming {
  kind: EntryKind
  /** 0 Monday to 6 Sunday; weekly entries only. */
  weekday: number | null
  /** The one day of a one-off entry. */
  date: string | null
  /** Minutes since local midnight; the end may be 1440. */
  startMinute: number
  endMinute: number
  /** Optional bounds of a weekly entry, both days included. */
  firstDate: string | null
  lastDate: string | null
}

export function occursOn(entry: EntryTiming, date: string) {
  if (entry.kind === 'once') return entry.date === date
  return (
    entry.weekday === weekdayOf(date) &&
    (!entry.firstDate || date >= entry.firstDate) &&
    (!entry.lastDate || date <= entry.lastDate)
  )
}
