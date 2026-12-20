import { describe, expect, it } from 'vitest'
import { membersFreeBetween } from '#/server/availability/availabilityService'
import { db } from '#/server/db/client'
import {
  cancelEvent,
  createEvent,
  listEvents,
  listOwnEvents,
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

// Bookings are for 24 December 2026, so 'now' is fixed before it.
const NOW = new Date('2026-12-01T00:00:00Z')

/** Someone with a schedule: busy early on Sundays only. */
async function personWithSchedule(name: string) {
  const id = await makeUser(name)
  await addEntry(
    id,
    ScheduleEntrySchema.parse({
      title: 'Run',
      kind: 'weekly',
      weekdays: [6],
      startMinute: 360,
      endMinute: 420,
    })[0],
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

    const event = await createEvent(groupId, owner, slot([ana]), NOW)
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

    await createEvent(first, organizer.ownerId, slot([ana]), NOW)
    const error = await refusal(
      createEvent(second, otherOwner, slot([ana]), NOW),
    )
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
      createEvent(groupA, ownerA, slot([ben], 14), NOW),
      createEvent(groupB, ownerB, slot([ben], 14), NOW),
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
      await refusal(createEvent(groupId, owner, slot([newcomer]), NOW)),
    ).toMatchObject({ code: 'attendees_changed' })
  })

  it('lets the organizer and admins cancel, and frees the time again', async () => {
    const owner = await personWithSchedule('Owner')
    const ana = await personWithSchedule('Ana')
    const ben = await personWithSchedule('Ben')
    const groupId = await groupOf(owner, ana, ben)
    const event = await createEvent(groupId, ana, slot([ben]), NOW)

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

    const own = await createEvent(groupId, ana, slot([]), NOW)
    await cancelEvent(ana, groupId, own.id)
  })

  it('refuses a time that has started', async () => {
    const owner = await personWithSchedule('Owner')
    const groupId = await groupOf(owner)
    const late = new Date('2026-12-24T10:30:00Z')
    expect(
      await refusal(createEvent(groupId, owner, slot([]), late)),
    ).toMatchObject({ status: 422, code: 'event_in_past' })
  })

  it('refuses an organizer who is busy then, but not one with no schedule', async () => {
    const owner = await personWithSchedule('Owner')
    const newcomer = await makeUser('Newcomer')
    const groupId = await groupOf(owner, newcomer)
    await createEvent(groupId, owner, slot([], 16), NOW)
    expect(
      await refusal(createEvent(groupId, owner, slot([], 16), NOW)),
    ).toMatchObject({ status: 409, code: 'organizer_busy' })
    // Sunday 6:00, inside the owner's weekly entry.
    expect(
      await refusal(
        createEvent(
          groupId,
          owner,
          {
            ...slot([]),
            start: '2026-12-27T06:00:00.000Z',
            end: '2026-12-27T07:00:00.000Z',
          },
          NOW,
        ),
      ),
    ).toMatchObject({ code: 'organizer_busy' })
    const theirs = await createEvent(groupId, newcomer, slot([], 18), NOW)
    expect(theirs.organizer.userId).toBe(newcomer)
  })

  it('lists the events a person is going to across their groups', async () => {
    const ana = await personWithSchedule('Ana')
    const first = await groupOf(await personWithSchedule('Owner'), ana)
    const second = await groupOf(ana)
    const [owner] = await db.query.groups.findMany({
      columns: { ownerId: true },
      where: (groups, { eq }) => eq(groups.id, first),
    })
    await createEvent(first, owner.ownerId, slot([ana], 8), NOW)
    await createEvent(second, ana, slot([], 12), NOW)
    const own = await listOwnEvents(
      ana,
      new Date('2026-12-21T00:00:00Z'),
      new Date('2026-12-28T00:00:00Z'),
    )
    expect(own.map((event) => event.groupName)).toEqual(['Team', 'Team'])
    expect(own.map((event) => event.groupId)).toEqual([first, second])
  })
})
