import { randomUUID } from 'node:crypto'
import { mkdir, readFile, rm, writeFile } from 'node:fs/promises'
import { eq } from 'drizzle-orm'
import { afterAll, describe, expect, it } from 'vitest'
import { deleteAccount } from '#/server/auth/accountDeletion'
import { hashPassword } from '#/server/auth/password'
import { finishConnect, startConnect } from '#/server/calendar/oauth'
import { outsideBusy } from '#/server/calendar/busyCache'
import { FAKE_CALENDAR_DIR, fakeCalendarFile } from '#/server/calendar/fake'
import type { FakeCalendar } from '#/server/calendar/fake'
import { db } from '#/server/db/client'
import {
  busyCache,
  calendarAccounts,
  eventAttendees,
  events,
  groupInvites,
  groupMembers,
  groups,
  passwordResets,
  refreshSessions,
  scheduleEntries,
  users,
} from '#/server/db/schema'
import { createEvent } from '#/server/events/bookingService'
import { changeRole, createGroup } from '#/server/groups/groupService'
import { acceptInvite, createInvite } from '#/server/groups/inviteService'
import {
  ScheduleEntrySchema,
  addEntry,
} from '#/server/schedule/scheduleService'
import { setupTestDb } from './helpers/testDb'

setupTestDb()

const PASSWORD = 'the right password'
const NOW = new Date('2026-12-01T00:00:00Z')
const written: string[] = []

afterAll(async () => {
  await Promise.all(written.map((file) => rm(file, { force: true })))
})

type Person = { id: number; email: string }

async function person(name: string): Promise<Person> {
  const [row] = await db
    .insert(users)
    .values({
      email: `${name.toLowerCase()}-${randomUUID()}@example.com`,
      passwordHash: await hashPassword(PASSWORD),
      name,
      timeZone: 'UTC',
    })
    .returning({ id: users.id, email: users.email })
  return row
}

const cookieValue = (cookie: string) =>
  cookie.split(';')[0].split('=').slice(1).join('=')

async function connectGoogle(who: Person, calendar: FakeCalendar) {
  const file = fakeCalendarFile('google', who.email)
  await mkdir(FAKE_CALENDAR_DIR, { recursive: true })
  await writeFile(file, JSON.stringify(calendar))
  written.push(file)
  const { url, cookie } = await startConnect(who.id, 'google', true)
  await finishConnect('google', cookieValue(cookie), new URL(url).searchParams)
}

const mondayNine = (userId: number) =>
  addEntry(
    userId,
    ScheduleEntrySchema.parse({
      title: 'Dentist',
      kind: 'weekly',
      weekdays: [0],
      startMinute: 540,
      endMinute: 600,
    })[0],
  )

const slot = (guestIds: number[], hour: number) => ({
  title: 'Review',
  location: 'Rm 204',
  start: `2026-12-24T${hour}:00:00.000Z`,
  end: `2026-12-24T${hour + 1}:00:00.000Z`,
  guestIds,
})

const refusal = (promise: Promise<unknown>) =>
  promise.then(
    () => null,
    (error: unknown) => error as { code?: string; message?: string },
  )

/** Every row that still names the user, table by table. */
async function rowsFor(userId: number) {
  const count = async (rows: Promise<unknown[]>) => (await rows).length
  return {
    users: await count(db.select().from(users).where(eq(users.id, userId))),
    scheduleEntries: await count(
      db
        .select()
        .from(scheduleEntries)
        .where(eq(scheduleEntries.userId, userId)),
    ),
    calendarAccounts: await count(
      db
        .select()
        .from(calendarAccounts)
        .where(eq(calendarAccounts.userId, userId)),
    ),
    groupMembers: await count(
      db.select().from(groupMembers).where(eq(groupMembers.userId, userId)),
    ),
    groupInvites: await count(
      db.select().from(groupInvites).where(eq(groupInvites.createdBy, userId)),
    ),
    events: await count(
      db.select().from(events).where(eq(events.organizerId, userId)),
    ),
    eventAttendees: await count(
      db.select().from(eventAttendees).where(eq(eventAttendees.userId, userId)),
    ),
    refreshSessions: await count(
      db
        .select()
        .from(refreshSessions)
        .where(eq(refreshSessions.userId, userId)),
    ),
    passwordResets: await count(
      db.select().from(passwordResets).where(eq(passwordResets.userId, userId)),
    ),
  }
}

const none = {
  users: 0,
  scheduleEntries: 0,
  calendarAccounts: 0,
  groupMembers: 0,
  groupInvites: 0,
  events: 0,
  eventAttendees: 0,
  refreshSessions: 0,
  passwordResets: 0,
}

