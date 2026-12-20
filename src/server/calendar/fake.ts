import { randomUUID } from 'node:crypto'
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import path from 'node:path'
import { TokenRefusedError } from './http'
import type {
  BusyBlock,
  CalendarAccount,
  CalendarProvider,
  ProviderName,
} from './provider'

/**
 * A fake outside calendar for tests, kept as one JSON file per account under
 * .tmp/fake-calendar/, as the file mailer keeps mail. A test writes `busy`
 * or `refused` there; created events are added to `events`.
 */
export const FAKE_CALENDAR_DIR = path.join(
  process.cwd(),
  '.tmp',
  'fake-calendar',
)

export type FakeCalendar = {
  busy?: BusyBlock[]
  /** The provider refuses the token, as after a revoked grant. */
  refused?: boolean
  /** Creating an event fails. */
  failCreate?: boolean
  events?: Array<{
    id: string
    title: string
    location: string
    start: string
    end: string
    guests: string[]
  }>
}

/** The fake account id is the CoCalendar email it was connected from. */
export const fakeCalendarFile = (provider: ProviderName, email: string) =>
  path.join(
    FAKE_CALENDAR_DIR,
    `${provider}-${email.toLowerCase().replace(/[^a-z0-9@._-]/g, '_')}.json`,
  )

async function read(account: CalendarAccount): Promise<FakeCalendar> {
  try {
    const file = fakeCalendarFile(account.provider, account.providerUserId)
    return JSON.parse(await readFile(file, 'utf8')) as FakeCalendar
  } catch {
    return {}
  }
}

async function write(account: CalendarAccount, calendar: FakeCalendar) {
  await mkdir(FAKE_CALENDAR_DIR, { recursive: true })
  await writeFile(
    fakeCalendarFile(account.provider, account.providerUserId),
    JSON.stringify(calendar, null, 2),
  )
}

async function open(account: CalendarAccount) {
  const calendar = await read(account)
  if (calendar.refused) throw new TokenRefusedError()
  return calendar
}

const CODE_PREFIX = 'fake:'

export function fakeProvider(name: ProviderName): CalendarProvider {
  return {
    scopes: (write) => (write ? ['busy', 'write'] : ['busy']),
    canWrite: (scopes) => scopes.includes('write'),

    // Skips the consent page and goes straight to the callback.
    authorizeUrl({ state, redirectUri, loginHint }) {
      const url = new URL(redirectUri)
      url.searchParams.set('code', `${CODE_PREFIX}${loginHint}`)
      url.searchParams.set('state', state)
      return url.toString()
    },

    async exchangeCode({ code, scopes }) {
      if (!code.startsWith(CODE_PREFIX))
        throw new Error(`Not a fake ${name} code`)
      return {
        providerUserId: code.slice(CODE_PREFIX.length).toLowerCase(),
        refreshToken: `fake-refresh-${randomUUID()}`,
        scopes,
      }
    },

    async busyBetween(account, from, to) {
      const { busy = [] } = await open(account)
      return busy.filter(
        (block) =>
          Date.parse(block.start) < to.getTime() &&
          Date.parse(block.end) > from.getTime(),
      )
    },

    async createEvent(account, event) {
      const calendar = await open(account)
      if (calendar.failCreate) throw new Error(`Fake ${name} refused the event`)
      const id = `fake-event-${randomUUID()}`
      await write(account, {
        ...calendar,
        events: [...(calendar.events ?? []), { id, ...event }],
      })
      return { id }
    },

    async cancelEvent(account, providerEventId) {
      const calendar = await open(account)
      await write(account, {
        ...calendar,
        events: (calendar.events ?? []).filter(
          (event) => event.id !== providerEventId,
        ),
      })
    },
  }
}
