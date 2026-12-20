import { and, asc, eq, gt, inArray, isNotNull, isNull, or } from 'drizzle-orm'
import { z } from 'zod'
import { cancelEventOut } from '#/server/calendar/connections'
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
import { writeTransaction } from '#/server/db/writeTransaction'
import { HttpError } from '#/server/http'
import { verifyPassword } from './password'

export const DeleteAccountSchema = z.object({
  password: z.string().min(1, 'Enter your password'),
})

type Reader = Pick<typeof db, 'select'>

async function refuseOwner(reader: Reader, userId: number) {
  const owned = await reader
    .select({ name: groups.name })
    .from(groups)
    .where(eq(groups.ownerId, userId))
    .orderBy(asc(groups.name))
  if (!owned.length) return
  const names = owned.map((group) => group.name)
  const list =
    names.length === 1
      ? names[0]
      : `${names.slice(0, -1).join(', ')} and ${names.at(-1)}`
  throw new HttpError(
    409,
    'owner_must_transfer',
    `Hand ${list} to another member or delete ${names.length === 1 ? 'it' : 'them'} before you delete your account.`,
    { groups: names },
  )
}

/**
 * Deletes the account and every row that names it: schedule, connected
 * calendars, memberships, sessions, the events the person organized and
 * their place on other events. Someone who owns a group is refused.
 */
export async function deleteAccount(
  userId: number,
  password: string,
  now = new Date(),
) {
  const [user] = await db
    .select({ passwordHash: users.passwordHash })
    .from(users)
    .where(eq(users.id, userId))
    .limit(1)
  if (!user || !(await verifyPassword(password, user.passwordHash)))
    throw new HttpError(
      422,
      'wrong_password',
      'Your password is not correct.',
      {
        errors: [
          { path: 'password', message: 'Your password is not correct.' },
        ],
      },
    )
  await refuseOwner(db, userId)

  // The outside copies go first, while the calendar tokens still exist.
  const copied = await db
    .select({ id: events.id })
    .from(events)
    .where(
      and(
        eq(events.organizerId, userId),
        isNull(events.cancelledAt),
        isNotNull(events.outsideId),
        gt(events.endsAt, now.toISOString()),
      ),
    )
  for (const event of copied) await cancelEventOut(event.id)

  // Foreign keys are not enforced in SQLite by default, so children go first.
  await writeTransaction(async (tx) => {
    // Asked again here: the person may have been made an owner meanwhile.
    await refuseOwner(tx, userId)
    const organized = tx
      .select({ id: events.id })
      .from(events)
      .where(eq(events.organizerId, userId))
    await tx
      .delete(eventAttendees)
      .where(
        or(
          eq(eventAttendees.userId, userId),
          inArray(eventAttendees.eventId, organized),
        ),
      )
    await tx.delete(events).where(eq(events.organizerId, userId))
    await tx
      .delete(busyCache)
      .where(
        inArray(
          busyCache.accountId,
          tx
            .select({ id: calendarAccounts.id })
            .from(calendarAccounts)
            .where(eq(calendarAccounts.userId, userId)),
        ),
      )
    await tx.delete(calendarAccounts).where(eq(calendarAccounts.userId, userId))
    await tx.delete(scheduleEntries).where(eq(scheduleEntries.userId, userId))
    await tx.delete(groupInvites).where(eq(groupInvites.createdBy, userId))
    await tx.delete(groupMembers).where(eq(groupMembers.userId, userId))
    await tx.delete(passwordResets).where(eq(passwordResets.userId, userId))
    await tx.delete(refreshSessions).where(eq(refreshSessions.userId, userId))
    await tx.delete(users).where(eq(users.id, userId))
  })
}
