import { randomUUID } from 'node:crypto'
import { mkdir, readFile, rm, writeFile } from 'node:fs/promises'
import { eq } from 'drizzle-orm'
import { afterAll, describe, expect, it } from 'vitest'
import { groupAvailability } from '#/server/availability/availabilityService'
import { outsideBusy } from '#/server/calendar/busyCache'
import {
  disconnect,
  listConnections,
  retryCopy,
  saveConnection,
  setAddEvents,
} from '#/server/calendar/connections'
import { FAKE_CALENDAR_DIR, fakeCalendarFile } from '#/server/calendar/fake'
import type { FakeCalendar } from '#/server/calendar/fake'
import {
  checkCallback,
  finishConnect,
  startConnect,
} from '#/server/calendar/oauth'
import type { ProviderName } from '#/server/calendar/provider'
import { db } from '#/server/db/client'
import { busyCache, calendarAccounts, users } from '#/server/db/schema'
import { cancelEvent, createEvent } from '#/server/events/bookingService'
import type { NewEvent } from '#/server/events/bookingService'
import { createGroup } from '#/server/groups/groupService'
import { acceptInvite, createInvite } from '#/server/groups/inviteService'
import {
  ScheduleEntrySchema,
  addEntry,
} from '#/server/schedule/scheduleService'
import { setupTestDb } from './helpers/testDb'

setupTestDb()

// The week of Monday 21 December 2026, everyone in UTC.
const WEEK = '2026-12-21'
const NOW = new Date('2026-12-01T00:00:00Z')
const written: string[] = []

afterAll(async () => {
  await Promise.all(written.map((file) => rm(file, { force: true })))
})

type Person = { id: number; email: string }

// The fake keys its files by email, so each person gets a unique one.
async function person(name: string): Promise<Person> {
  const [row] = await db
    .insert(users)
    .values({
      email: `${name.toLowerCase()}-${randomUUID()}@example.com`,
      passwordHash: 'not-a-real-hash',
      name,
      timeZone: 'UTC',
    })
    .returning({ id: users.id, email: users.email })
  return row
}

async function fakeCalendar(
  provider: ProviderName,
  who: Person,
  calendar: FakeCalendar,
) {
  const file = fakeCalendarFile(provider, who.email)
  await mkdir(FAKE_CALENDAR_DIR, { recursive: true })
  await writeFile(file, JSON.stringify(calendar))
  written.push(file)
}

const readFake = async (provider: ProviderName, who: Person) =>
  JSON.parse(
    await readFile(fakeCalendarFile(provider, who.email), 'utf8'),
  ) as FakeCalendar

const cookieValue = (cookie: string) =>
  cookie.split(';')[0].split('=').slice(1).join('=')

/** Goes through connect and callback as the browser would. */
async function connect(who: Person, provider: ProviderName, write = false) {
  const { url, cookie } = await startConnect(who.id, provider, write)
  return finishConnect(provider, cookieValue(cookie), new URL(url).searchParams)
}

async function groupOf(owner: Person, ...rest: Person[]) {
  const group = await createGroup(owner.id, 'Team')
  const invite = await createInvite(group.id, owner.id)
  for (const member of rest)
    await acceptInvite(invite.url.split('/join/')[1], member.id)
  return group.id
}

const at = (day: number, hour: number) =>
  `2026-12-${String(21 + day).padStart(2, '0')}T${String(hour).padStart(2, '0')}:00:00.000Z`

const block = (day: number, hour: number) => ({
  start: at(day, hour),
  end: at(day, hour + 1),
})

const slot = (guestIds: number[], day: number, hour: number): NewEvent => ({
  title: 'Review',
  location: 'Rm 204',
  start: at(day, hour),
  end: at(day, hour + 1),
  guestIds,
})

const refusal = (promise: Promise<unknown>) =>
  promise.then(
    () => null,
    (error: unknown) => error as { code?: string },
  )

