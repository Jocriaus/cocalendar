import { and, asc, eq, gt, inArray, isNull, lt } from 'drizzle-orm'
import { occursOn } from '#/lib/schedule'
import {
  addDays,
  isDateText,
  utcToZoned,
  weekBounds,
  weekdayOf,
  zonedToUtc,
} from '#/lib/timezone'
import { outsideBusy } from '#/server/calendar/busyCache'
import { db } from '#/server/db/client'
import {
  eventAttendees,
  events,
  groupMembers,
  scheduleEntries,
  users,
} from '#/server/db/schema'
import { HttpError } from '#/server/http'

/** A busy stretch, UTC ISO. Never carries a title, place or guest. */
export type BusyBlock = { start: string; end: string }

export type AvailabilityStatus = 'ok' | 'no_schedule'

export type MemberAvailability = {
  userId: number
  name: string
  /** `no_schedule`: nothing entered yet, so never counted as free. */
  status: AvailabilityStatus
  blocks: BusyBlock[]
}

export type GroupAvailability = {
  week: string
  from: string
  to: string
  members: MemberAvailability[]
}

/** The database, or a transaction open on it. */
export type Executor = Pick<typeof db, 'select'>

type Person = { userId: number; name: string; timeZone: string }

/** The zone a person's weeks are drawn in. */
export async function timeZoneOf(userId: number) {
  const [row] = await db
    .select({ timeZone: users.timeZone })
    .from(users)
    .where(eq(users.id, userId))
    .limit(1)
  return row?.timeZone ?? 'UTC'
}

/** The `week` query value: the Monday a week starts on. */
export function parseWeek(value: string | null) {
  if (!value || !isDateText(value) || weekdayOf(value) !== 0)
    throw new HttpError(
      422,
      'validation_failed',
      'Give the week as the date of its Monday, YYYY-MM-DD.',
    )
  return value
}

function merge(spans: Array<[number, number]>): BusyBlock[] {
  const sorted = spans.sort((a, b) => a[0] - b[0])
  const merged: Array<[number, number]> = []
  for (const [start, end] of sorted) {
    const last = merged.at(-1)
    if (last && start <= last[1]) last[1] = Math.max(last[1], end)
    else merged.push([start, end])
  }
  return merged.map(([start, end]) => ({
    start: new Date(start).toISOString(),
    end: new Date(end).toISOString(),
  }))
}

/**
 * Each person's busy time between `from` and `to`: their schedule entries,
 * expanded in their own time zone, the events they are going to in any
 * group, and `outside` blocks from their connected calendars. Overlaps are
 * merged and the blocks are cut to the window. A connected calendar that
 * answered counts as a schedule.
 */
export async function busyBetween(
  executor: Executor,
  people: readonly Person[],
  from: Date,
  to: Date,
  outside: ReadonlyMap<number, BusyBlock[]> = new Map(),
) {
  const ids = people.map((person) => person.userId)
  const result = new Map<
    number,
    { hasSchedule: boolean; blocks: BusyBlock[] }
  >()
  if (!ids.length) return result

  const [entries, booked] = await Promise.all([
    // The title is not read: nothing here can leak it.
    executor
      .select({
        userId: scheduleEntries.userId,
        kind: scheduleEntries.kind,
        weekday: scheduleEntries.weekday,
        date: scheduleEntries.date,
        startMinute: scheduleEntries.startMinute,
        endMinute: scheduleEntries.endMinute,
        firstDate: scheduleEntries.firstDate,
        lastDate: scheduleEntries.lastDate,
      })
      .from(scheduleEntries)
      .where(inArray(scheduleEntries.userId, ids)),
    executor
      .select({
        userId: eventAttendees.userId,
        start: events.startsAt,
        end: events.endsAt,
      })
      .from(eventAttendees)
      .innerJoin(events, eq(events.id, eventAttendees.eventId))
      .where(
        and(
          inArray(eventAttendees.userId, ids),
          isNull(events.cancelledAt),
          lt(events.startsAt, to.toISOString()),
          gt(events.endsAt, from.toISOString()),
        ),
      ),
  ])

  const low = from.getTime()
  const high = to.getTime()
  for (const person of people) {
    const spans: Array<[number, number]> = []
    const add = (start: number, end: number) => {
      const cut: [number, number] = [Math.max(start, low), Math.min(end, high)]
      if (cut[0] < cut[1]) spans.push(cut)
    }
    const own = entries.filter((entry) => entry.userId === person.userId)
    if (own.length) {
      const last = utcToZoned(to, person.timeZone).date
      for (
        let day = utcToZoned(from, person.timeZone).date;
        day <= last;
        day = addDays(day, 1)
      )
        for (const entry of own)
          if (occursOn(entry, day))
            add(
              zonedToUtc(day, entry.startMinute, person.timeZone).getTime(),
              zonedToUtc(day, entry.endMinute, person.timeZone).getTime(),
            )
    }
    for (const event of booked)
      if (event.userId === person.userId)
        add(Date.parse(event.start), Date.parse(event.end))
    const connected = outside.get(person.userId)
    for (const block of connected ?? [])
      add(Date.parse(block.start), Date.parse(block.end))
    result.set(person.userId, {
      hasSchedule: own.length > 0 || connected !== undefined,
      blocks: merge(spans),
    })
  }
  return result
}

function membersOf(executor: Executor, groupId: number) {
  return executor
    .select({
      userId: users.id,
      name: users.name,
      timeZone: users.timeZone,
    })
    .from(groupMembers)
    .innerJoin(users, eq(users.id, groupMembers.userId))
    .where(eq(groupMembers.groupId, groupId))
    .orderBy(asc(users.name), asc(users.id))
}

/** Every member's busy blocks for the week `week` as `timeZone` sees it. */
export async function groupAvailability(
  groupId: number,
  week: string,
  timeZone: string,
): Promise<GroupAvailability> {
  const { from, to } = weekBounds(week, timeZone)
  const members = await membersOf(db, groupId)
  const outside = await outsideBusy(
    members.map((member) => member.userId),
    from,
    to,
  )
  const busy = await busyBetween(db, members, from, to, outside)
  return {
    week,
    from: from.toISOString(),
    to: to.toISOString(),
    members: members.map(({ userId, name }) => {
      const { hasSchedule, blocks } = busy.get(userId)!
      return {
        userId,
        name,
        status: hasSchedule ? 'ok' : 'no_schedule',
        blocks,
      }
    }),
  }
}

/**
 * For each member, whether they have a schedule and whether anything is
 * booked between `start` and `end`. `outside` holds blocks from connected
 * calendars, fetched before the caller's transaction.
 */
export async function availabilityBetween(
  executor: Executor,
  groupId: number,
  start: Date,
  end: Date,
  outside: ReadonlyMap<number, BusyBlock[]> = new Map(),
) {
  const members = await membersOf(executor, groupId)
  const busy = await busyBetween(executor, members, start, end, outside)
  return new Map(
    [...busy].map(([userId, { hasSchedule, blocks }]) => [
      userId,
      { hasSchedule, busy: blocks.length > 0 },
    ]),
  )
}

/** The members with a schedule and nothing booked between `start` and `end`. */
export async function membersFreeBetween(
  executor: Executor,
  groupId: number,
  start: Date,
  end: Date,
  outside: ReadonlyMap<number, BusyBlock[]> = new Map(),
) {
  const free = new Set<number>()
  for (const [userId, member] of await availabilityBetween(
    executor,
    groupId,
    start,
    end,
    outside,
  ))
    if (member.hasSchedule && !member.busy) free.add(userId)
  return free
}
