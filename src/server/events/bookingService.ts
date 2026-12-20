import { and, asc, eq, gt, inArray, isNull, lt } from 'drizzle-orm'
import { z } from 'zod'
import { db } from '#/server/db/client'
import { writeTransaction } from '#/server/db/writeTransaction'
import {
  eventAttendees,
  events,
  groupMembers,
  groups,
  users,
} from '#/server/db/schema'
import { availabilityBetween } from '#/server/availability/availabilityService'
import { outsideBusy } from '#/server/calendar/busyCache'
import { cancelEventOut, copyEventOut } from '#/server/calendar/connections'
import type { ProviderName } from '#/server/calendar/provider'
import { MAX_MEMBERS } from '#/server/groups/inviteService'
import { HttpError } from '#/server/http'
import { requirePermission } from '#/server/permissions/requirePermission'

const DAY_MS = 24 * 60 * 60 * 1000

export const NewEventSchema = z
  .object({
    title: z
      .string({ required_error: 'Enter a title' })
      .trim()
      .min(1, 'Enter a title')
      .max(80, 'Use at most 80 characters'),
    location: z
      .string({ required_error: 'Enter a location' })
      .trim()
      .min(1, 'Enter a location')
      .max(120, 'Use at most 120 characters'),
    start: z.string().datetime({ message: 'Choose a start time' }),
    end: z.string().datetime({ message: 'Choose an end time' }),
    guestIds: z
      .array(z.number().int().positive())
      .max(MAX_MEMBERS, `A group has at most ${MAX_MEMBERS} members`)
      .default([]),
  })
  .refine((event) => Date.parse(event.end) > Date.parse(event.start), {
    path: ['end'],
    message: 'End after the start',
  })
  .refine(
    (event) => Date.parse(event.end) - Date.parse(event.start) <= DAY_MS,
    {
      path: ['end'],
      message: 'An event lasts a day at most',
    },
  )

export type NewEvent = z.infer<typeof NewEventSchema>

export type Person = { userId: number; name: string }

/** An event as its group sees it, in full. */
export type GroupEvent = {
  id: number
  groupId: number
  groupName: string
  title: string
  location: string
  start: string
  end: string
  organizer: Person
  /** Everyone going, the organizer first. */
  attendees: Person[]
  /** The copy on the organizer's outside calendar, if one was made. */
  outside: { provider: ProviderName; added: boolean } | null
}

const eventNotFound = () =>
  new HttpError(404, 'not_found', 'This event does not exist.')

async function readEvents(where: ReturnType<typeof and>) {
  const rows = await db
    .select({
      id: events.id,
      groupId: events.groupId,
      title: events.title,
      location: events.location,
      start: events.startsAt,
      end: events.endsAt,
      organizerId: events.organizerId,
      organizerName: users.name,
      groupName: groups.name,
      outsideProvider: events.outsideProvider,
      outsideId: events.outsideId,
    })
    .from(events)
    .innerJoin(users, eq(users.id, events.organizerId))
    .innerJoin(groups, eq(groups.id, events.groupId))
    .where(where)
    .orderBy(asc(events.startsAt), asc(events.id))
  if (!rows.length) return []

  const going = await db
    .select({
      eventId: eventAttendees.eventId,
      userId: users.id,
      name: users.name,
    })
    .from(eventAttendees)
    .innerJoin(users, eq(users.id, eventAttendees.userId))
    .where(
      inArray(
        eventAttendees.eventId,
        rows.map((row) => row.id),
      ),
    )
    .orderBy(asc(users.name))

  return rows.map(
    ({
      organizerId,
      organizerName,
      outsideProvider,
      outsideId,
      ...row
    }): GroupEvent => {
      const people = going
        .filter((person) => person.eventId === row.id)
        .map(({ userId, name }) => ({ userId, name }))
      return {
        ...row,
        organizer: { userId: organizerId, name: organizerName },
        // An organizer who left the group is no longer going.
        attendees: [
          ...people.filter((person) => person.userId === organizerId),
          ...people.filter((person) => person.userId !== organizerId),
        ],
        outside: outsideProvider
          ? { provider: outsideProvider, added: Boolean(outsideId) }
          : null,
      }
    },
  )
}

