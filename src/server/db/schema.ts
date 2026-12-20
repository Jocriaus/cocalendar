import { sql } from 'drizzle-orm'
import {
  index,
  integer,
  primaryKey,
  sqliteTable,
  text,
  uniqueIndex,
} from 'drizzle-orm/sqlite-core'

// All times are UTC ISO text.
const now = sql`(strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))`

export const users = sqliteTable('users', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  // Stored lower-cased; the app lower-cases before every lookup.
  email: text('email').notNull().unique(),
  passwordHash: text('password_hash').notNull(),
  name: text('name').notNull(),
  timeZone: text('time_zone').notNull().default('UTC'),
  // Unused until Phase 7; every account is free.
  plan: text('plan', { enum: ['free', 'paid'] })
    .notNull()
    .default('free'),
  status: text('status', { enum: ['active', 'deactivated'] })
    .notNull()
    .default('active'),
  createdAt: text('created_at').notNull().default(now),
  updatedAt: text('updated_at').notNull().default(now),
})

// One row per refresh token; times are UTC ISO text.
export const refreshSessions = sqliteTable(
  'refresh_sessions',
  {
    id: integer('id').primaryKey({ autoIncrement: true }),
    userId: integer('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    familyId: text('family_id').notNull(),
    tokenHash: text('token_hash').notNull().unique(),
    remember: integer('remember', { mode: 'boolean' }).notNull(),
    sessionStartedAt: text('session_started_at').notNull(),
    expiresAt: text('expires_at').notNull(),
    rotatedAt: text('rotated_at'),
    replacedById: integer('replaced_by_id'),
    revokedAt: text('revoked_at'),
    revokeReason: text('revoke_reason'),
    ip: text('ip'),
    userAgent: text('user_agent'),
    createdAt: text('created_at').notNull().default(now),
  },
  (table) => [
    index('refresh_sessions_family_idx').on(table.familyId),
    index('refresh_sessions_user_idx').on(table.userId),
  ],
)

export const passwordResets = sqliteTable(
  'password_resets',
  {
    id: integer('id').primaryKey({ autoIncrement: true }),
    userId: integer('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    tokenHash: text('token_hash').notNull().unique(),
    expiresAt: text('expires_at').notNull(),
    usedAt: text('used_at'),
    createdAt: text('created_at').notNull().default(now),
  },
  (table) => [index('password_resets_user_idx').on(table.userId)],
)

export const rateLimits = sqliteTable(
  'rate_limits',
  {
    key: text('key').notNull(),
    windowStart: text('window_start').notNull(),
    count: integer('count').notNull(),
  },
  (table) => [primaryKey({ columns: [table.key, table.windowStart] })],
)

export const groups = sqliteTable('groups', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  name: text('name').notNull(),
  ownerId: integer('owner_id')
    .notNull()
    .references(() => users.id),
  // The owner's zone when the group was made. Each viewer sees the week in
  // their own zone.
  timeZone: text('time_zone').notNull().default('UTC'),
  createdAt: text('created_at').notNull().default(now),
  updatedAt: text('updated_at').notNull().default(now),
})

export const GROUP_ROLES = ['owner', 'admin', 'member'] as const

export const groupMembers = sqliteTable(
  'group_members',
  {
    id: integer('id').primaryKey({ autoIncrement: true }),
    groupId: integer('group_id')
      .notNull()
      .references(() => groups.id, { onDelete: 'cascade' }),
    userId: integer('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    role: text('role', { enum: GROUP_ROLES }).notNull(),
    joinedAt: text('joined_at').notNull().default(now),
  },
  (table) => [
    uniqueIndex('group_members_user_group_idx').on(table.userId, table.groupId),
    index('group_members_group_idx').on(table.groupId),
  ],
)

export const groupInvites = sqliteTable(
  'group_invites',
  {
    id: integer('id').primaryKey({ autoIncrement: true }),
    groupId: integer('group_id')
      .notNull()
      .references(() => groups.id, { onDelete: 'cascade' }),
    tokenHash: text('token_hash').notNull().unique(),
    createdBy: integer('created_by')
      .notNull()
      .references(() => users.id),
    expiresAt: text('expires_at').notNull(),
    revokedAt: text('revoked_at'),
    createdAt: text('created_at').notNull().default(now),
  },
  (table) => [index('group_invites_group_idx').on(table.groupId)],
)

// A time the person is busy, in their own time zone. The title stays
// private: other members only ever get the start and end.
export const scheduleEntries = sqliteTable(
  'schedule_entries',
  {
    id: integer('id').primaryKey({ autoIncrement: true }),
    userId: integer('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    title: text('title').notNull(),
    kind: text('kind', { enum: ['weekly', 'once'] }).notNull(),
    // 0 Monday to 6 Sunday, for weekly entries.
    weekday: integer('weekday'),
    // YYYY-MM-DD, for one-off entries.
    date: text('date'),
    startMinute: integer('start_minute').notNull(),
    endMinute: integer('end_minute').notNull(),
    firstDate: text('first_date'),
    lastDate: text('last_date'),
    createdAt: text('created_at').notNull().default(now),
    updatedAt: text('updated_at').notNull().default(now),
  },
  (table) => [index('schedule_entries_user_idx').on(table.userId)],
)

export const events = sqliteTable(
  'events',
  {
    id: integer('id').primaryKey({ autoIncrement: true }),
    groupId: integer('group_id')
      .notNull()
      .references(() => groups.id, { onDelete: 'cascade' }),
    organizerId: integer('organizer_id')
      .notNull()
      .references(() => users.id),
    title: text('title').notNull(),
    location: text('location').notNull(),
    startsAt: text('starts_at').notNull(),
    endsAt: text('ends_at').notNull(),
    cancelledAt: text('cancelled_at'),
    // The copy on the organizer's outside calendar. A provider with no id
    // means adding it failed and can be retried.
    outsideProvider: text('outside_provider', {
      enum: ['google', 'microsoft'],
    }),
    outsideId: text('outside_id'),
    createdAt: text('created_at').notNull().default(now),
  },
  (table) => [
    index('events_group_start_idx').on(table.groupId, table.startsAt),
  ],
)

export const eventAttendees = sqliteTable(
  'event_attendees',
  {
    eventId: integer('event_id')
      .notNull()
      .references(() => events.id, { onDelete: 'cascade' }),
    userId: integer('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
  },
  (table) => [
    primaryKey({ columns: [table.eventId, table.userId] }),
    index('event_attendees_user_idx').on(table.userId),
  ],
)

export const CALENDAR_PROVIDERS = ['google', 'microsoft'] as const

// A Google or Microsoft calendar connected to an account. The refresh token
// is encrypted with TOKEN_ENC_KEY; only busy times are ever read with it.
export const calendarAccounts = sqliteTable(
  'calendar_accounts',
  {
    id: integer('id').primaryKey({ autoIncrement: true }),
    userId: integer('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    provider: text('provider', { enum: CALENDAR_PROVIDERS }).notNull(),
    providerUserId: text('provider_user_id').notNull(),
    refreshToken: text('refresh_token').notNull(),
    // Space-separated, as the provider granted them.
    scopes: text('scopes').notNull(),
    // `revoked`: the provider refused the token, so this source is dropped.
    status: text('status', { enum: ['active', 'revoked'] })
      .notNull()
      .default('active'),
    // New events the person organizes are copied to this calendar.
    addEvents: integer('add_events', { mode: 'boolean' })
      .notNull()
      .default(false),
    createdAt: text('created_at').notNull().default(now),
    updatedAt: text('updated_at').notNull().default(now),
  },
  (table) => [
    uniqueIndex('calendar_accounts_user_provider_idx').on(
      table.userId,
      table.provider,
    ),
    // One outside account belongs to one CoCalendar account.
    uniqueIndex('calendar_accounts_provider_user_idx').on(
      table.provider,
      table.providerUserId,
    ),
  ],
)

// Busy blocks fetched from a provider for one week window, kept 5 minutes.
export const busyCache = sqliteTable(
  'busy_cache',
  {
    accountId: integer('account_id')
      .notNull()
      .references(() => calendarAccounts.id, { onDelete: 'cascade' }),
    windowStart: text('window_start').notNull(),
    windowEnd: text('window_end').notNull(),
    // JSON array of { start, end }, UTC ISO.
    blocks: text('blocks').notNull(),
    fetchedAt: text('fetched_at').notNull(),
  },
  (table) => [
    primaryKey({
      columns: [table.accountId, table.windowStart, table.windowEnd],
    }),
  ],
)