describe('connecting', () => {
  it('refuses a callback whose state was changed', async () => {
    const ana = await person('Ana')
    const { url, cookie } = await startConnect(ana.id, 'google', false)
    const query = new URL(url).searchParams
    query.set('state', 'not-the-state-we-sent')
    expect(() => checkCallback('google', cookieValue(cookie), query)).toThrow(
      expect.objectContaining({ code: 'oauth_state_mismatch' }),
    )
  })

  it('refuses a callback without the cookie, late, or for another provider', async () => {
    const ana = await person('Ana')
    const { url, cookie } = await startConnect(ana.id, 'google', false)
    const query = new URL(url).searchParams
    expect(() => checkCallback('google', undefined, query)).toThrow(
      expect.objectContaining({ code: 'oauth_state_missing' }),
    )
    expect(() =>
      checkCallback('microsoft', cookieValue(cookie), query),
    ).toThrow(expect.objectContaining({ code: 'oauth_state_invalid' }))
    expect(() =>
      checkCallback(
        'google',
        cookieValue(cookie),
        query,
        Date.now() + 11 * 60 * 1000,
      ),
    ).toThrow(expect.objectContaining({ code: 'oauth_state_invalid' }))
  })

  it('stores the token encrypted and shows the connection', async () => {
    const ana = await person('Ana')
    await connect(ana, 'google')
    const [row] = await db
      .select()
      .from(calendarAccounts)
      .where(eq(calendarAccounts.userId, ana.id))
    expect(row.refreshToken.startsWith('v1.')).toBe(true)
    expect(row.refreshToken).not.toContain('fake-refresh-')
    const connections = await listConnections(ana.id)
    expect(connections).toEqual([
      expect.objectContaining({
        provider: 'google',
        status: 'active',
        addEvents: false,
      }),
      expect.objectContaining({
        provider: 'microsoft',
        status: 'not_connected',
      }),
    ])
  })

  it('keeps one outside account to one CoCalendar account', async () => {
    const ana = await person('Ana')
    const ben = await person('Ben')
    const grant = {
      providerUserId: 'shared-account',
      refreshToken: 'token',
      scopes: ['busy'],
    }
    await saveConnection(ana.id, 'google', grant, false)
    await expect(
      saveConnection(ben.id, 'google', grant, false),
    ).rejects.toMatchObject({ code: 'calendar_taken' })
  })

  it('asks for the write scope the first time events are added', async () => {
    const ana = await person('Ana')
    await connect(ana, 'google')
    expect(await setAddEvents(ana.id, 'google', true)).toEqual({
      needsConsent: true,
    })
    await connect(ana, 'google', true)
    await connect(ana, 'microsoft', true)
    // Only one calendar takes new events.
    const connections = await listConnections(ana.id)
    expect(connections.map((c) => [c.provider, c.addEvents])).toEqual([
      ['google', false],
      ['microsoft', true],
    ])
    expect(await setAddEvents(ana.id, 'google', true)).toEqual({
      needsConsent: false,
    })
    expect(
      (await listConnections(ana.id)).map((c) => [c.provider, c.addEvents]),
    ).toEqual([
      ['google', true],
      ['microsoft', false],
    ])
  })
})

describe('busy times from connected calendars', () => {
  it('merge with schedule entries, and count as a schedule', async () => {
    const ana = await person('Ana')
    const ben = await person('Ben')
    await addEntry(
      ana.id,
      ScheduleEntrySchema.parse({
        title: 'Dentist',
        kind: 'weekly',
        weekdays: [0],
        startMinute: 540,
        endMinute: 600,
      })[0],
    )
    await fakeCalendar('google', ana, { busy: [block(1, 13)] })
    await fakeCalendar('microsoft', ana, { busy: [block(2, 15)] })
    await fakeCalendar('google', ben, { busy: [block(3, 10)] })
    await connect(ana, 'google')
    await connect(ana, 'microsoft')
    await connect(ben, 'google')
    const groupId = await groupOf(ana, ben)

    const week = await groupAvailability(groupId, WEEK, 'UTC')
    const byId = new Map(week.members.map((m) => [m.userId, m]))
    expect(byId.get(ana.id)).toMatchObject({
      status: 'ok',
      blocks: [{ start: at(0, 9), end: at(0, 10) }, block(1, 13), block(2, 15)],
    })
    // Ben has no entries; his connected calendar is his schedule.
    expect(byId.get(ben.id)).toMatchObject({
      status: 'ok',
      blocks: [block(3, 10)],
    })
  })

  it('keep a fetch for 5 minutes, unless asked fresh', async () => {
    const ana = await person('Ana')
    await fakeCalendar('google', ana, { busy: [block(1, 13)] })
    await connect(ana, 'google')
    const from = new Date(at(0, 0))
    const to = new Date('2026-12-28T00:00:00.000Z')
    expect((await outsideBusy([ana.id], from, to)).get(ana.id)).toEqual([
      block(1, 13),
    ])
    await fakeCalendar('google', ana, { busy: [block(4, 8)] })
    expect((await outsideBusy([ana.id], from, to)).get(ana.id)).toEqual([
      block(1, 13),
    ])
    expect(
      (await outsideBusy([ana.id], from, to, { fresh: true })).get(ana.id),
    ).toEqual([block(4, 8)])
    const later = new Date(Date.now() + 6 * 60 * 1000)
    await fakeCalendar('google', ana, { busy: [block(5, 9)] })
    expect(
      (await outsideBusy([ana.id], from, to, { now: later })).get(ana.id),
    ).toEqual([block(5, 9)])
  })

  it('stop when the provider refuses the token', async () => {
    const ana = await person('Ana')
    const ben = await person('Ben')
    await fakeCalendar('google', ana, { refused: true })
    await connect(ana, 'google')
    const groupId = await groupOf(ben, ana)

    const week = await groupAvailability(groupId, WEEK, 'UTC')
    expect(week.members.find((m) => m.userId === ana.id)).toMatchObject({
      status: 'no_schedule',
      blocks: [],
    })
    expect((await listConnections(ana.id))[0]).toMatchObject({
      provider: 'google',
      status: 'revoked',
    })
  })

  it('go away on disconnect, with the stored token and the cache', async () => {
    const ana = await person('Ana')
    await fakeCalendar('google', ana, { busy: [block(1, 13)] })
    await connect(ana, 'google')
    const groupId = await groupOf(ana)
    await groupAvailability(groupId, WEEK, 'UTC')
    expect(await db.select().from(busyCache)).not.toHaveLength(0)

    await disconnect(ana.id, 'google')
    expect(
      await db
        .select()
        .from(calendarAccounts)
        .where(eq(calendarAccounts.userId, ana.id)),
    ).toHaveLength(0)
    const week = await groupAvailability(groupId, WEEK, 'UTC')
    expect(week.members[0]).toMatchObject({ status: 'no_schedule', blocks: [] })
  })
})

