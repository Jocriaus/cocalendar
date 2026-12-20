# CoCalendar implementation plan

Dec 20, 2026 · @Gene

## Goal

Build CoCalendar: people create a CoCalendar account with an email and password, put their own schedule into CoCalendar, optionally connect Google, Microsoft or both, join a group, see when every member is free, and book an event in a slot nobody is busy in. It is one Next.js app on Vercel with Turso (hosted SQLite), reusing HRIS-ID’s refresh sessions, permission gate and frontend components, with its own blue look.

## Scope

**In scope:** CoCalendar accounts with email and password, password reset by email, a personal schedule each person keeps inside CoCalendar, connecting Google and Microsoft calendars to an account, refresh sessions, groups with invite links and three roles, the shared week view, conflict-checked booking, account deletion, a Playwright test closing every phase.

**Out of scope:** signing in with a Google or Microsoft button, email verification, copies of Google or Microsoft events in the database, event titles of other members, mobile apps, recurring events, editing an event after it is created (cancel and rebook instead).

**Not doing, on purpose:** a role editor and permission tables (three fixed roles live in code), background calendar sync (Vercel’s free cron is too infrequent and it is not needed), live updates between open pages, an auth library, dark mode.

**Last and lowest priority:** a paid plan and the 2-group limit that comes with it (Phase 7). As of Dec 20, 2026 every account is free with no limits, and `users.plan` is unused.

## Approach

One Next.js project holds the pages and the API under `/api/v1`. Server code is plain TypeScript modules called by thin route handlers, so the session and permission logic ports from HRIS-id with its unit tests. Calendar access sits behind one small interface with three implementations: Google, Microsoft and a fake used by tests. The browser side copies hris-id-frontend’s layouts, shared components and session layer, changing only the navigation calls. CoCalendar has its own blue theme and name; no HRIS-ID branding, logos or colours are carried over.

Each phase ends with a Playwright test in `e2e/` that passes. The next phase does not start before that.

## Files

A new repository, `cocalendar`. Nothing in HRIS-id or hris-id-frontend is changed; files are copied out of them. Pages and route handlers live in `src/app/`, beside the rest of `src/`.

```
cocalendar/
  src/app/
    (guest)/login/page.tsx              plus register, forgot-password, reset-password
    (app)/layout.tsx                    AuthLayout shell
    (app)/groups/page.tsx               my groups; (app)/schedule/page.tsx is my schedule
    (app)/groups/[groupId]/page.tsx     the group week
    (app)/groups/[groupId]/members/page.tsx
    (app)/settings/page.tsx             connected calendars, password, sessions, delete account
    (guest)/join/[token]/page.tsx       invite link landing, open whether signed in or not
    api/v1/auth/login/route.ts          plus register, forgot-password, reset-password, change-password
    api/v1/calendars/[provider]/connect/route.ts   plus callback, disconnect
    api/v1/auth/refresh/route.ts        also logout, logout-all
    api/v1/user/me/route.ts
    api/v1/groups/...                   groups, members, invites, availability, events
    api/v1/invites/[token]/route.ts     invite preview, plus accept; the link is the grant
    api/v1/schedule/route.ts            own schedule entries; [entryId]/route.ts edits and deletes
  src/
    server/
      db/schema.ts  db/client.ts  db/writeTransaction.ts
      auth/refreshRules.ts  refreshSessionService.ts  refreshSessionStore.ts
      auth/accessToken.ts  password.ts  passwordReset.ts  mailer.ts  csrfGuard.ts
      permissions/catalogue.ts  requirePermission.ts
      calendar/provider.ts  google.ts  microsoft.ts  fake.ts  oauth.ts  tokenCrypto.ts  busyCache.ts
      groups/groupService.ts  inviteService.ts
      events/bookingService.ts  schedule/scheduleService.ts  availability/availabilityService.ts
    features/                           auth, groups, schedule, availability, events
    components/                         copied from hris-id-frontend
    lib/axios.ts  query-client.ts  env.ts
    lib/timezone.ts  schedule.ts        zone and weekly-entry rules, shared by server and browser
  drizzle/                              generated migrations
  tests/unit/
  e2e/
```

Feature files keep HRIS-ID’s naming: `<feature>.service.ts`, `.query.ts`, `.schema.ts`, `.types.ts`, with components in `components/`.

### Environment variables

