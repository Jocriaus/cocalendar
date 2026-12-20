import crypto from 'node:crypto'
import { and, count, desc, eq, gt, isNull } from 'drizzle-orm'
import { env } from '#/lib/env'
import { db } from '#/server/db/client'
import { writeTransaction } from '#/server/db/writeTransaction'
import { groupInvites, groupMembers, groups, users } from '#/server/db/schema'
import { HttpError } from '#/server/http'

export const INVITE_TTL_MS = 7 * 24 * 60 * 60_000
export const MAX_MEMBERS = 50

export const mintInviteToken = () =>
  crypto.randomBytes(32).toString('base64url')

// Only this hash is stored, so a leaked table holds no usable links.
export const hashInviteToken = (token: string, pepper: string) =>
  crypto.createHmac('sha256', pepper).update(`invite:${token}`).digest('hex')

export type InviteRefusal = 'not_found' | 'revoked' | 'expired'

export type InviteRowFacts = { revokedAt: string | null; expiresAt: string }

/** Why a link cannot be used, or null when it can. */
export const inviteRefusal = (
  row: InviteRowFacts | undefined,
  now: Date,
): InviteRefusal | null => {
  if (!row) return 'not_found'
  if (row.revokedAt) return 'revoked'
  if (new Date(row.expiresAt).getTime() <= now.getTime()) return 'expired'
  return null
}

const REFUSAL_MESSAGES: Record<InviteRefusal, string> = {
  not_found: 'This invite link does not exist.',
  revoked: 'This invite link was turned off.',
  expired: 'This invite link has expired.',
}

const refused = (reason: InviteRefusal) =>
  new HttpError(410, 'invite_invalid', REFUSAL_MESSAGES[reason], { reason })

const groupFull = () =>
  new HttpError(
    409,
    'group_full',
    `This group already has ${MAX_MEMBERS} members.`,
  )

const inviteUrl = (token: string) => `${env.APP_URL}/join/${token}`

export type ActiveInvite = {
  id: number
  createdByName: string
  createdAt: string
  expiresAt: string
}

export async function createInvite(
  groupId: number,
  userId: number,
  now = new Date(),
) {
  const token = mintInviteToken()
  const expiresAt = new Date(now.getTime() + INVITE_TTL_MS).toISOString()
  const [row] = await db
    .insert(groupInvites)
    .values({
      groupId,
      tokenHash: hashInviteToken(token, env.REFRESH_TOKEN_PEPPER),
      createdBy: userId,
      expiresAt,
    })
    .returning({ id: groupInvites.id })
  // The link is shown once; afterwards only its hash exists.
  return { id: row.id, url: inviteUrl(token), expiresAt }
}

/** Links that still work, newest first. */
export async function listInvites(
  groupId: number,
  now = new Date(),
): Promise<ActiveInvite[]> {
  return db
    .select({
      id: groupInvites.id,
      createdByName: users.name,
      createdAt: groupInvites.createdAt,
      expiresAt: groupInvites.expiresAt,
    })
    .from(groupInvites)
    .innerJoin(users, eq(users.id, groupInvites.createdBy))
    .where(
      and(
        eq(groupInvites.groupId, groupId),
        isNull(groupInvites.revokedAt),
        gt(groupInvites.expiresAt, now.toISOString()),
      ),
    )
    .orderBy(desc(groupInvites.createdAt), desc(groupInvites.id))
}

export async function revokeInvite(
  groupId: number,
  inviteId: number,
  now = new Date(),
) {
  const done = await db
    .update(groupInvites)
    .set({ revokedAt: now.toISOString() })
    .where(
      and(
        eq(groupInvites.id, inviteId),
        eq(groupInvites.groupId, groupId),
        isNull(groupInvites.revokedAt),
      ),
    )
    .returning({ id: groupInvites.id })
  if (!done.length)
    throw new HttpError(404, 'not_found', 'That invite link is not active.')
}

const findInvite = (tokenHash: string) =>
  db
    .select({
      groupId: groupInvites.groupId,
      revokedAt: groupInvites.revokedAt,
      expiresAt: groupInvites.expiresAt,
      groupName: groups.name,
      invitedBy: users.name,
    })
    .from(groupInvites)
    .innerJoin(groups, eq(groups.id, groupInvites.groupId))
    .innerJoin(users, eq(users.id, groupInvites.createdBy))
    .where(eq(groupInvites.tokenHash, tokenHash))
    .limit(1)

const countMembers = async (
  client: Pick<typeof db, 'select'>,
  groupId: number,
) => {
  const [row] = await client
    .select({ n: count() })
    .from(groupMembers)
    .where(eq(groupMembers.groupId, groupId))
  return row?.n ?? 0
}

const isMember = async (
  client: Pick<typeof db, 'select'>,
  groupId: number,
  userId: number,
) => {
  const [row] = await client
    .select({ id: groupMembers.id })
    .from(groupMembers)
    .where(
      and(eq(groupMembers.groupId, groupId), eq(groupMembers.userId, userId)),
    )
    .limit(1)
  return Boolean(row)
}

/** What the join page shows before someone accepts. */
export async function previewInvite(
  token: string,
  userId: number,
  now = new Date(),
) {
  const [invite] = await findInvite(
    hashInviteToken(token, env.REFRESH_TOKEN_PEPPER),
  )
  const refusal = inviteRefusal(invite, now)
  if (refusal) throw refused(refusal)
  const memberCount = await countMembers(db, invite.groupId)
  return {
    groupId: invite.groupId,
    groupName: invite.groupName,
    invitedBy: invite.invitedBy,
    memberCount,
    alreadyMember: await isMember(db, invite.groupId, userId),
    full: memberCount >= MAX_MEMBERS,
  }
}

/** Adds the person as a member. Joining twice is not an error. */
export async function acceptInvite(
  token: string,
  userId: number,
  now = new Date(),
) {
  const tokenHash = hashInviteToken(token, env.REFRESH_TOKEN_PEPPER)
  // The write lock is taken at once, so two people joining together cannot
  // pass 50.
  return writeTransaction(async (tx) => {
    const [invite] = await tx
      .select({
        groupId: groupInvites.groupId,
        revokedAt: groupInvites.revokedAt,
        expiresAt: groupInvites.expiresAt,
      })
      .from(groupInvites)
      .where(eq(groupInvites.tokenHash, tokenHash))
      .limit(1)
    const refusal = inviteRefusal(invite, now)
    if (refusal) throw refused(refusal)
    if (await isMember(tx, invite.groupId, userId))
      return { groupId: invite.groupId, alreadyMember: true }
    if ((await countMembers(tx, invite.groupId)) >= MAX_MEMBERS)
      throw groupFull()
    await tx
      .insert(groupMembers)
      .values({ groupId: invite.groupId, userId, role: 'member' })
    return { groupId: invite.groupId, alreadyMember: false }
  })
}