describe('booking with connected calendars', () => {
  it('asks fresh, so a block added since the week was read is refused', async () => {
    const ana = await person('Ana')
    const ben = await person('Ben')
    await fakeCalendar('google', ana, { busy: [block(1, 13)] })
    await connect(ana, 'google')
    await fakeCalendar('google', ben, { busy: [] })
    await connect(ben, 'google')
    const groupId = await groupOf(ben, ana)
    // The slot's own window is cached as free first.
    const slotStart = new Date(at(3, 10))
    const slotEnd = new Date(at(3, 11))
    expect(
      (await outsideBusy([ana.id], slotStart, slotEnd)).get(ana.id),
    ).toEqual([])

    await fakeCalendar('google', ana, { busy: [block(1, 13), block(3, 10)] })
    expect(
      (await outsideBusy([ana.id], slotStart, slotEnd)).get(ana.id),
    ).toEqual([])
    const error = await refusal(
      createEvent(groupId, ben.id, slot([ana.id], 3, 10), NOW),
    )
    expect(error?.code).toBe('attendees_changed')
    expect(
      await refusal(createEvent(groupId, ben.id, slot([ana.id], 1, 13), NOW)),
    ).toMatchObject({ code: 'attendees_changed' })
    // The organizer's own outside calendar counts too.
    expect(
      await refusal(createEvent(groupId, ana.id, slot([], 1, 13), NOW)),
    ).toMatchObject({ code: 'organizer_busy' })
  })

  it('copies the event to the organizer calendar, with the guests', async () => {
    const ana = await person('Ana')
    const ben = await person('Ben')
    await fakeCalendar('google', ana, { busy: [] })
    await connect(ana, 'google', true)
    await fakeCalendar('google', ben, { busy: [] })
    await connect(ben, 'google')
    const groupId = await groupOf(ana, ben)

    const event = await createEvent(groupId, ana.id, slot([ben.id], 3, 10), NOW)
    expect(event.outside).toEqual({ provider: 'google', added: true })
    const [copy] = (await readFake('google', ana)).events ?? []
    expect(copy).toMatchObject({
      title: 'Review',
      location: 'Rm 204',
      start: at(3, 10),
      guests: [ben.email],
    })

    await cancelEvent(ana.id, groupId, event.id)
    expect((await readFake('google', ana)).events).toEqual([])
  })

  it('keeps the event when the copy fails, and retries it', async () => {
    const ana = await person('Ana')
    await fakeCalendar('google', ana, { busy: [], failCreate: true })
    await connect(ana, 'google', true)
    const groupId = await groupOf(ana)

    const event = await createEvent(groupId, ana.id, slot([], 3, 10), NOW)
    expect(event.outside).toEqual({ provider: 'google', added: false })
    expect(await refusal(retryCopy(ana.id, groupId, event.id))).toMatchObject({
      code: 'outside_copy_failed',
    })

    await fakeCalendar('google', ana, { busy: [] })
    await retryCopy(ana.id, groupId, event.id)
    expect((await readFake('google', ana)).events).toHaveLength(1)
    expect(await refusal(retryCopy(ana.id, groupId, event.id))).toMatchObject({
      code: 'nothing_to_retry',
    })
  })
})