/** The group's live events that overlap `from` to `to`. */
export function listEvents(groupId: number, from: Date, to: Date) {
  return readEvents(
    and(
      eq(events.groupId, groupId),
      isNull(events.cancelledAt),
      lt(events.startsAt, to.toISOString()),
      gt(events.endsAt, from.toISOString()),
    ),
  )
}

/** The live events `userId` is going to, in any group, that overlap the week. */
export function listOwnEvents(userId: number, from: Date, to: Date) {
  return readEvents(
    and(
      inArray(
        events.id,
        db
          .select({ id: eventAttendees.eventId })
          .from(eventAttendees)
          .where(eq(eventAttendees.userId, userId)),
      ),
      isNull(events.cancelledAt),
      lt(events.startsAt, to.toISOString()),
      gt(events.endsAt, from.toISOString()),
    ),
  )
}

/**
 * Saves an event with the organizer and the guests going. Connected
 * calendars are asked fresh, then who is free is asked again inside the
 * write transaction, so the list the organizer saw cannot be stale by the
 * time the event is saved. The organizer must not be busy then either;
 * having no schedule yet does not stop them. Once saved, the event is copied
 * to the organizer's outside calendar if they asked for that.
 */
export async function createEvent(
  groupId: number,
  organizerId: number,
  input: NewEvent,
  now = new Date(),
) {
  const start = new Date(input.start)
  const end = new Date(input.end)
  if (start < now)
    throw new HttpError(
      422,
      'event_in_past',
      'Pick a time that has not started yet.',
    )
  const guests = [...new Set(input.guestIds)].filter((id) => id !== organizerId)
  const memberIds = await db
    .select({ userId: groupMembers.userId })
    .from(groupMembers)
    .where(eq(groupMembers.groupId, groupId))
  const outside = await outsideBusy(
    memberIds.map((member) => member.userId),
    start,
    end,
    { fresh: true },
  )

  const id = await writeTransaction(async (tx) => {
    const members = await availabilityBetween(tx, groupId, start, end, outside)
    if (members.get(organizerId)?.busy)
      throw new HttpError(
        409,
        'organizer_busy',
        'You are busy then yourself. Pick another time, or change your schedule.',
      )
    const free = new Set(
      [...members]
        .filter(
          ([userId, member]) =>
            userId !== organizerId && member.hasSchedule && !member.busy,
        )
        .map(([userId]) => userId),
    )
    if (guests.some((guest) => !free.has(guest)))
      throw new HttpError(
        409,
        'attendees_changed',
        'Someone you picked is no longer free then. Check who can go and try again.',
        { canGo: [...free] },
      )
    const [event] = await tx
      .insert(events)
      .values({
        groupId,
        organizerId,
        title: input.title,
        location: input.location,
        startsAt: start.toISOString(),
        endsAt: end.toISOString(),
      })
      .returning({ id: events.id })
    await tx.insert(eventAttendees).values(
      [organizerId, ...guests].map((userId) => ({
        eventId: event.id,
        userId,
      })),
    )
    return event.id
  })

  await copyEventOut(id)
  return readEvent(id)
}

/** One event by id, whether or not it is cancelled. */
export async function readEvent(eventId: number) {
  const [event] = await readEvents(and(eq(events.id, eventId)))
  return event
}

/**
 * Cancels an event. The organizer may always; anyone else needs
 * `EVENTS.cancel_any`.
 */
export async function cancelEvent(
  userId: number,
  groupId: number,
  eventId: number,
) {
  const [event] = await db
    .select({ organizerId: events.organizerId })
    .from(events)
    .where(
      and(
        eq(events.id, eventId),
        eq(events.groupId, groupId),
        isNull(events.cancelledAt),
      ),
    )
    .limit(1)
  if (!event) throw eventNotFound()
  if (event.organizerId !== userId)
    await requirePermission(userId, groupId, 'EVENTS.cancel_any')
  await db
    .update(events)
    .set({ cancelledAt: new Date().toISOString() })
    .where(eq(events.id, eventId))
  await cancelEventOut(eventId)
}