| Variable | Purpose |
| --- | --- |
| `TURSO_DATABASE_URL`, `TURSO_AUTH_TOKEN` | Database. Locally the URL is `file:local.db`, a real SQLite file |
| `APP_URL` | Public address; the only allowed `Origin` on cookie routes |
| `JWT_SECRET` | Signs the 10-minute access token |
| `REFRESH_TOKEN_PEPPER` | Keys refresh token hashes, 32 characters or more, as in HRIS-id |
| `TOKEN_ENC_KEY` | 32-byte key in base64, as `openssl rand -base64 32` prints, that encrypts stored Google and Microsoft tokens and the sign-in cookie of a connection. Required from Phase 5 |
| `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET` | Google OAuth. Set both or neither. Without them Settings shows Google as not available yet, so a deploy works before the OAuth app exists |
| `MICROSOFT_CLIENT_ID`, `MICROSOFT_CLIENT_SECRET` | Microsoft OAuth. Set both or neither, as for Google |
| `CALENDAR_PROVIDER` | `real` or `fake`. `fake` is refused when `NODE_ENV` is `production` |
| `CRON_SECRET` | 32 characters or more. Vercel sends it as a bearer token with the daily purge; without it the purge route refuses every call. Added in Phase 6 |
| `SMTP_HOST, SMTP_PORT, SMTP_USER, SMTP_PASS, MAIL_FROM` | Sends the password reset email through nodemailer, as HRIS-id does. Optional until the last check of the build; without them the deployed app says reset by email is not available yet |

`src/lib/env.ts` checks them with zod at startup and names the missing one, as HRIS-id’s `config/startup.ts` does. A variable only becomes required in the phase that first uses it, so a local setup never needs Google, Microsoft or SMTP secrets before then.

### Conventions

- Prettier without semicolons, single quotes, trailing commas; strict TypeScript; `import type` for types.
- All times are stored as UTC ISO text and shown in the viewer’s time zone.
- Commit messages start with a type: `feat`, `fix`, `docs`, `chore`, `test`, `refactor` or `style`.
- Route handlers that read the database, cookies or headers run on every request. `cacheComponents` is on, so a handler that touches nothing request-specific calls `await connection()` first.
- The session is known only in the browser, so the `(guest)` and `(app)` layouts hold their page back until it is. Each page under them exports `instant = false`; otherwise Next 16’s instant-navigation check warns that the segment was not rendered.
- A transaction that writes goes through `writeTransaction()`: it takes the write lock at the start, and one runs at a time per process. A local SQLite file answers a second writer with `SQLITE_BUSY` at once, and a busy timeout would block the whole Node process inside the native call.
- No dark styles. Every text input has a placeholder.
- `.tmp/`, `local.db` and the Playwright output folders are git-ignored.

## How a person’s busy time is built

Every later phase rests on one rule. A member’s busy time for a week is the union of three sources, and other members only ever receive start and end times.

```
schedule entries the person typed into CoCalendar     (Phase 4)
  + CoCalendar events they are a guest or organizer of (Phase 4)
  + busy blocks from connected Google / Microsoft      (Phase 5)
  = busy blocks shown to the group, without titles
```

A CoCalendar account works with no connection at all. A member with no schedule entries and no connected calendar is shown as “no schedule yet” and is never counted as free.

## Phase 1: Foundation

Ends with the HRIS-ID look running on Vercel against Turso.

1. Create the project: `npx create-next-app@latest cocalendar --ts --tailwind --app --eslint`. Verify: `npm run dev`. Expect: the starter page on `http://localhost:3000`.
2. Add the libraries hris-id-frontend already uses (TanStack Query, Zustand, axios, zod, react-hook-form, date-fns, sonner, Base UI, hugeicons, lucide) plus `drizzle-orm`, `@libsql/client`, `drizzle-kit`, `bcryptjs`, `jsonwebtoken`, `nodemailer`, Vitest and Playwright. Verify: `npm run typecheck`. Expect: no errors.
3. Write `src/lib/env.ts`. Verify: a unit test removes `JWT_SECRET`. Expect: an error that names `JWT_SECRET`.
4. Write `src/server/db/client.ts` and `schema.ts` with the `users` table, then `npx drizzle-kit generate` and `npx drizzle-kit migrate`. Verify: open `local.db`. Expect: a `users` table.
5. Copy the theme structure from hris-id-frontend: `src/index.css` into `src/app/globals.css` with CoCalendar’s blue tokens in place of the red and gold, the Inter font files, `components.json`, `src/components/ui/`, and the shared components `Card`, `Form`, `FormModal`, `Input`, `Modal`, `PageHeader`, `Empty`, `LoadingScreen`, `ErrorState`, `ForbiddenState`, `NotFoundState`, `Avatar`, `Dropdown`, `ConfirmationDialog`, `DateTimePicker`, `TimePicker`, `MultiSelect`, `datatable/`, `schedule/`, `background/`. Verify: `npm run typecheck`. Expect: no errors.
6. Copy `GuestLayout`, `AuthLayout`, `Sidebar` and `Breadcrumbs`, replacing React Router’s `Link`, `Navigate`, `useLocation` and `Outlet` with Next’s `Link`, `redirect`, `usePathname` and `children`. Verify: open `/login`. Expect: the sign-in card in CoCalendar blue on the faint grid background, which echoes the week grid.
7. Add `GET /api/v1/health`, which runs `select 1` on the database. Verify: `curl localhost:3000/api/v1/health`. Expect: `{"ok":true}`.
8. Create the Turso database and the Vercel project, set the environment variables, deploy. This needs the owner’s Turso and Vercel accounts, so it is done when they are available and does not block Phase 2; the closing test runs locally. Verify: open `/api/v1/health` on the Vercel address. Expect: `{"ok":true}`. The database is `cocalendar` in Turso's Singapore location (`aws-ap-southeast-1`), and `vercel.json` runs the functions in Singapore (`sin1`) beside it, the nearest region to Manila. Deployed Dec 20, 2026 at https://cocalendar-app.vercel.app: health, headers, register, a group, reload and account deletion checked there.

