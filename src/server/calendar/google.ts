import { env } from '#/lib/env'
import { callApi, idTokenSubject, requestToken } from './http'
import type { CalendarAccount, CalendarProvider } from './provider'

const AUTH_URL = 'https://accounts.google.com/o/oauth2/v2/auth'
const TOKEN_URL = 'https://oauth2.googleapis.com/token'
const API = 'https://www.googleapis.com/calendar/v3'
const BUSY_SCOPE = 'https://www.googleapis.com/auth/calendar.freebusy'
const WRITE_SCOPE = 'https://www.googleapis.com/auth/calendar.events.owned'

const client = () => ({
  client_id: env.GOOGLE_CLIENT_ID ?? '',
  client_secret: env.GOOGLE_CLIENT_SECRET ?? '',
})

async function accessToken(account: CalendarAccount) {
  const token = await requestToken(TOKEN_URL, {
    ...client(),
    grant_type: 'refresh_token',
    refresh_token: account.refreshToken,
  })
  return token.access_token
}

type FreeBusy = {
  calendars?: Record<
    string,
    {
      busy?: Array<{ start: string; end: string }>
      errors?: Array<{ reason: string }>
    }
  >
}

// `openid` only gives the account id, so one Google account can belong to
// one CoCalendar account. Busy times come from the free/busy scope alone.
export const google: CalendarProvider = {
  scopes: (write) => ['openid', BUSY_SCOPE, ...(write ? [WRITE_SCOPE] : [])],
  canWrite: (scopes) => scopes.includes(WRITE_SCOPE),

  authorizeUrl({ state, codeChallenge, redirectUri, scopes }) {
    const url = new URL(AUTH_URL)
    url.search = new URLSearchParams({
      client_id: client().client_id,
      redirect_uri: redirectUri,
      response_type: 'code',
      scope: scopes.join(' '),
      state,
      code_challenge: codeChallenge,
      code_challenge_method: 'S256',
      access_type: 'offline',
      // Always hands back a refresh token, also when connecting again.
      prompt: 'consent',
      include_granted_scopes: 'true',
    }).toString()
    return url.toString()
  },

  async exchangeCode({ code, codeVerifier, redirectUri }) {
    const token = await requestToken(TOKEN_URL, {
      ...client(),
      grant_type: 'authorization_code',
      code,
      code_verifier: codeVerifier,
      redirect_uri: redirectUri,
    })
    if (!token.refresh_token) throw new Error('Google sent no refresh token')
    return {
      providerUserId: idTokenSubject(token.id_token),
      refreshToken: token.refresh_token,
      scopes: (token.scope ?? '').split(' ').filter(Boolean),
    }
  },

  async busyBetween(account, from, to) {
    const body = await callApi<FreeBusy>(
      `${API}/freeBusy`,
      await accessToken(account),
      {
        method: 'POST',
        body: JSON.stringify({
          timeMin: from.toISOString(),
          timeMax: to.toISOString(),
          items: [{ id: 'primary' }],
        }),
      },
    )
    const primary = body?.calendars?.primary
    if (primary?.errors?.length)
      throw new Error(`Google free/busy failed: ${primary.errors[0].reason}`)
    return (primary?.busy ?? []).map(({ start, end }) => ({
      start: new Date(start).toISOString(),
      end: new Date(end).toISOString(),
    }))
  },

  async createEvent(account, event) {
    const body = await callApi<{ id: string }>(
      `${API}/calendars/primary/events?sendUpdates=all`,
      await accessToken(account),
      {
        method: 'POST',
        body: JSON.stringify({
          summary: event.title,
          location: event.location,
          start: { dateTime: event.start },
          end: { dateTime: event.end },
          attendees: event.guests.map((email) => ({ email })),
        }),
      },
    )
    if (!body?.id) throw new Error('Google sent no event id')
    return { id: body.id }
  },

  async cancelEvent(account, providerEventId) {
    await callApi(
      `${API}/calendars/primary/events/${encodeURIComponent(providerEventId)}?sendUpdates=all`,
      await accessToken(account),
      { method: 'DELETE' },
      [404, 410],
    )
  },
}
