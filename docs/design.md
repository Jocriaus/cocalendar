# CoCalendar plan

Dec 20, 2026&#32;

> Earlier design notes. Where they differ from `implementation-plan.md`, the implementation plan wins.

## Summary

CoCalendar is a small web app where people create a CoCalendar account, put their schedule in it, optionally connect Google or Microsoft, join a group, see when everyone is free, and book an event in a slot nobody is busy in. It runs as one Next.js app on Vercel with a hosted SQLite database (Turso), so Supabase is not needed.

The main decisions, all open to change:

- **One app, not two.** HRIS-ID is a Vite frontend plus a separate Express and MySQL backend. An always-on Express server cannot run on Vercel, so the frontend and the API live in one Next.js project and deploy together.
- **SQLite through Turso.** A plain SQLite file does not survive on Vercel, because each request may run on a fresh machine with no saved disk. Turso is SQLite served over the network and its free plan is far larger than this app needs.
- **No calendar copies.** The app never stores anyone’s events. It asks Google or Microsoft for busy blocks when someone opens the group view, and keeps the answer for a few minutes only.
- **Busy or free only.** Members see each other’s busy blocks, never event titles, guests or locations.
- **CoCalendar accounts with email and password.** Each person keeps a schedule inside CoCalendar and can connect Google, Microsoft or both. The CoCalendar implementation plan replaces the sign-in, data model and phase sections below.
- **HRIS-ID’s session and permission design carries over**, trimmed to fit: rotating refresh sessions with reuse detection, and `MODULE.action` permission codes checked on every route.
- **Free plan: 2 groups per person. Paid: unlimited.** The limit is enforced on the server when a person creates or joins a group. Taking payments is the last and lowest-priority phase.

## Stack and hosting

Next.js (App Router) is the recommended framework. It is the framework Vercel builds, pages and API routes deploy as one project, and the OAuth callback routes and secure cookies sit on the same domain as the pages. Everything else stays what hris-id-frontend already uses, so components and habits carry over.

| Layer | Choice | Why |
| --- | --- | --- |
| Framework | Next.js, App Router, TypeScript | One deploy on Vercel for pages and API |
| UI | React 19, Tailwind v4, shadcn, react-hook-form, zod | Same as hris-id-frontend |
| Client data | TanStack Query, Zustand | Same as hris-id-frontend |
| Database | Turso (hosted SQLite) with Drizzle | SQLite that works on serverless; Knex and Objection have no Turso driver |
| Sign-in and calendars | Google OAuth and Microsoft Entra, called directly with `fetch` | Two providers do not justify an auth library, and the session layer is our own |
| Hosting | Vercel | As asked |

Frameworks considered and set aside:

| Option | Good at | Why not here |
| --- | --- | --- |
| React Router framework mode | Closest to the current frontend’s routing and guards | Fewer Vercel-specific conveniences; a fair second choice |
| TanStack Start | Fits TanStack Query and Table well | Younger, smaller base of examples for OAuth on Vercel |
| SvelteKit | Smallest bundles, simplest code | Throws away the React and shadcn components already built |
| Keep Vite frontend plus Express backend | No rewrite of the auth code | Express needs an always-on server, which Vercel does not offer |

Free-tier limits that shape the design:

| Service | Limit | What it means |
| --- | --- | --- |
| [Vercel Hobby](https://vercel.com/docs/limits/fair-use-guidelines) | Non-commercial, personal use only | The day the paid plan takes money, the project must move to Vercel Pro |
| [Vercel Hobby cron](https://vercel.com/docs/cron-jobs/usage-and-pricing) | Infrequent runs (daily on some doc pages, hourly on others) | No background calendar syncing; availability is fetched when someone looks |
| [Turso free](https://turso.tech/pricing) | 5 GB storage, 500 million rows read and 10 million rows written a month | Enough for thousands of users of this app |
| [Supabase free](https://supabase.com/pricing) | 500 MB database; project pauses after 1 week of low activity | Kept as the fallback only; the pause would take a quiet app offline |

Supabase becomes worth it only if the app later needs live updates pushed to open pages or file storage. Neither is in this plan.

## What carries over from HRIS-ID

The session rules and the permission gate are the strongest parts of both codebases and port almost unchanged. The parts tied to passwords, HR roles and a long-running server are left behind.

### Refresh sessions (from HRIS-id backend)

| Kept as is | Source file |
| --- | --- |
| Token format `v1.<userId>.<random>.<mac>`; only an HMAC of it is stored, keyed by a pepper | `services/auth/internal/refreshRules.ts` |
| One family per sign-in; every refresh issues a new token and marks the old one rotated | `services/auth/refreshSessionService.ts` |
| Reuse detection: a rotated token used again after the 10-second grace revokes the whole family; inside the grace it answers 409 | `refreshRules.ts`, `decideRefresh` |
| Expiry is the earlier of the idle limit and the absolute cap, with a standard and a “remember me” pair | `refreshRules.ts`, `expiryFor` |
| Cookie routes require an allowed `Origin` and an `X-Requested-With` header | `middleware/csrfGuard.ts` |
| The `refresh_sessions` table, and the store interface that lets tests swap in an in-memory store | migration `20261128000006`, `refreshSessionStore.ts` |

| Changed | Why |
| --- | --- |
| The 30-second in-memory “is this session still live” cache is removed | On Vercel each request may run on a different machine, so a memory cache is never shared. A 10-minute access token bounds how long a revoked session lasts |
| Times are stored in UTC, not Philippine-time text | Group members can be in different time zones |
| Revoke reasons lose `password_change` and `password_reset`, and gain `provider_disconnected` | There are no passwords |
| `express-rate-limit` is replaced by a counter in the database | Memory counters reset on every cold start |

### Session handling in the browser (from hris-id-frontend)

- The access token lives in memory only; the refresh token is an HttpOnly cookie. A reload gets a new access token from the cookie.
- One refresh at a time across all tabs, using a Web Lock, with one retry after a 409 (`lib/axios.ts`, `refreshSession`).
- A failed request is replayed once after a refresh, never more.
- The token is renewed about 30 seconds before it expires, and only in a visible tab, so the idle limit still ends an unattended session.
- Other tabs learn of sign-in and sign-out through a storage event that carries no user data.

Left behind: view-as, practice mode, maintenance mode, the CDN session check, forced password change, and the campus and college access tree.

### Permissions (from both)

- A catalogue of `MODULE.action` codes defined in code and seeded into the database (`config/permissions.ts`).
- One gate per route that names the code it needs and answers 403 `permission_required` with that code (`middleware/requirePermission.ts`).
- In the browser, `evaluateUserAccess`, `CanAccess` and the route guard read the same codes to hide what a person cannot use, and a 403 for a code the page thought it had triggers a re-read of the account.

The one real change is scope. HRIS-ID gives a role across the whole system. Here a role belongs to one group, so the gate takes the group from the URL and checks the person’s role in that group.

## Design carried over from hris-id-frontend

The app reuses hris-id-frontend’s structure: the same two layouts and the same shared components, copied in during Phase 1. It has its own blue theme and name, with no HRIS-ID branding. The weekly calendar that frontend already has is the centre of the group screen.

### Look

- Theme tokens follow the layout of hris-id-frontend’s `src/index.css`: white background, Inter Variable for all text, 0.45rem corner radius, cool greys, and a blue primary colour of CoCalendar’s own.
- shadcn in the `base-rhea` style on Base UI, with hugeicons and lucide icons (`components.json`).
- Light mode only, as in HRIS-ID.
- Page titles use `PageHeader`: bold title, a 4px primary bar on the left, one line of description.

### Screens and the pieces they reuse

| Screen | Reused from hris-id-frontend |
| --- | --- |
| Sign in | `GuestLayout` with `GuestAtmosphere` (faint grid in blue), one card holding the email and password form |
| App shell | `AuthLayout`: collapsible `Sidebar`, `Breadcrumbs`, `PageHeader`, the 7xl reading width, the account menu with sign out and sign out everywhere, `CommandMenu` for jumping between groups |
| My groups | `Card`, `SummaryTile`, `Empty` for a person with no groups |
| Group week | `WeeklyCalendar` and `schedule-palette` from `components/schedule`, shown full width |
| New event | `FormModal`, `Form`, `DateTimePicker`, `TimePicker`, `MultiSelect` for guests, `ConfirmationDialog` |
| Members | `DataTable`, `Avatar`, `Badge` for roles, `Dropdown` for row actions |
| Loading and errors | `LoadingScreen`, `ErrorState`, `ForbiddenState`, `NotFoundState`, `SessionErrorScreen`, sonner toasts |

### The weekly calendar

`WeeklyCalendar` already does what booking needs. It draws an hour grid, snaps to 30 minutes, books 60 minutes on a click, lets a drag set the length, and stops the drag at the nearest busy block. `schedule-palette` gives each member one colour used on both their blocks and their name in the legend.

Two additions are needed: weeks with real dates and a previous and next control, and several members’ busy blocks drawn in the same column.

### Habits kept

- Every text input has a placeholder that says what goes there.
- No success toast when the screen already shows the result; error toasts always show.
- Inputs are 16px on phones so the page does not zoom on focus.
- Feature folders and file names follow the `<feature>.<role>.ts` pattern.

### What changes in the move to Next.js

Components that only draw (buttons, cards, modals, the calendar) copy over unchanged. The ones that navigate (`Sidebar`, `Breadcrumbs`, the layouts, the route guard) swap React Router’s links and redirects for Next’s. The colours are CoCalendar’s own blue, set as variables in the theme file.

## How it works

The app has four screens: sign in, my groups, one group’s week, and settings. Everything a person does happens on the group’s week.

```
Study group                         Week of Dec 21   < >   [ New event ]

            Mon     Tue     Wed     Thu     Fri
 9:00      ##..    ....    ####    ....    ##..      #  someone is busy
10:00      ####    ....    ##..    ....    ....      .  everyone is free
11:00      ....    ##..    ....    ....    ....
 1:00      ....    ####    ....    ##..    ....      Click a free slot to book it.

Members: Ana (Google)   Ben (Microsoft)   Cara (not connected)
```

### Signing in

1. The person clicks “Continue with Google” or “Continue with Microsoft”.
2. The provider sends them back with a code. The server swaps it for the provider’s tokens and stores them encrypted.
3. The server starts a refresh session (the HRIS-ID design) and the app opens on “my groups”.

The first sign-in asks only for permission to see busy times. Permission to add events is asked the first time the person books one, so people who only join groups never grant write access.

| Provider | To see busy times | To create events |
| --- | --- | --- |
| [Google](https://developers.google.com/calendar/api/auth) | `calendar.freebusy` | `calendar.events.owned` |
| Microsoft Graph | `Calendars.ReadBasic` plus `offline_access` | `Calendars.ReadWrite` |

The exact scope names are confirmed in the Phase 2 spike. A person can link a second provider to the same account in settings.

### Groups

- Anyone can create a group and becomes its owner.
- People join through an invite link the owner or an admin makes. Links expire after 7 days and can be turned off.
- Leaving a group removes the person’s busy blocks from it at once.

### Seeing availability

1. Someone opens a group’s week.
2. The server asks Google or Microsoft for each member’s busy blocks for that week, in parallel, using each member’s own stored token.
3. Answers are kept for 5 minutes per member and week, then asked again.
4. The page overlays the blocks and marks slots where everyone is free.

A member whose calendar is not connected, or whose permission was withdrawn, shows as “not connected”. They are never counted as free.

### Booking without a conflict

1. The organizer picks a free slot, names the event and chooses which members to invite.
2. The server asks the providers again for just that slot, ignoring the 5-minute copy.
3. If anyone is now busy, the booking is refused, names who, and offers the next three slots that work.
4. If the slot is clear, the event is created on the organizer’s own calendar with the members as guests. Google or Microsoft sends the invitations.
5. The app saves a small record of the booking so two bookings in the same group cannot land on the same slot.

If an invited member is “not connected”, the organizer sees a warning and decides whether to book anyway.

## Data model

Eight tables cover the whole app. None of them holds calendar events from Google or Microsoft.

| Table | Holds | Notes |
| --- | --- | --- |
| `users` | Name, email, time zone, plan (`free` or `paid`), status | Plan lives here so the group limit is one lookup |
| `calendar_accounts` | One row per linked Google or Microsoft account: provider, provider user id, encrypted refresh token, granted scopes, status | Tokens encrypted with AES-256-GCM under a key held in Vercel’s environment settings. Status becomes `revoked` when the provider refuses the token |
| `refresh_sessions` | The HRIS-ID table, column for column, with UTC times | See the carry-over section |
| `groups` | Name, owner, time zone, created date |  |
| `group_members` | User, group, role (`owner`, `admin`, `member`), joined date | Unique on user and group. The free-plan limit counts these rows |
| `group_invites` | Group, hashed token, created by, expiry, revoked flag | Only a hash of the link token is stored, like refresh tokens |
| `events` | Group, organizer, start, end, title, the provider’s event id | The app’s own bookings only. Unique on group and start so two bookings cannot share a slot |
| `busy_cache` | User, week, busy blocks as JSON, fetched time | Start and end times only. Rows older than 5 minutes are ignored and overwritten |

The permission catalogue stays in code, as in HRIS-ID. With three fixed roles there is no need for the `permissions` and `role_permissions` tables or a role editor.

## Permissions and plans

Every API route names one permission code, and the gate checks the caller’s role in the group named in the URL. A person who is not a member gets 404, not 403, so group ids cannot be probed.

| Code | Owner | Admin | Member |
| --- | --- | --- | --- |
| `GROUP.view` (members and availability) | Yes | Yes | Yes |
| `EVENTS.create` | Yes | Yes | Yes |
| `EVENTS.cancel_own` | Yes | Yes | Yes |
| `EVENTS.cancel_any` | Yes | Yes | No |
| `GROUP.invite` | Yes | Yes | No |
| `GROUP.remove_member` | Yes | Yes | No |
| `GROUP.update` (rename, time zone) | Yes | Yes | No |
| `GROUP.manage_roles` | Yes | No | No |
| `GROUP.delete` | Yes | No | No |

### Free and paid

- A free account can belong to 2 groups at a time, counting groups it owns and groups it joined. A paid account has no limit.
- The check runs on the server inside the same database transaction that adds the membership, so two fast clicks cannot slip a third group through.
- A free person at the limit who opens an invite link sees which 2 groups they are in and can leave one or upgrade.
- A paid account that returns to free keeps every group it is already in and cannot create or join another until it is back to 2 or fewer.
- The limit is per person, not per group. A group can hold free and paid members together.

The first release sets `plan` by hand in the database. Taking payments is a later phase.

## Build phases

Six phases, each ending in something that can be opened and tried. Phases 1 to 4 are the usable app.

1. **Foundation.** Next.js project on Vercel, Turso database with Drizzle migrations, environment checks that refuse to start with a missing secret, the hris-id-frontend theme, layouts and shared components copied in, a deployed sign-in page that matches HRIS-ID’s.
2. **Sign-in and sessions.** A short spike first: confirm the exact Google and Microsoft scopes return busy times for personal and work accounts. Then the OAuth routes, encrypted token storage, the ported refresh-session service with its unit tests, and the browser session layer. Done when two tabs stay signed in and a copied refresh token signs both out.
3. **Groups and permissions.** Create, rename and delete groups, invite links, roles, the permission gate, the 2-group limit. Done when a free account is refused a third group.
4. **Availability and booking.** Busy-time fetch for both providers, the 5-minute cache, the week view, the re-check and event creation. Done when a Google user and a Microsoft user in one group book a slot and both receive the invitation.
5. **Hardening.** Database-backed rate limits, handling of withdrawn calendar permission, account deletion that removes tokens, privacy policy and terms pages, Google OAuth verification submitted.
6. **Paid plan (lowest priority, only once the app is in use).** A payment provider, an upgrade page, webhooks that set `plan`, and the move to Vercel Pro.

## Risks and open questions

Google’s review of the calendar permission is the item most likely to delay a public launch.

| Risk | Effect | Handling |
| --- | --- | --- |
| [Google OAuth verification](https://developers.google.com/identity/protocols/oauth2/production-readiness/sensitive-scope-verification) | Calendar scopes are sensitive, so an unverified app is limited to a small list of test users, whose sign-ins expire after about a week | Submit in Phase 5 with a privacy policy on the app’s own domain and a demo video. Google quotes 3 to 5 business days |
| School or company Google and Microsoft accounts | An administrator can block outside apps, so some members cannot connect | Show “not connected” with a plain explanation; nothing else breaks |
| Vercel Hobby is non-commercial | Charging for the paid plan on Hobby breaks Vercel’s terms | Move to Pro in Phase 6, before the first payment |
| A calendar changes between the re-check and the booking | A rare double booking | Accepted. The gap is under a second |
| Many members in one group | Opening the week view makes one provider call per member | Calls run in parallel and the cache absorbs repeats; cap groups at 50 members to start |
| Stored provider tokens | A database leak would expose calendar access | Tokens are encrypted, the key is outside the database, and only busy-time scope is held for most people |

Open questions:

- [ ] Low priority: what does the paid plan cost, and which payment provider? Needed only for Phase 6.
- [ ] Should members see only busy blocks, or may a group choose to show event titles?
- [ ] Is 50 members per group enough?
- [ ] Should the app count every calendar in a person’s account or only the main one? The plan assumes the main one, with a setting to add others.
- [ ] Working hours: should slots outside 8:00 to 18:00 in each member’s time zone count as busy?
- [x] Brand colour: blue, decided Dec 20, 2026. A domain is still open; Google’s review needs it.

## Sources

- [Vercel fair use guidelines](https://vercel.com/docs/limits/fair-use-guidelines) and [cron usage](https://vercel.com/docs/cron-jobs/usage-and-pricing)
- [Turso pricing](https://turso.tech/pricing)
- [Supabase pricing](https://supabase.com/pricing) and [project pausing](https://supabase.com/docs/guides/platform/pausing-projects)
- [Google Calendar API scopes](https://developers.google.com/calendar/api/auth) and [sensitive scope verification](https://developers.google.com/identity/protocols/oauth2/production-readiness/sensitive-scope-verification)
- HRIS-id backend: `src/services/auth/`, `src/middleware/requirePermission.ts`, `src/middleware/csrfGuard.ts`, `src/config/permissions.ts`
- hris-id-frontend: `src/features/other-shared/auth/`, `src/lib/axios.ts`, `src/routes/Guard.tsx`

Limits and prices were read from search results of the pages above on the date at the top; check each page before relying on a figure.
