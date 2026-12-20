import { and, eq, isNull, ne } from 'drizzle-orm'
import { db } from '#/server/db/client'
import {
  busyCache,
  calendarAccounts,
  eventAttendees,
  events,
  users,
} from '#/server/db/schema'
import { writeTransaction } from '#/server/db/writeTransaction'
import { HttpError } from '#/server/http'
import { TokenRefusedError } from './http'
import {
  PROVIDER_LABELS,
  PROVIDER_NAMES,
  isAvailable,
  providerFor,
} from './provider'
import type { CalendarAccount, Grant, ProviderName } from './provider'
import { openText, sealText } from './tokenCrypto'

type AccountRow = typeof calendarAccounts.$inferSelect

export type ConnectionStatus = 'not_connected' | 'active' | 'revoked'

/** One provider as Settings shows it. */
export type Connection = {
  provider: ProviderName
  label: string
  /** False when the server has no OAuth values for this provider yet. */
  available: boolean
  status: ConnectionStatus
  addEvents: boolean
}

const stamp = () => new Date().toISOString()

/** The account with its refresh token opened, ready for a provider call. */
export function openAccount(row: AccountRow): CalendarAccount {
  return {
    id: row.id,
    provider: row.provider,
    providerUserId: row.providerUserId,
    refreshToken: openText(row.refreshToken),
    scopes: row.scopes.split(' ').filter(Boolean),
    saveRefreshToken: async (token) => {
      await writeTransaction((tx) =>
        tx
          .update(calendarAccounts)
          .set({ refreshToken: sealText(token), updatedAt: stamp() })
          .where(eq(calendarAccounts.id, row.id)),
      )
    },
  }
}

/** The provider refused the token: the source is dropped until reconnected. */
export async function markRevoked(accountId: number) {
  await writeTransaction(async (tx) => {
    await tx
      .update(calendarAccounts)
      .set({ status: 'revoked', updatedAt: stamp() })
      .where(eq(calendarAccounts.id, accountId))
    await tx.delete(busyCache).where(eq(busyCache.accountId, accountId))
  })
}

export async function listConnections(userId: number): Promise<Connection[]> {
  const rows = await db
    .select({
      provider: calendarAccounts.provider,
      status: calendarAccounts.status,
      addEvents: calendarAccounts.addEvents,
    })
    .from(calendarAccounts)
    .where(eq(calendarAccounts.userId, userId))
  return PROVIDER_NAMES.map((provider) => {
    const row = rows.find((candidate) => candidate.provider === provider)
    return {
      provider,
      label: PROVIDER_LABELS[provider],
      available: isAvailable(provider),
      status: row?.status ?? 'not_connected',
      addEvents: row?.status === 'active' && row.addEvents,
    }
  })
}

/**
 * Stores what the provider granted. An outside account belongs to one
 * CoCalendar account; connecting again replaces the token and clears the
 * cache. Asking for the write scope turns on adding events here, and off on
 * the other provider.
 */
export async function saveConnection(
  userId: number,
  provider: ProviderName,
  grant: Grant,
  wantsWrite: boolean,
) {
  const canWrite = providerFor(provider).canWrite(grant.scopes)
  await writeTransaction(async (tx) => {
    const [owner] = await tx
      .select({ userId: calendarAccounts.userId })
      .from(calendarAccounts)
      .where(
        and(
          eq(calendarAccounts.provider, provider),
          eq(calendarAccounts.providerUserId, grant.providerUserId),
        ),
      )
      .limit(1)
    if (owner && owner.userId !== userId)
      throw new HttpError(
        409,
        'calendar_taken',
        `That ${PROVIDER_LABELS[provider]} account is connected to another CoCalendar account.`,
      )

    const [existing] = await tx
      .select({
        id: calendarAccounts.id,
        addEvents: calendarAccounts.addEvents,
      })
      .from(calendarAccounts)
      .where(
        and(
          eq(calendarAccounts.userId, userId),
          eq(calendarAccounts.provider, provider),
        ),
      )
      .limit(1)
    const addEvents = canWrite && (wantsWrite || Boolean(existing?.addEvents))
    const values = {
      providerUserId: grant.providerUserId,
      refreshToken: sealText(grant.refreshToken),
      scopes: grant.scopes.join(' '),
      status: 'active' as const,
      addEvents,
      updatedAt: stamp(),
    }
    if (existing) {
      await tx.delete(busyCache).where(eq(busyCache.accountId, existing.id))
      await tx
        .update(calendarAccounts)
        .set(values)
        .where(eq(calendarAccounts.id, existing.id))
    } else {
      await tx.insert(calendarAccounts).values({ userId, provider, ...values })
    }
    if (addEvents)
      await tx
        .update(calendarAccounts)
        .set({ addEvents: false })
        .where(
          and(
            eq(calendarAccounts.userId, userId),
            ne(calendarAccounts.provider, provider),
          ),
        )
  })
}

/** Deletes the stored token and its cached busy times. */
export async function disconnect(userId: number, provider: ProviderName) {
  await writeTransaction(async (tx) => {
    const [row] = await tx
      .select({ id: calendarAccounts.id })
      .from(calendarAccounts)
      .where(
        and(
          eq(calendarAccounts.userId, userId),
          eq(calendarAccounts.provider, provider),
        ),
      )
      .limit(1)
    if (!row) return
    await tx.delete(busyCache).where(eq(busyCache.accountId, row.id))
    await tx.delete(calendarAccounts).where(eq(calendarAccounts.id, row.id))
  })
}

