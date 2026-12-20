import { and, asc, eq } from 'drizzle-orm'
import { z } from 'zod'
import { WEEKDAY_LABELS, WEEKDAYS } from '#/helpers/schedule.helpers'
import { occursOn } from '#/lib/schedule'
import type { EntryTiming } from '#/lib/schedule'
import { addDays, isDateText, weekdayOf } from '#/lib/timezone'
import { db } from '#/server/db/client'
import { scheduleEntries } from '#/server/db/schema'
import type { Transaction } from '#/server/db/writeTransaction'
import { writeTransaction } from '#/server/db/writeTransaction'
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
    // A weekly entry may fall on several days; each day is its own row.
    weekdays: z
      .array(z.number().int().min(0).max(6))
      .max(7)
      .refine(
        (days) => new Set(days).size === days.length,
        'Choose each day once',
      )
      .default([]),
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
    if (entry.kind === 'weekly' && entry.weekdays.length === 0)
      fail('weekdays', 'Choose at least one day')
    if (entry.kind === 'once' && entry.date === null)
      fail('date', 'Choose a date')
    if (entry.firstDate && entry.lastDate && entry.lastDate < entry.firstDate)
      fail('lastDate', 'The last date comes before the first')
  })
  // One entry per day. Fields of the other kind are dropped, so a row never
  // holds both.
  .transform(({ weekdays, ...entry }): EntryInput[] =>
    entry.kind === 'weekly'
      ? weekdays.map((weekday) => ({ ...entry, weekday, date: null }))
      : [{ ...entry, weekday: null, firstDate: null, lastDate: null }],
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

export function listEntries(
  userId: number,
  reader: typeof db | Transaction = db,
): Promise<ScheduleEntry[]> {
  return reader
    .select(columns)
    .from(scheduleEntries)
    .where(eq(scheduleEntries.userId, userId))
    .orderBy(asc(scheduleEntries.startMinute), asc(scheduleEntries.id))
}

/** Refuses the lot when any one of the entries clashes with a saved one. */
async function refuseOverlap(
  tx: Transaction,
  userId: number,
  entries: EntryInput[],
  exceptId?: number,
) {
  const saved = await listEntries(userId, tx)
  for (const entry of entries) {
    const clash = saved.find(
      (other) => other.id !== exceptId && entriesOverlap(entry, other),
    )
    if (!clash) continue
    // With several days chosen, the person needs to know which one clashed.
    const day =
      entries.length > 1 && entry.weekday !== null
        ? ` on ${WEEKDAY_LABELS[WEEKDAYS[entry.weekday]]}`
        : ''
    throw new HttpError(
      409,
      'schedule_overlap',
      `This overlaps "${clash.title}"${day}. Change the time or edit that entry.`,
      { entryId: clash.id },
    )
  }
}

const entryNotFound = () =>
  new HttpError(404, 'not_found', 'This schedule entry does not exist.')

const insertEntries = (
  tx: Transaction,
  userId: number,
  entries: EntryInput[],
) =>
  entries.length === 0
    ? Promise.resolve([])
    : tx
        .insert(scheduleEntries)
        .values(entries.map((entry) => ({ ...entry, userId })))
        .returning(columns)

/** Adds one entry per chosen day, all of them or none. */
export function addEntries(userId: number, entries: EntryInput[]) {
  return writeTransaction(async (tx) => {
    await refuseOverlap(tx, userId, entries)
    return insertEntries(tx, userId, entries)
  })
}

export async function addEntry(userId: number, entry: EntryInput) {
  const [row] = await addEntries(userId, [entry])
  return row
}

/**
 * Saves an entry. The entry keeps its own day if it is still chosen, and
 * every other chosen day gets a copy of its own.
 */
export function editEntries(
  userId: number,
  entryId: number,
  entries: EntryInput[],
) {
  return writeTransaction(async (tx) => {
    const [current] = await tx
      .select({ weekday: scheduleEntries.weekday })
      .from(scheduleEntries)
      .where(
        and(
          eq(scheduleEntries.id, entryId),
          eq(scheduleEntries.userId, userId),
        ),
      )
    if (!current || entries.length === 0) throw entryNotFound()
    await refuseOverlap(tx, userId, entries, entryId)

    const kept = Math.max(
      0,
      entries.findIndex((entry) => entry.weekday === current.weekday),
    )
    const [row] = await tx
      .update(scheduleEntries)
      .set({ ...entries[kept], updatedAt: new Date().toISOString() })
      .where(eq(scheduleEntries.id, entryId))
      .returning(columns)
    const copies = await insertEntries(
      tx,
      userId,
      entries.filter((_, index) => index !== kept),
    )
    return [row, ...copies]
  })
}

export async function editEntry(
  userId: number,
  entryId: number,
  entry: EntryInput,
) {
  const [row] = await editEntries(userId, entryId, [entry])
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
