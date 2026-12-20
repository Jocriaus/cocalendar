import type { EntryInput } from '#/server/schedule/scheduleService'

export type {
  EntryInput,
  ScheduleEntry,
} from '#/server/schedule/scheduleService'

/** What the form sends: a weekly entry may name several days. */
export type EntryBody = Omit<EntryInput, 'weekday'> & { weekdays: number[] }
