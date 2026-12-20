import { env } from '#/lib/env'
import { callApi, idTokenSubject, requestToken } from './http'
import type { CalendarAccount, CalendarProvider } from './provider'

const LOGIN = 'https://login.microsoftonline.com/common/oauth2/v2.0'
const GRAPH = 'https://graph.microsoft.com/v1.0'
const BUSY_SCOPE = 'Calendars.ReadBasic'
const WRITE_SCOPE = 'Calendars.ReadWrite'
// Statuses that leave the person free.
const FREE = new Set(['free', 'workingElsewhere'])

const client = () => ({
  client_id: env.MICROSOFT_CLIENT_ID ?? '',
  client_secret: env.MICROSOFT_CLIENT_SECRET ?? '',
})

const scopesFor = (write: boolean) => [
  'openid',
  'offline_access',
  BUSY_SCOPE,
  ...(write ? [WRITE_SCOPE] : []),
]

// Microsoft may list Graph scopes with or without their resource prefix.
const canWrite = (scopes: string[]) =>
  scopes.some((scope) => scope.toLowerCase().endsWith('calendars.readwrite'))

/** A fresh access token; Microsoft hands back a new refresh token as well. */
async function accessToken(account: CalendarAccount) {
  const token = await requestToken(`${LOGIN}/token`, {
    ...client(),
    grant_type: 'refresh_token',
    refresh_token: account.refreshToken,
    scope: scopesFor(canWrite(account.scopes)).join(' '),
  })
  if (token.refresh_token && token.refresh_token !== account.refreshToken)
    await account.saveRefreshToken(token.refresh_token)
  return token.access_token
}

// Graph gives UTC times without a zone mark when asked for UTC.
const utc = (dateTime: string) =>
  new Date(/[zZ]|[+-]\d\d:\d\d$/.test(dateTime) ? dateTime : `${dateTime}Z`)

const graphTime = (iso: string) => ({
  dateTime: new Date(iso).toISOString().replace('Z', ''),
  timeZone: 'UTC',
})

type CalendarView = {
  value: Array<{
    start: { dateTime: string }
    end: { dateTime: string }
    showAs?: string
    isCancelled?: boolean
  }>
  '@odata.nextLink'?: string
}

export const microsoft: CalendarProvider = {
  scopes: scopesFor,
  canWrite,

  authorizeUrl({ state, codeChallenge, redirectUri, scopes }) {
    const url = new URL(`${LOGIN}/authorize`)
    url.search = new URLSearchParams({
      client_id: client().client_id,
      redirect_uri: redirectUri,
      response_type: 'code',
      response_mode: 'query',
      scope: scopes.join(' '),
      state,
      code_challenge: codeChallenge,
      code_challenge_method: 'S256',
      prompt: 'select_account',
    }).toString()
    return url.toString()
  },

  async exchangeCode({ code, codeVerifier, redirectUri, scopes }) {
    const token = await requestToken(`${LOGIN}/token`, {
      ...client(),
      grant_type: 'authorization_code',
      code,
      code_verifier: codeVerifier,
      redirect_uri: redirectUri,
      scope: scopes.join(' '),
    })
    if (!token.refresh_token) throw new Error('Microsoft sent no refresh token')
    return {
      providerUserId: idTokenSubject(token.id_token),
      refreshToken: token.refresh_token,
      scopes: (token.scope ?? '').split(' ').filter(Boolean),
    }
  },

  // Only the main calendar counts, and only start, end and status are read.
  async busyBetween(account, from, to) {
    const token = await accessToken(account)
    const url = new URL(`${GRAPH}/me/calendarView`)
    url.search = new URLSearchParams({
      startDateTime: from.toISOString(),
      endDateTime: to.toISOString(),
      $select: 'start,end,showAs,isCancelled',
      $top: '200',
    }).toString()
    const blocks = []
    for (let next: string | undefined = url.toString(); next;) {
      const page: CalendarView | null = await callApi<CalendarView>(
        next,
        token,
        { headers: { Prefer: 'outlook.timezone="UTC"' } },
      )
      for (const item of page?.value ?? [])
        if (!item.isCancelled && !FREE.has(item.showAs ?? 'busy'))
          blocks.push({
            start: utc(item.start.dateTime).toISOString(),
            end: utc(item.end.dateTime).toISOString(),
          })
      next = page?.['@odata.nextLink']
    }
    return blocks
  },

  async createEvent(account, event) {
    const body = await callApi<{ id: string }>(
      `${GRAPH}/me/events`,
      await accessToken(account),
      {
        method: 'POST',
        body: JSON.stringify({
          subject: event.title,
          location: { displayName: event.location },
          start: graphTime(event.start),
          end: graphTime(event.end),
          attendees: event.guests.map((address) => ({
            emailAddress: { address },
            type: 'required',
          })),
        }),
      },
    )
    if (!body?.id) throw new Error('Microsoft sent no event id')
    return { id: body.id }
  },

  // Deleting a meeting on the organizer's calendar sends its cancellation.
  async cancelEvent(account, providerEventId) {
    await callApi(
      `${GRAPH}/me/events/${encodeURIComponent(providerEventId)}`,
      await accessToken(account),
      { method: 'DELETE' },
      [404],
    )
  },
}