**`src/server/db/client.ts`**

```ts
import { createClient } from '@libsql/client'
import { drizzle } from 'drizzle-orm/libsql'
import { env } from '#/lib/env'
import * as schema from './schema'

// One client per server instance. Locally the URL is file:local.db.
const client = createClient({
  url: env.TURSO_DATABASE_URL,
  authToken: env.TURSO_AUTH_TOKEN,
})

export const db = drizzle(client, { schema })
```

**Closing test, `e2e/foundation.spec.ts`:** `/login` shows an email field, a password field and a Sign in button; `/api/v1/health` answers `{"ok":true}`.

## Phase 2: Accounts and sessions

Ends with a person able to register, sign in, stay signed in across tabs, reset a password and sign out everywhere.

Tables added: `users` (email unique and lower-cased, `password_hash`, name, time zone, `plan` default `free`, status), `refresh_sessions` (HRIS-id’s columns, UTC times), `password_resets` (user, token hash, expiry, used time), `rate_limits` (key, window start, count).

```
sign in ──> POST /auth/login ──> bcrypt check ──> issueForLogin()
                                                   ├─ refresh token  -> HttpOnly cookie
                                                   └─ access token   -> response body, kept in memory, 10 min

any API call ──401──> POST /auth/refresh ──> decideRefresh(row)
      ok        new cookie + new access token, old row marked rotated
      conflict  409: another tab is refreshing, retry once
      reuse     whole family revoked, signed out everywhere
      reject    401, cookie cleared, back to /login
```

1. Port `refreshRules.ts` from HRIS-id unchanged except that times are `Date` and UTC text. Copy its unit tests. Verify: `npm test`. Expect: the token format, expiry and `decideRefresh` tests pass.
2. Port `refreshSessionService.ts` without the 30-second family cache, and write `refreshSessionStore.ts` on Drizzle. Revoke reasons: `logout`, `logout_all`, `password_change`, `password_reset`, `deactivated`, `reuse_detected`. Verify: the service tests run against the in-memory store. Expect: pass, including reuse revoking the family.
3. Write `password.ts`: bcryptjs at cost 12, minimum 8 characters, whitespace kept, as in HRIS-ID. Verify: unit test. Expect: a correct password matches, a wrong one does not.
4. Add the routes `register`, `login` (with `remember`), `refresh`, `logout`, `logout-all`, `change-password` and `GET /user/me`. Cookie routes pass `csrfGuard` (allowed `Origin` plus `X-Requested-With`). Verify: `curl` login without `X-Requested-With`. Expect: 403 `CSRF_CHECK_FAILED`.
5. Add `forgot-password` and `reset-password`. The link holds a random token; only its hash is stored; it works once and for 30 minutes; a reset revokes every session. `forgot-password` answers the same for known and unknown emails. Verify: unit tests. Expect: a used or expired token is refused.
6. Write `mailer.ts` on nodemailer. Outside production with no `SMTP_HOST`, it writes the message to `.tmp/mail/` so tests can read the link. Verify: request a reset locally. Expect: a file with the reset link.
7. Rate-limit by database counter: 10 sign-in attempts per email and address in 15 minutes, 3 reset requests per email an hour. Verify: unit test. Expect: the 11th attempt answers 429.
8. Copy the browser session layer from hris-id-frontend: `auth.store.ts`, `auth.session.ts`, `auth.query.ts`, `auth.service.ts`, `AuthSessionBoundary`, `SessionErrorScreen` and the refresh logic in `lib/axios.ts`. Remove view-as, practice mode, maintenance, the CDN check and forced password change. Storage keys become `cocalendar:authenticated` and `cocalendar:session-change`; the Web Lock becomes `cocalendar:refresh`. Verify: the copied Vitest session tests. Expect: pass.
9. Build the pages: sign in, register, forgot password, reset password, and Settings with change password and “sign out everywhere”. My groups exists from here as an empty page so registration has somewhere to land; Phase 3 fills it. Verify: by hand in two tabs. Expect: signing out in one tab signs out the other.

