import { env } from '#/lib/env'
import type { CALENDAR_PROVIDERS } from '#/server/db/schema'
import { fakeProvider } from './fake'
import { google } from './google'
import { microsoft } from './microsoft'

export type ProviderName = (typeof CALENDAR_PROVIDERS)[number]

export const PROVIDER_NAMES: readonly ProviderName[] = ['google', 'microsoft']

export const PROVIDER_LABELS: Record<ProviderName, string> = {
  google: 'Google',
  microsoft: 'Microsoft',
}

/** A busy stretch, UTC ISO. */
export interface BusyBlock {
  start: string
  end: string
}

/** A connected account with its refresh token opened. */
export type CalendarAccount = {
  id: number
  provider: ProviderName
  providerUserId: string
  refreshToken: string
  scopes: string[]
  /** Stores a refresh token the provider handed back in place of the old. */
  saveRefreshToken: (token: string) => Promise<void>
}

export type OutgoingEvent = {
  title: string
  location: string
  start: string
  end: string
  /** The going members' emails, the organizer left out. */
  guests: string[]
}

export type AuthorizeRequest = {
  state: string
  codeChallenge: string
  redirectUri: string
  scopes: string[]
  /** The CoCalendar account's email; only the fake uses it. */
  loginHint: string
}

/** What the provider gives back for an authorization code. */
export type Grant = {
  providerUserId: string
  refreshToken: string
  scopes: string[]
}

export interface CalendarProvider {
  /** The scopes to ask for: busy times, plus creating events when `write`. */
  scopes(write: boolean): string[]
  /** Whether the granted scopes allow creating events. */
  canWrite(scopes: string[]): boolean
  authorizeUrl(request: AuthorizeRequest): string
  exchangeCode(input: {
    code: string
    codeVerifier: string
    redirectUri: string
    scopes: string[]
  }): Promise<Grant>
  /** Busy times only. Never returns titles, guests or places. */
  busyBetween(
    account: CalendarAccount,
    from: Date,
    to: Date,
  ): Promise<BusyBlock[]>
  createEvent(
    account: CalendarAccount,
    event: OutgoingEvent,
  ): Promise<{ id: string }>
  cancelEvent(account: CalendarAccount, providerEventId: string): Promise<void>
}

// CALENDAR_PROVIDER=fake swaps both real ones out for tests.
export function providerFor(name: ProviderName): CalendarProvider {
  if (env.CALENDAR_PROVIDER === 'fake') return fakeProvider(name)
  return name === 'google' ? google : microsoft
}

/** Whether the server has the OAuth values to connect this provider. */
export function isAvailable(name: ProviderName): boolean {
  if (env.CALENDAR_PROVIDER === 'fake') return true
  return name === 'google'
    ? Boolean(env.GOOGLE_CLIENT_ID)
    : Boolean(env.MICROSOFT_CLIENT_ID)
}

export const isProviderName = (value: string): value is ProviderName =>
  (PROVIDER_NAMES as readonly string[]).includes(value)
