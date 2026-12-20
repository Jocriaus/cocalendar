import { describe, expect, it } from 'vitest'
import { membersFreeBetween } from '#/server/availability/availabilityService'
import { db } from '#/server/db/client'
import {
  cancelEvent,
  createEvent,
  listEvents,
} from '#/server/events/bookingService'
import type { NewEvent } from '#/server/events/bookingService'
import { changeRole, createGroup } from '#/server/groups/groupService'
import { acceptInvite, createInvite } from '#/server/groups/inviteService'
import {
  ScheduleEntrySchema,
  addEntry,
} from '#/server/schedule/scheduleService'
import { makeUser, setupTestDb } from './helpers/testDb'

setupTestDb()

/** Someone with a schedule: busy early on Sundays only. */
async function personWithSchedule(name: string) {
  const id = await makeUser(name)
  await addEntry(
    id,
    ScheduleEntrySchema.parse({
      title: 'Run',
      kind: 'weekly',
      weekday: 6,
      startMinute: 360,
      endMinute: 420,
    }),
  )
  return id
}

async function groupOf(owner: number, ...rest: number[]) {
  const group = await createGroup(owner, 'Team')
  const invite = await createInvite(group.id, owner)
  for (const person of rest)
    await acceptInvite(invite.url.split('/join/')[1], person)
  return group.id
}

const slot = (guestIds: number[], hour = 10): NewEvent => ({
  title: 'Review',
  location: 'Rm 204',
  start: `2026-12-24T${String(hour).padStart(2, '0')}:00:00.000Z`,
  end: `2026-12-24T${String(hour + 1).padStart(2, '0')}:00:00.000Z`,
  guestIds,
})

const refusal = (promise: Promise<unknown>) =>
  promise.then(
    () => null,
    (error: unknown) => error,
  )

describe('booking', () => {
  it('saves the event with the organizer and the guests going', async () => {
    const owner = await personWithSchedule('Owner')
    const ana = await personWithSchedule('Ana')
    const groupId = await groupOf(owner, ana)

    const event = await createEvent(groupId, owner, slot([ana]))
    expect(event).toMatchObject({ title: 'Review', location: 'Rm 204' })
    expect(event.attendees.map((person) => person.userId)).toEqual([owner, ana])
  })

  it('refuses a second booking of one person at the same time', async () => {
    const ana = await personWithSchedule('Ana')
    const first = await groupOf(await personWithSchedule('Owner'), ana)
    const otherOwner = await personWithSchedule('Other owner')
    const second = await groupOf(otherOwner, ana)
    const [organizer] = await db.query.groups.findMany({
      columns: { ownerId: true },
      where: (groups, { eq }) => eq(groups.id, first),
    })

    await createEvent(first, organizer.ownerId, slot([ana]))
    const error = await refusal(createEvent(second, otherOwner, slot([ana])))
    expect(error).toMatchObject({
      status: 409,
      code: 'attendees_changed',
      details: { canGo: [] },
    })
    expect(await listEvents(second, new Date(0), new Date(2 ** 42))).toEqual([])
  })

  it('lets only one of two bookings made at once take the same person', async () => {
    const ben = await personWithSchedule('Ben')
    const ownerA = await personWithSchedule('Owner A')
    const ownerB = await personWithSchedule('Owner B')
    const groupA = await groupOf(ownerA, ben)
    const groupB = await groupOf(ownerB, ben)

    const results = await Promise.allSettled([
      createEvent(groupA, ownerA, slot([ben], 14)),
      createEvent(groupB, ownerB, slot([ben], 14)),
    ])
    expect(results.filter((r) => r.status === 'fulfilled')).toHaveLength(1)
    const [rejected] = results.filter((r) => r.status === 'rejected')
    expect(rejected.reason).toMatchObject({ code: 'attendees_changed' })
  })

  it('never takes a member with no schedule yet', async () => {
    const owner = await personWithSchedule('Owner')
    const newcomer = await makeUser('Newcomer')
    const groupId = await groupOf(owner, newcomer)
    const free = await membersFreeBetween(
      db,
      groupId,
      new Date('2026-12-24T10:00:00Z'),
      new Date('2026-12-24T11:00:00Z'),
    )
    expect(free.has(newcomer)).toBe(false)
    expect(
      await refusal(createEvent(groupId, owner, slot([newcomer]))),
    ).toMatchObject({ code: 'attendees_changed' })
  })

  it('lets the organizer and admins cancel, and frees the time again', async () => {
    const owner = await personWithSchedule('Owner')
    const ana = await personWithSchedule('Ana')
    const ben = await personWithSchedule('Ben')
    const groupId = await groupOf(owner, ana, ben)
    const event = await createEvent(groupId, ana, slot([ben]))

    expect(await refusal(cancelEvent(ben, groupId, event.id))).toMatchObject({
      status: 403,
      code: 'permission_required',
    })
    await changeRole(owner, groupId, ben, 'admin')
    await cancelEvent(ben, groupId, event.id)
    expect(await refusal(cancelEvent(ana, groupId, event.id))).toMatchObject({
      status: 404,
    })

    expect(await listEvents(groupId, new Date(0), new Date(2 ** 42))).toEqual(
      [],
    )
    const free = await membersFreeBetween(
      db,
      groupId,
      new Date(slot([]).start),
      new Date(slot([]).end),
    )
    expect(free).toEqual(new Set([owner, ana, ben]))

    const own = await createEvent(groupId, ana, slot([]))
    await cancelEvent(ana, groupId, own.id)
  })
})