**Closing test, `e2e/accounts.spec.ts`:** register and land on My groups; reload and stay signed in; sign out; a wrong password shows an error; reset the password through the link in `.tmp/mail/` and sign in with the new one; “sign out everywhere” ends a second browser context.

## Phase 3: Groups and permissions

Ends with groups, invite links, and three roles enforced on every route.

Tables added: `groups` (name, owner, time zone), `group_members` (user, group, role; unique on user and group), `group_invites` (group, token hash, creator, expiry, revoked).

| Code | Owner | Admin | Member |
| --- | --- | --- | --- |
| `GROUP.view` | Yes | Yes | Yes |
| `EVENTS.create` | Yes | Yes | Yes |
| `EVENTS.cancel_own` | Yes | Yes | Yes |
| `EVENTS.cancel_any` | Yes | Yes | No |
| `GROUP.invite` | Yes | Yes | No |
| `GROUP.remove_member` | Yes | Yes | No |
| `GROUP.update` | Yes | Yes | No |
| `GROUP.manage_roles` | Yes | No | No |
| `GROUP.delete` | Yes | No | No |

1. Write `permissions/catalogue.ts`: the codes above and which roles hold each. Verify: unit test. Expect: every code used by a route exists in the catalogue.
2. Write `permissions/requirePermission.ts`. Verify: unit tests. Expect: a non-member gets 404, a member without the code gets 403 `permission_required` with the code, a holder passes.
3. Write `groups/groupService.ts` (create, rename, delete, leave, remove member, change role). The owner cannot leave without handing ownership over. Verify: unit test where an owner tries to leave. Expect: refused with `owner_must_transfer`.
4. Write `inviteService.ts`: links last 7 days, can be revoked, and store only a token hash. A group holds at most 50 members. Verify: unit tests. Expect: an expired or revoked link is refused.
5. Add the routes under `/api/v1/groups`, each wrapped in `requirePermission`. `GET /user/me` now returns each membership with its role and permission codes.
6. Copy `evaluateUserAccess` and `CanAccess` from hris-id-frontend, reduced to the permission check and given a `groupId`. Copy the stale-permission handling from `lib/axios.ts`.
7. Build My groups (`Card`, `Empty`), the Members page (`DataTable`, role `Badge`, row `Dropdown`), the invite dialog, and `/join/[token]`.

**`src/server/permissions/requirePermission.ts`**

```ts
// Non-members get 404 so group ids cannot be probed.
export async function requirePermission(
  userId: number,
  groupId: number,
  code: PermissionCode,
) {
  const role = await findRole(userId, groupId)
  if (!role) throw new HttpError(404, 'not_found')
  if (!ROLE_PERMISSIONS[role].has(code))
    throw new HttpError(403, 'permission_required', { permission: code })
  return { role }
}
```

**Group limit:** none. Every account is free and can create or join any number of groups.

The `plan` column stays on `users`, unused, so Phase 7 can add a limit without changing the table.

**Closing test, `e2e/groups.spec.ts`:** user A creates a group and an invite link; user B joins through it; B sees no Invite button and `POST` to the invite route answers 403 `permission_required`; a third user opening the group address gets the not-found page; one account joins three groups without being refused.

## Phase 4: My schedule, group availability and events

Ends with the whole product working inside CoCalendar, before any Google or Microsoft code exists. People enter their schedule, a group sees who is free, and an event is created with a location, a time and every member who can go.

Tables added:

| Table | Columns |
| --- | --- |
| `schedule_entries` | user, title, kind (`weekly` or `once`), weekday or date, start and end minute, optional first and last date |
| `events` | group, organizer, title, location, start, end, cancelled time |
| `event_attendees` | event, user; unique on both |

### My schedule

A page built on `WeeklyCalendar`. Dragging on the grid opens a form with a title, a “repeats every week” checkbox, day, start, end and an optional last date. Entry titles are private; a group only receives start and end. An entry that overlaps another of the same person is refused with 409 `schedule_overlap`.

### The group week

```
Study group                         Dec 21 - 27     < >      [ New event ]

          Mon      Tue      Wed      Thu      Fri
 9:00    3 of 5   ALL      2 of 5   ALL      4 of 5      ALL     every member is free
10:00    1 of 5   ALL      ALL      Review   ALL         3 of 5  three can go
11:00    ALL      4 of 5   ALL      Rm 204   ALL         Review  an event, with its place

Members: Ana   Ben   Cara   Dan (no schedule yet)   Eve
```

### Creating an event

```
New event
  Title      [ What is it for?                 ]
  Location   [ Room, address or meeting link   ]
  Day        Thu, Dec 24      Start 10:00   End 11:00

  Can go (4)        [x] Ana   [x] Ben   [x] Cara   [x] Eve
  Cannot go (1)     Dan - no schedule yet

                                   [ Cancel ]  [ Create event ]
```

