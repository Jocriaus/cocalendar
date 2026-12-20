import { describe, expect, it } from 'vitest'
import { groupAvailability } from '#/server/availability/availabilityService'
import { createEvent } from '#/server/events/bookingService'
import { createGroup } from '#/server/groups/groupService'
import { acceptInvite, createInvite } from '#/server/groups/inviteService'
import {
  ScheduleEntrySchema,
  addEntry,
} from '#/server/schedule/scheduleService'
import { makeUser, setupTestDb } from './helpers/testDb'

setupTestDb()

const entry = ({ weekday, ...fields }: Record<string, unknown>) =>
  ScheduleEntrySchema.parse({
    title: 'Dentist',
    kind: 'weekly',
    weekdays: [weekday],
    ...fields,
  })[0]

async function groupOf(...people: number[]) {
  const [owner, ...rest] = people
  const group = await createGroup(owner, 'Study group')
  const invite = await createInvite(group.id, owner)
  for (const person of rest)
    await acceptInvite(invite.url.split('/join/')[1], person)
  return group.id
}

describe('group availability', () => {
  it('expands each member in their own zone and never sends a title', async () => {
    const ana = await makeUser('Ana', 'Asia/Manila')
    const ben = await makeUser('Ben', 'America/New_York')
    const cara = await makeUser('Cara', 'Europe/London')
    const groupId = await groupOf(ana, ben, cara)

    // Monday 9:00 for each of them, in their own zone.
    await addEntry(ana, entry({ weekday: 0, startMinute: 540, endMinute: 600 }))
    await addEntry(ben, entry({ weekday: 0, startMinute: 540, endMinute: 600 }))
    // Tuesday and Thursday entries that stop on Tuesday 22 December.
    await addEntry(
      ana,
      entry({
        weekday: 1,
        startMinute: 780,
        endMinute: 840,
        lastDate: '2026-12-22',
      }),
    )
    await addEntry(
      ana,
      entry({
        weekday: 3,
        startMinute: 780,
        endMinute: 840,
        lastDate: '2026-12-22',
      }),
    )

    // The week Ana sees, Monday 21 December in Manila.
    const week = await groupAvailability(groupId, '2026-12-21', 'Asia/Manila')
    expect(week.from).toBe('2026-12-20T16:00:00.000Z')
    expect(week.to).toBe('2026-12-27T16:00:00.000Z')
    const byId = new Map(week.members.map((member) => [member.userId, member]))

    expect(byId.get(ana)).toMatchObject({
      status: 'ok',
      blocks: [
        { start: '2026-12-21T01:00:00.000Z', end: '2026-12-21T02:00:00.000Z' },
        { start: '2026-12-22T05:00:00.000Z', end: '2026-12-22T06:00:00.000Z' },
      ],
    })
    // 9:00 in New York is 14:00 UTC; the next Monday is past the week.
    expect(byId.get(ben)).toMatchObject({
      status: 'ok',
      blocks: [
        { start: '2026-12-21T14:00:00.000Z', end: '2026-12-21T15:00:00.000Z' },
      ],
    })
    expect(byId.get(cara)).toMatchObject({ status: 'no_schedule', blocks: [] })
    expect(JSON.stringify(week)).not.toContain('Dentist')
  })

  it('moves a weekly entry with daylight saving', async () => {
    const dan = await makeUser('Dan', 'America/New_York')
    const groupId = await groupOf(dan)
    await addEntry(dan, entry({ weekday: 0, startMinute: 540, endMinute: 600 }))

    const before = await groupAvailability(groupId, '2026-03-02', 'UTC')
    const after = await groupAvailability(groupId, '2026-03-09', 'UTC')
    expect(before.members[0].blocks[0].start).toBe('2026-03-02T14:00:00.000Z')
    expect(after.members[0].blocks[0].start).toBe('2026-03-09T13:00:00.000Z')
  })

  it('counts events a member is going to, joined to entries they touch', async () => {
    const eve = await makeUser('Eve')
    const groupId = await groupOf(eve)
    await addEntry(eve, entry({ weekday: 0, startMinute: 540, endMinute: 600 }))
    await createEvent(
      groupId,
      eve,
      {
        title: 'Planning',
        location: 'Room 1',
        start: '2026-12-21T10:00:00.000Z',
        end: '2026-12-21T11:00:00.000Z',
        guestIds: [],
      },
      new Date('2026-12-01T00:00:00Z'),
    )
    const week = await groupAvailability(groupId, '2026-12-21', 'UTC')
    expect(week.members[0].blocks).toEqual([
      { start: '2026-12-21T09:00:00.000Z', end: '2026-12-21T11:00:00.000Z' },
    ])
    expect(JSON.stringify(week)).not.toContain('Planning')
  })
})