describe('deleting an account', () => {
  it('leaves no row for that user, and keeps everyone else', async () => {
    const olivia = await person('Olivia')
    const mia = await person('Mia')
    await mondayNine(olivia.id)
    await mondayNine(mia.id)
    await connectGoogle(mia, { busy: [] })
    const group = await createGroup(olivia.id, 'Book club')
    const invite = await createInvite(group.id, olivia.id)
    await acceptInvite(invite.url.split('/join/')[1], mia.id)
    // Mia, as an admin, made a link of her own.
    await changeRole(olivia.id, group.id, mia.id, 'admin')
    await createInvite(group.id, mia.id)

    const hers = await createEvent(group.id, mia.id, slot([olivia.id], 10), NOW)
    const olivias = await createEvent(
      group.id,
      olivia.id,
      slot([mia.id], 14),
      NOW,
    )
    expect(hers.outside).toEqual({ provider: 'google', added: true })
    await outsideBusy([mia.id], new Date('2026-12-21'), new Date('2026-12-28'))
    const [account] = await db
      .select({ id: calendarAccounts.id })
      .from(calendarAccounts)
      .where(eq(calendarAccounts.userId, mia.id))
    const cached = () =>
      db.select().from(busyCache).where(eq(busyCache.accountId, account.id))
    expect(await cached()).not.toHaveLength(0)

    const started = new Date().toISOString()
    await db.insert(refreshSessions).values({
      userId: mia.id,
      familyId: randomUUID(),
      tokenHash: randomUUID(),
      remember: false,
      sessionStartedAt: started,
      expiresAt: started,
    })
    await db.insert(passwordResets).values({
      userId: mia.id,
      tokenHash: randomUUID(),
      expiresAt: started,
    })

    await deleteAccount(mia.id, PASSWORD, NOW)

    expect(await rowsFor(mia.id)).toEqual(none)
    // Her event is gone from CoCalendar and from her Google calendar.
    const fake = JSON.parse(
      await readFile(fakeCalendarFile('google', mia.email), 'utf8'),
    ) as FakeCalendar
    expect(fake.events).toEqual([])
    expect(
      await db.select().from(events).where(eq(events.id, hers.id)),
    ).toEqual([])
    // Olivia's event stays, with Olivia alone going.
    expect(
      await db
        .select({ userId: eventAttendees.userId })
        .from(eventAttendees)
        .where(eq(eventAttendees.eventId, olivias.id)),
    ).toEqual([{ userId: olivia.id }])
    expect(
      await db
        .select({ userId: groupMembers.userId })
        .from(groupMembers)
        .where(eq(groupMembers.groupId, group.id)),
    ).toEqual([{ userId: olivia.id }])
    expect(await rowsFor(olivia.id)).toMatchObject({
      users: 1,
      scheduleEntries: 1,
      groupMembers: 1,
      groupInvites: 1,
    })
    // The cache rows went with her calendar account.
    expect(await cached()).toEqual([])
  })

  it('refuses a wrong password and deletes nothing', async () => {
    const mia = await person('Mia')
    await mondayNine(mia.id)
    expect(
      await refusal(deleteAccount(mia.id, 'not my password')),
    ).toMatchObject({ code: 'wrong_password' })
    expect(await rowsFor(mia.id)).toMatchObject({
      users: 1,
      scheduleEntries: 1,
    })
  })

  it('tells an owner to hand the group over first', async () => {
    const olivia = await person('Olivia')
    const mia = await person('Mia')
    const group = await createGroup(olivia.id, 'Book club')
    const invite = await createInvite(group.id, olivia.id)
    await acceptInvite(invite.url.split('/join/')[1], mia.id)

    expect(await refusal(deleteAccount(olivia.id, PASSWORD))).toMatchObject({
      code: 'owner_must_transfer',
      message:
        'Hand Book club to another member or delete it before you delete your account.',
    })
    expect(await rowsFor(olivia.id)).toMatchObject({
      users: 1,
      groupMembers: 1,
    })

    // Once Mia owns it, Olivia can go.
    await changeRole(olivia.id, group.id, mia.id, 'owner')
    await deleteAccount(olivia.id, PASSWORD)
    expect(await rowsFor(olivia.id)).toEqual(none)
    expect(
      await db
        .select({ ownerId: groups.ownerId })
        .from(groups)
        .where(eq(groups.id, group.id)),
    ).toEqual([{ ownerId: mia.id }])
  })
})