The organizer picks any slot. The form lists every member who is free for that time, ticked, and the ones who are not, greyed with no detail of why. The organizer can untick people. The saved event shows its title, location, time in each viewer’s time zone, and the list of members going. From then on that time counts as busy for everyone going, in every group they belong to.

The week is drawn in the viewer’s own time zone, the one on their account; `availability?week=` and `events?week=` take the Monday of that week. `groups.time_zone` is recorded when a group is made and is not used for drawing. Someone who leaves or is removed comes off that group’s upcoming events, and deleting a group deletes its events, so neither keeps blocking their time.

A time that has already started is refused with 422 `event_in_past`. The organizer must not be busy then either (409 `organizer_busy`), though having no schedule yet does not stop them from booking. My schedule also shows the events the person is going to, from `GET /api/v1/user/events?week=`, with the group each belongs to.

1. Write `scheduleService.ts` (add, edit, delete own entries) with zod validation: end after start, inside one day. Verify: unit tests. Expect: an overlapping or backwards entry is refused.
2. Write `availabilityService.ts`: for a group and a week, expand each member’s weekly and one-off entries in that member’s time zone, add the events they attend, merge overlaps, return `{ userId, status, blocks }` with `status` of `ok` or `no_schedule`. Verify: unit tests across two time zones and a week containing a last date. Expect: correct UTC blocks, and no title in the output type.
3. Write `bookingService.ts`. In one write transaction it recomputes who is free for the slot, keeps only requested guests who are still free, and saves the event and its attendees. If a requested guest became busy it saves nothing and answers 409 `attendees_changed` with the new list. Verify: unit test with two bookings for one person at the same time. Expect: the second is refused.
4. Add routes: `/api/v1/schedule`, `/groups/:id/availability?week=`, `/groups/:id/events` (create, list, cancel). Each group route names its permission code.
5. Extend `WeeklyCalendar`: a header with real dates, previous and next week, and a per-slot “who can go” count from the availability answer. Existing drag and snap behaviour is kept. Verify: `dragRange` unit tests (hris-id-frontend has none to copy, so they are written here against the copied behaviour). Expect: pass unchanged.
6. Build My schedule, the group week, the New event form (`FormModal`, `TimePicker`, the can-go list) and the event detail with a Cancel button for those allowed.

**`src/server/events/bookingService.ts`**

```ts
export async function createEvent(input: NewEvent, organizerId: number) {
  return writeTransaction(async (tx) => {
    // Asked again here, inside the transaction, so the list the
    // organizer saw cannot be stale by the time the event is saved.
    const free = await membersFreeBetween(tx, input.groupId, input.start, input.end)
    const lost = input.guestIds.filter((id) => !free.has(id))
    if (lost.length)
      throw new HttpError(409, 'attendees_changed', { canGo: [...free] })

    const event = await insertEvent(tx, { ...input, organizerId })
    await insertAttendees(tx, event.id, [organizerId, ...input.guestIds])
    return event
  })
}
```

**Closing tests, `e2e/schedule.spec.ts` and `e2e/events.spec.ts`:** A adds a weekly Monday 9:00 entry named “Dentist”; B, in the same group, sees Monday 9:00 as not free for A, and the availability response never contains “Dentist”; B creates Thursday 10:00 “Review” at “Rm 204” with A going; both see it with its location and both names; A cannot be added to a second event at that time in another group; a member with no entries shows “no schedule yet” under Cannot go.

## Phase 5: Google and Microsoft connections

Ends with a CoCalendar account able to connect Google, Microsoft or both, so their busy times join the person’s own schedule and new events land on their outside calendar.

Tables added: `calendar_accounts` (user, provider, provider user id, encrypted refresh token, granted scopes, status, add events; unique on user and provider, and on provider and provider user id), `busy_cache` (calendar account, window start, window end, blocks as JSON, fetched time). `events` gains `outside_provider` and `outside_id` for the copy on the organizer’s calendar.