async function activeAccount(userId: number, provider: ProviderName) {
  const [row] = await db
    .select()
    .from(calendarAccounts)
    .where(
      and(
        eq(calendarAccounts.userId, userId),
        eq(calendarAccounts.provider, provider),
        eq(calendarAccounts.status, 'active'),
      ),
    )
    .limit(1)
  return row
}

/**
 * Turns adding events to this calendar on or off. Turning it on the first
 * time needs the write scope, so the caller sends the person to the
 * provider again when `needsConsent` comes back.
 */
export async function setAddEvents(
  userId: number,
  provider: ProviderName,
  on: boolean,
) {
  const row = await activeAccount(userId, provider)
  if (!row)
    throw new HttpError(
      409,
      'calendar_not_connected',
      `Connect ${PROVIDER_LABELS[provider]} first.`,
    )
  if (on && !providerFor(provider).canWrite(row.scopes.split(' ')))
    return { needsConsent: true }
  await writeTransaction(async (tx) => {
    if (on)
      await tx
        .update(calendarAccounts)
        .set({ addEvents: false })
        .where(eq(calendarAccounts.userId, userId))
    await tx
      .update(calendarAccounts)
      .set({ addEvents: on, updatedAt: stamp() })
      .where(eq(calendarAccounts.id, row.id))
  })
  return { needsConsent: false }
}

async function readEvent(eventId: number) {
  const [event] = await db
    .select()
    .from(events)
    .where(eq(events.id, eventId))
    .limit(1)
  return event
}

async function guestEmails(eventId: number, organizerId: number) {
  const rows = await db
    .select({ email: users.email })
    .from(eventAttendees)
    .innerJoin(users, eq(users.id, eventAttendees.userId))
    .where(
      and(
        eq(eventAttendees.eventId, eventId),
        ne(eventAttendees.userId, organizerId),
      ),
    )
  return rows.map((row) => row.email)
}

async function recordCopy(
  eventId: number,
  provider: ProviderName,
  outsideId: string | null,
) {
  await writeTransaction((tx) =>
    tx
      .update(events)
      .set({ outsideProvider: provider, outsideId })
      .where(eq(events.id, eventId)),
  )
}

/** Creates the copy on `row`'s calendar. Answers whether it was added. */
async function pushCopy(
  row: AccountRow,
  event: typeof events.$inferSelect,
): Promise<boolean> {
  try {
    const { id } = await providerFor(row.provider).createEvent(
      openAccount(row),
      {
        title: event.title,
        location: event.location,
        start: event.startsAt,
        end: event.endsAt,
        guests: await guestEmails(event.id, event.organizerId),
      },
    )
    await recordCopy(event.id, row.provider, id)
    return true
  } catch (error) {
    if (error instanceof TokenRefusedError) await markRevoked(row.id)
    else
      console.error(
        `Adding event ${event.id} to ${row.provider} failed:`,
        error,
      )
    await recordCopy(event.id, row.provider, null)
    return false
  }
}

/**
 * After an event is saved: copies it to the organizer's calendar that has
 * "add events" on. A failure leaves the CoCalendar event as it is, marked
 * as not added, so it can be retried.
 */
export async function copyEventOut(eventId: number) {
  const event = await readEvent(eventId)
  if (!event) return
  const [row] = await db
    .select()
    .from(calendarAccounts)
    .where(
      and(
        eq(calendarAccounts.userId, event.organizerId),
        eq(calendarAccounts.status, 'active'),
        eq(calendarAccounts.addEvents, true),
      ),
    )
    .limit(1)
  if (row) await pushCopy(row, event)
}

/** The organizer tries adding a failed copy again. */
export async function retryCopy(
  userId: number,
  groupId: number,
  eventId: number,
) {
  const [event] = await db
    .select()
    .from(events)
    .where(
      and(
        eq(events.id, eventId),
        eq(events.groupId, groupId),
        isNull(events.cancelledAt),
      ),
    )
    .limit(1)
  if (!event || event.organizerId !== userId)
    throw new HttpError(404, 'not_found', 'This event does not exist.')
  const provider = event.outsideProvider
  if (!provider || event.outsideId)
    throw new HttpError(409, 'nothing_to_retry', 'This event needs no retry.')
  const label = PROVIDER_LABELS[provider]
  const row = await activeAccount(userId, provider)
  if (!row)
    throw new HttpError(
      409,
      'calendar_not_connected',
      `Connect ${label} again in Settings first.`,
    )
  if (!(await pushCopy(row, event)))
    throw new HttpError(
      502,
      'outside_copy_failed',
      `${label} did not take the event. Try again later.`,
    )
}

/** After an event is cancelled: cancels its outside copy, if it has one. */
export async function cancelEventOut(eventId: number) {
  const event = await readEvent(eventId)
  if (!event?.outsideProvider || !event.outsideId) return
  const row = await activeAccount(event.organizerId, event.outsideProvider)
  if (!row) return
  try {
    await providerFor(row.provider).cancelEvent(
      openAccount(row),
      event.outsideId,
    )
  } catch (error) {
    if (error instanceof TokenRefusedError) await markRevoked(row.id)
    else
      console.error(
        `Cancelling event ${eventId} on ${row.provider} failed:`,
        error,
      )
  }
}
