import { and, asc, eq } from 'drizzle-orm'
import { z } from 'zod'
import { occursOn } from '#/lib/schedule'
import type { EntryTiming } from '#/lib/schedule'
import { addDays, isDateText, weekdayOf } from '#/lib/timezone'
import { db } from '#/server/db/client'
import { scheduleEntries } from '#/server/db/schema'
import { HttpError } from '#/server/http'

const dateText = z
  .string()
  .refine(isDateText, 'Use a real date written as YYYY-MM-DD')

const minute = z.number().int().min(0).max(1440)

export const ScheduleEntrySchema = z
  .object({
    title: z
      .string({ required_error: 'Enter a title' })
      .trim()
      .min(1, 'Enter a title')
      .max(60, 'Use at most 60 characters'),
    kind: z.enum(['weekly', 'once'], {
      errorMap: () => ({ message: 'Choose weekly or once' }),
    }),
    weekday: z.number().int().min(0).max(6).nullable().default(null),
    date: dateText.nullable().default(null),
    startMinute: minute,
    endMinute: minute,
    firstDate: dateText.nullable().default(null),
    lastDate: dateText.nullable().default(null),
  })
  .superRefine((entry, ctx) => {
    const fail = (path: string, message: string) =>
      ctx.addIssue({ code: 'custom', path: [path], message })
    if (entry.endMinute <= entry.startMinute)
      fail('endMinute', 'End after the start, on the same day')
    if (entry.kind === 'weekly' && entry.weekday === null)
      fail('weekday', 'Choose a day of the week')
    if (entry.kind === 'once' && entry.date === null)
      fail('date', 'Choose a date')
    if (entry.firstDate && entry.lastDate && entry.lastDate < entry.firstDate)
      fail('lastDate', 'The last date comes before the first')
  })
  // Fields of the other kind are dropped, so a row never holds both.
  .transform((entry): EntryInput =>
    entry.kind === 'weekly'
      ? { ...entry, date: null }
      : { ...entry, weekday: null, firstDate: null, lastDate: null },
  )

export type EntryInput = EntryTiming & { title: string }
export type ScheduleEntry = EntryInput & { id: number }

const columns = {
  id: scheduleEntries.id,
  title: scheduleEntries.title,
  kind: scheduleEntries.kind,
  weekday: scheduleEntries.weekday,
  date: scheduleEntries.date,
  startMinute: scheduleEntries.startMinute,
  endMinute: scheduleEntries.endMinute,
  firstDate: scheduleEntries.firstDate,
  lastDate: scheduleEntries.lastDate,
}

const maxDate = (a: string | null, b: string | null) =>
  a && b ? (a > b ? a : b) : (a ?? b)
const minDate = (a: string | null, b: string | null) =>
  a && b ? (a < b ? a : b) : (a ?? b)

/** Whether two entries ever fall on the same day. */
function shareADay(a: EntryTiming, b: EntryTiming) {
  if (a.kind === 'once') return occursOn(b, a.date!)
  if (b.kind === 'once') return occursOn(a, b.date!)
  if (a.weekday !== b.weekday) return false
  const from = maxDate(a.firstDate, b.firstDate)
  const to = minDate(a.lastDate, b.lastDate)
  if (!from || !to) return true
  const first = addDays(from, (a.weekday! - weekdayOf(from) + 7) % 7)
  return first <= to
}

export const entriesOverlap = (a: EntryTiming, b: EntryTiming) =>
  a.startMinute < b.endMinute && b.startMinute < a.endMinute && shareADay(a, b)

export function listEntries(userId: number): Promise<ScheduleEntry[]> {
  return db
    .select(columns)
    .from(scheduleEntries)
    .where(eq(scheduleEntries.userId, userId))
    .orderBy(asc(scheduleEntries.startMinute), asc(scheduleEntries.id))
}

async function refuseOverlap(
  userId: number,
  entry: EntryInput,
  exceptId?: number,
) {
  const clash = (await listEntries(userId)).find(
    (other) => other.id !== exceptId && entriesOverlap(entry, other),
  )
  if (clash)
    throw new HttpError(
      409,
      'schedule_overlap',
      `This overlaps "${clash.title}". Change the time or edit that entry.`,
      { entryId: clash.id },
    )
}

const entryNotFound = () =>
  new HttpError(404, 'not_found', 'This schedule entry does not exist.')

export async function addEntry(userId: number, entry: EntryInput) {
  await refuseOverlap(userId, entry)
  const [row] = await db
    .insert(scheduleEntries)
    .values({ ...entry, userId })
    .returning(columns)
  return row
}

export async function editEntry(
  userId: number,
  entryId: number,
  entry: EntryInput,
) {
  await refuseOverlap(userId, entry, entryId)
  const [row] = await db
    .update(scheduleEntries)
    .set({ ...entry, updatedAt: new Date().toISOString() })
    .where(
      and(eq(scheduleEntries.id, entryId), eq(scheduleEntries.userId, userId)),
    )
    .returning(columns)
  if (!row) throw entryNotFound()
  return row
}

export async function deleteEntry(userId: number, entryId: number) {
  const [row] = await db
    .delete(scheduleEntries)
    .where(
      and(eq(scheduleEntries.id, entryId), eq(scheduleEntries.userId, userId)),
    )
    .returning({ id: scheduleEntries.id })
  if (!row) throw entryNotFound()
}