1. Spike, half a day, thrown away afterwards: with one personal Google account and one personal Microsoft account, confirm which scopes return busy times and create events. Expected: Google `calendar.freebusy` and `calendar.events.owned`; Microsoft `Calendars.ReadBasic`, `Calendars.ReadWrite` and `offline_access`. Verify: a script prints busy blocks for both. Expect: start and end times with no titles requested. If a scope differs, this section is corrected before step 2.
2. Write `calendar/provider.ts` and the three implementations. Verify: unit tests against recorded responses. Expect: each returns the same block shape.
3. Write `oauth.ts`: the connect route sends the signed-in person to the provider with a `state` value and PKCE held in a short-lived cookie; the callback checks both, then stores the refresh token through `tokenCrypto.ts` (AES-256-GCM under `TOKEN_ENC_KEY`). Verify: unit test with a changed `state`. Expect: refused.
4. A provider account can be connected to one CoCalendar account only. Connecting asks for the busy-time scope alone; the write scope is asked the first time the person turns on “add events to my calendar”.
5. Add provider busy blocks to `availabilityService.ts` through `busyCache.ts`, kept 5 minutes. A token the provider refuses sets the connection to `revoked`, and that source is dropped with a notice in Settings. Verify: unit test with the fake provider. Expect: blocks merge with schedule entries, and a revoked connection stops contributing.
6. On booking, provider busy times for the slot are fetched fresh, bypassing the cache, before the transaction. After the event is saved, it is created on the organizer’s connected calendar with title, location, time and the going members’ emails as guests. If that call fails the CoCalendar event stays and shows “not added to Google” with a Retry button.
7. Cancelling an event in CoCalendar cancels the outside copy.
8. Build the Settings section: Connect Google, Connect Microsoft, status, Disconnect. Disconnect deletes the stored token and the cache.

**`src/server/calendar/provider.ts`**

```ts
export interface BusyBlock { start: string; end: string } // UTC ISO

export interface CalendarProvider {
  /** Busy times only. Never returns titles, guests or places. */
  busyBetween(account: CalendarAccount, from: Date, to: Date): Promise<BusyBlock[]>
  createEvent(account: CalendarAccount, event: OutgoingEvent): Promise<{ id: string }>
  cancelEvent(account: CalendarAccount, providerEventId: string): Promise<void>
}

// google.ts, microsoft.ts and fake.ts each export one of these.
// CALENDAR_PROVIDER=fake swaps both real ones out for tests.
```

**Closing test, `e2e/connections.spec.ts`**, run with `CALENDAR_PROVIDER=fake`: connect the fake Google and the fake Microsoft to one account; their busy blocks appear in the group week beside the person’s own entries; an event is refused for that person inside a fake busy block; Disconnect removes the blocks; a revoked token shows the Settings notice.

**Manual check, cannot be automated:** one real Google and one real Microsoft account connected to two CoCalendar accounts in one group; create an event; both outside calendars show it with its location.

### As built

- **Scopes.** Both providers also ask for `openid`, so the callback gets a stable account id (the ID token’s `sub`) to enforce one CoCalendar account per outside account. Google: `openid`, `calendar.freebusy`, plus `calendar.events.owned` for writing. Microsoft: `openid`, `offline_access`, `Calendars.ReadBasic`, plus `Calendars.ReadWrite` for writing. Microsoft rotates refresh tokens, and each new one is stored.
- **Step 1, the spike, waits for the OAuth apps.** It needs a Google Cloud OAuth client and a Microsoft Entra app registration, with redirect URIs `{APP_URL}/api/v1/calendars/google/callback` and `{APP_URL}/api/v1/calendars/microsoft/callback`. The code uses the expected scopes above; the manual check confirms them.
- **The connect cookie.** `state` and the PKCE verifier sit in one HttpOnly, SameSite=Lax cookie on path `/api/v1/calendars`, sealed with AES-256-GCM under `TOKEN_ENC_KEY` and valid 10 minutes. The callback is a plain redirect with no access token, so it finds the person from that cookie, then sends them to `/settings` with the outcome in the address.
- **Routes.** `GET /api/v1/calendars`, `POST /calendars/:provider/connect`, `GET /calendars/:provider/callback`, `PATCH /calendars/:provider` with `{ addEvents }`, `POST /calendars/:provider/disconnect`, and `POST /groups/:id/events/:eventId/outside` to retry a copy.
- **Add events.** Only one connected calendar takes the copies at a time; turning it on for one turns it off for the other. Turning it on without the write scope sends the person to the provider to grant it.
- **Busy cache.** Keyed by calendar account and the exact window asked for. A provider that fails for another reason than a refused token falls back to the last cached answer.
- **A failed copy** keeps `outside_provider` set with no `outside_id`. The organizer sees “Not added to Google” with Retry in the event detail.
- **The fake provider** reads each outside calendar from `.tmp/fake-calendar/<provider>-<email>.json` (`busy`, `refused`, `failCreate`, and the events it holds). Its sign-in page is skipped: the connect address goes straight to the callback.

## Phase 6: Hardening and launch

Ends with the app safe to open to the public.

1. Account deletion in Settings, behind a password prompt: removes schedule entries, connections and tokens, memberships and sessions, cancels the person’s upcoming events and takes them off every guest list. A person who owns a group must hand it over or delete it first. Verify: unit test. Expect: no row for that user remains.
2. Security headers and a content security policy on every response; cookies `Secure`, `HttpOnly`, `SameSite=Strict`, named `__Secure-cocal_rt` in production. Verify: `curl -I` on the Vercel address. Expect: the headers present.
3. A daily Vercel cron calls a route that purges refresh sessions ended more than 30 days ago, used password resets, old rate-limit rows and stale cache rows. Daily is within the free plan. Verify: call the route locally. Expect: old rows gone, live ones kept.
4. Privacy policy and terms pages on the app’s own domain, stating that only busy times are read from connected calendars.
5. Google OAuth verification submitted for cocalendar-app.vercel.app, or for a bought domain if Google will not accept a shared one, with the policy link and a demo video. Microsoft app registration set to accept personal and work accounts.
6. A review pass over every route: each one names a permission code or is listed as public.

**Closing test, `e2e/account-deletion.spec.ts`:** a member deletes their account and disappears from the group’s members and availability; an owner is told to hand the group over first. Last check of the whole build, by hand, after everything else passes and the SMTP account is supplied: set the SMTP variables on Vercel, request a password reset on cocalendar-app.vercel.app, confirm the email arrives and the link sets a new password.

### As built

- **Account deletion** is `POST /api/v1/auth/delete-account` with `{ password }`, a cookie route that also clears the refresh cookie. Every event the person organized is deleted, past ones too, so no row names them; upcoming ones are first removed from their outside calendar. Invite links they made are deleted. Rate-limit rows are keyed by email, not by account, and go with the daily purge.
- **Headers** are set in `next.config.ts` for every path: a content security policy, HSTS, `nosniff`, `X-Frame-Options: DENY`, a referrer policy and a permissions policy. The policy allows inline scripts because Cache Components prerenders a static shell that a per-request nonce cannot reach. Development also allows `eval`, and production adds `upgrade-insecure-requests`. Checked on a local production build; `curl -I` on the Vercel address waits for the deploy.
- **The daily purge** is `GET /api/v1/cron/purge`, run by `vercel.json` at 19:00 UTC (3:00 in Manila). It deletes refresh sessions ended more than 30 days ago, reset links used or expired, rate-limit windows that have closed, and busy cache rows older than a day; a fresher cached answer is kept as the stand-in when a provider fails for a moment.
- **A landing page** at `/` says what CoCalendar does, with an example week, and leads to Create account and Sign in. Someone already signed in goes on to `/groups`. Added at the owner's request before Google verification, which reviews the home page.
- **Privacy policy and terms** are `/privacy` and `/terms`, open whether signed in or not and linked under every guest page. The policy lists each scope asked for and carries Google's Limited Use statement. Questions go to the project's GitHub issues until a contact email is chosen.
- **The production build** now finishes. Route handlers rethrow Next's own errors (`unstable_rethrow`), so a handler that reads the request is never saved as a static answer, and the guest layout sits in Suspense because `/join/[token]` knows its path only per request.
- **Route review (step 6), Dec 20, 2026.** Every route under `/api/v1`, with what it checks:

| Route | Who may call it |
| --- | --- |
| `GET /health` | Public |
| `POST /auth/register`, `/auth/login`, `/auth/refresh`, `/auth/logout` | Public; cookie routes, so `Origin` and `X-Requested-With` are checked |
| `POST /auth/forgot-password`, `/auth/reset-password` | Public; forgot-password is rate-limited by email, and for a reset the link is the grant |
| `GET /calendars/:provider/callback` | Public redirect; the person comes from the sealed connect cookie |
| `GET /cron/purge` | `CRON_SECRET` only |
| `GET /user/me`, `/user/events`; `/schedule`, `/schedule/:entryId`; `/calendars`, `/calendars/:provider`, `/calendars/:provider/connect`, `/calendars/:provider/disconnect`; `POST /auth/change-password` | Signed in; acts on the caller's own rows only |
| `POST /auth/logout-all`, `/auth/delete-account` | Signed in, cookie route; delete also needs the password |
| `GET`, `POST /groups` | Signed in; lists the caller's groups, or makes one owned by the caller |
| `GET /invites/:token`, `POST /invites/:token/accept` | Signed in; the link is the grant |
| `GET /groups/:id`, `/members`, `/availability`, `/events`; `POST /groups/:id/leave` | `GROUP.view` |
| `PATCH /groups/:id` | `GROUP.update` |
| `DELETE /groups/:id` | `GROUP.delete` |
| `GET`, `POST /groups/:id/invites`; `DELETE /groups/:id/invites/:inviteId` | `GROUP.invite` |
| `PATCH /groups/:id/members/:userId` | `GROUP.manage_roles` |
| `DELETE /groups/:id/members/:userId` | `GROUP.remove_member`; only the owner removes an admin |
| `POST /groups/:id/events` | `EVENTS.create` |
| `POST /groups/:id/events/:eventId/outside` | `EVENTS.create`, and only the organizer |
| `DELETE /groups/:id/events/:eventId` | `EVENTS.cancel_own`; someone else's event also needs `EVENTS.cancel_any` |

## Added after Phase 6

Asked for by the owner on Dec 20, 2026.

- **A weekly entry on several days.** The entry form's single Day list is now a row of seven day toggles, Monday to Sunday. `POST /api/v1/schedule` and `PATCH /api/v1/schedule/:entryId` take `weekdays` (a list) in place of `weekday`, and answer with a list. Each chosen day is saved as its own row, so `schedule_entries` is unchanged and a day can later be edited or deleted alone. The rows are written in one transaction: if any day overlaps another entry, nothing is saved and the 409 names the day. Editing keeps the entry on its own day while that day stays chosen, and adds a copy for each new day.
- **A user guide** at `/user-guide`, in the sidebar as User guide, built the way the HRIS frontend builds its own. It lists practices by page: My schedule, My groups, a group's week, Members and Settings. A practice walks the real screen one step at a time with `driver.js` (1.10.2), under a "Practice mode" banner. While one runs, the request layer refuses every write before it is sent, so nothing is saved; only the session's refresh and sign-out go through. A practice on a group's page runs on the person's first group, and Invite people only on a group they own or help run; with no group, those practices are not offered. A practice walked to its last step is ticked, in this browser only. Code in `src/features/practice/`.

## Phase 7: Paid plan (lowest priority)

Started only once the app is in use. Until then `users.plan` is changed by hand and everything above works.

1. Choose the payment provider and price.
2. Move the project to Vercel Pro before the first payment, since the free plan is for non-commercial use.
3. Add the 2-group limit for free accounts, checked inside the transaction that adds a membership, with the notice on the invite page. Then an Upgrade page and a webhook route that verifies the provider’s signature and sets `users.plan`.
4. A paid account returning to free keeps its groups and cannot add another until it has 2 or fewer.

**Closing test, `e2e/plan.spec.ts`:** a signed test webhook upgrades an account, which can then join a third group; a downgrade keeps the three and refuses a fourth.

## Testing and validation

- **Unit, Vitest:** session rules, permission gate, plan limit, schedule expansion across time zones, booking races, token encryption. They run against an in-memory store or a temporary SQLite file.
- **Browser, Playwright in `e2e/`:** one or two specs per phase, listed under each phase. They run against `npm run dev` with `file:local.db`, `CALENDAR_PROVIDER=fake` and the file mailer, one worker at a time as in hris-id-frontend.
- **A phase is done** when its closing test passes. A skipped test does not count.
- **Every report** states which commands ran and their result, and names anything not run.

## Risks and edge cases

| Risk | Handling |
| --- | --- |
| Google’s review delays the public launch | Phases 1 to 4 need no Google approval, so the app is usable on CoCalendar schedules alone. Verification is submitted in Phase 6 |
| An out-of-date schedule makes someone look free | The form lists who can go and the organizer can untick people. Accepted beyond that |
| An outside calendar changes between the fresh check and the save | Accepted. The gap is under a second |
| A registration uses someone else’s email | Without email verification the real owner can still take the account through Forgot password. Accepted for now; verification is a small later addition since the mailer exists |
| The reset email does not arrive | Real email is the last check of the build, done by hand once the SMTP account is supplied. Until then reset links are read from the local mail file |
| Daylight-saving changes shift a weekly entry | Entries are stored as local day and minute with the person’s time zone and expanded per week. Covered by a unit test |
| A school or company blocks outside apps on its Google or Microsoft accounts | That person keeps using their CoCalendar schedule |
| Leaked database | Passwords are bcrypt hashes; refresh and invite tokens are stored as hashes; provider tokens are encrypted with a key held outside the database |
| Group with many connected members | Provider calls run in parallel, are cached 5 minutes, and groups stop at 50 members |

## Assumptions

Choices made without asking. Each is cheap to change before its phase starts.

- A CoCalendar account is the only way to sign in. Google and Microsoft are calendar connections, not sign-in buttons.
- Schedule entries are weekly or one-off. No monthly or custom repeats.
- Members see busy and free only, never another person’s entry or outside event titles. CoCalendar events are visible in full to their group.
- An event’s guests are the members free at that time. There is no accept or decline step.
- Events are not edited after creation; they are cancelled and created again.
- Only the main calendar of a connected account counts.
- The week grid shows 7:00 to 21:00. Hours outside it are not treated as busy.
- CoCalendar uses a blue primary colour on white with the Inter font, light mode only. The logo is the product name set in type until a real logo is made.
- The app runs on cocalendar-app.vercel.app, which is free. `cocalendar.vercel.app` and `co-calendar.vercel.app` belong to other projects. A domain is bought only if Google’s review requires one.

## Open questions

None block the build. Three are settled at the end:

- [ ] SMTP account for the password reset email: supplied after the build is finished. Testing real email is the last step of Phase 6.
- [ ] Does Google accept cocalendar-app.vercel.app for verification? Found out in Phase 6.
- [ ] Price and payment provider? Needed in Phase 7.
