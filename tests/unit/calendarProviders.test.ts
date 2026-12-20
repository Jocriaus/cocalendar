import { afterEach, describe, expect, it, vi } from 'vitest'
import { google } from '#/server/calendar/google'
import { TokenRefusedError } from '#/server/calendar/http'
import { microsoft } from '#/server/calendar/microsoft'
import type { CalendarAccount } from '#/server/calendar/provider'
import { openText, sealText } from '#/server/calendar/tokenCrypto'

const FROM = new Date('2026-12-21T00:00:00Z')
const TO = new Date('2026-12-28T00:00:00Z')

const account = (
  provider: CalendarAccount['provider'],
  saveRefreshToken = vi.fn(async () => undefined),
): CalendarAccount => ({
  id: 1,
  provider,
  providerUserId: 'someone',
  refreshToken: 'stored-refresh-token',
  scopes: [],
  saveRefreshToken,
})

/** Answers fetch calls in order with recorded bodies, keeping the requests. */
function recordedFetch(...answers: Array<{ status?: number; body: unknown }>) {
  const calls: Array<{ url: string; init?: RequestInit }> = []
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url: string | URL, init?: RequestInit) => {
      calls.push({ url: String(url), init })
      const answer = answers.shift()
      if (!answer) throw new Error(`Unexpected request to ${url}`)
      return new Response(JSON.stringify(answer.body), {
        status: answer.status ?? 200,
        headers: { 'Content-Type': 'application/json' },
      })
    }),
  )
  return calls
}

afterEach(() => {
  vi.unstubAllGlobals()
})

describe('Google', () => {
  it('reads busy times from free/busy as UTC blocks', async () => {
    const calls = recordedFetch(
      { body: { access_token: 'access' } },
      {
        body: {
          calendars: {
            primary: {
              busy: [
                {
                  start: '2026-12-24T10:00:00+08:00',
                  end: '2026-12-24T11:30:00+08:00',
                },
              ],
            },
          },
        },
      },
    )
    const blocks = await google.busyBetween(account('google'), FROM, TO)
    expect(blocks).toEqual([
      { start: '2026-12-24T02:00:00.000Z', end: '2026-12-24T03:30:00.000Z' },
    ])
    expect(calls[1].url).toBe('https://www.googleapis.com/calendar/v3/freeBusy')
    expect(JSON.parse(String(calls[1].init?.body))).toEqual({
      timeMin: FROM.toISOString(),
      timeMax: TO.toISOString(),
      items: [{ id: 'primary' }],
    })
  })

  it('treats a refused refresh token as revoked', async () => {
    recordedFetch({ status: 400, body: { error: 'invalid_grant' } })
    await expect(
      google.busyBetween(account('google'), FROM, TO),
    ).rejects.toBeInstanceOf(TokenRefusedError)
  })

  it('asks for the write scope only when events are added', () => {
    expect(google.scopes(false)).not.toContain(
      'https://www.googleapis.com/auth/calendar.events.owned',
    )
    expect(google.scopes(true)).toContain(
      'https://www.googleapis.com/auth/calendar.events.owned',
    )
  })
})

describe('Microsoft', () => {
  it('reads every page of the calendar view as the same UTC blocks', async () => {
    const save = vi.fn(async () => undefined)
    const calls = recordedFetch(
      { body: { access_token: 'access', refresh_token: 'rotated' } },
      {
        body: {
          value: [
            {
              start: { dateTime: '2026-12-24T02:00:00.0000000' },
              end: { dateTime: '2026-12-24T03:30:00.0000000' },
              showAs: 'busy',
            },
            {
              start: { dateTime: '2026-12-24T05:00:00.0000000' },
              end: { dateTime: '2026-12-24T06:00:00.0000000' },
              showAs: 'free',
            },
          ],
          '@odata.nextLink': 'https://graph.microsoft.com/v1.0/next-page',
        },
      },
      {
        body: {
          value: [
            {
              start: { dateTime: '2026-12-25T01:00:00.0000000' },
              end: { dateTime: '2026-12-25T02:00:00.0000000' },
              showAs: 'tentative',
              isCancelled: true,
            },
          ],
        },
      },
    )
    const blocks = await microsoft.busyBetween(
      account('microsoft', save),
      FROM,
      TO,
    )
    expect(blocks).toEqual([
      { start: '2026-12-24T02:00:00.000Z', end: '2026-12-24T03:30:00.000Z' },
    ])
    // Microsoft rotates refresh tokens; the new one is kept.
    expect(save).toHaveBeenCalledWith('rotated')
    // Titles are never asked for.
    const view = new URL(calls[1].url)
    expect(view.searchParams.get('$select')).toBe(
      'start,end,showAs,isCancelled',
    )
    expect(calls[2].url).toBe('https://graph.microsoft.com/v1.0/next-page')
  })

  it('treats a 401 from Graph as revoked', async () => {
    recordedFetch(
      { body: { access_token: 'access' } },
      { status: 401, body: { error: { code: 'InvalidAuthenticationToken' } } },
    )
    await expect(
      microsoft.busyBetween(account('microsoft'), FROM, TO),
    ).rejects.toBeInstanceOf(TokenRefusedError)
  })
})

describe('token encryption', () => {
  it('opens what it sealed and keeps the plain token out', () => {
    const sealed = sealText('a-refresh-token')
    expect(sealed).not.toContain('a-refresh-token')
    expect(openText(sealed)).toBe('a-refresh-token')
    expect(sealText('a-refresh-token')).not.toBe(sealed)
  })

  it('refuses a changed value or another key', () => {
    const sealed = sealText('a-refresh-token')
    const [version, iv, tag, data] = sealed.split('.')
    const flipped = `${data[0] === 'A' ? 'B' : 'A'}${data.slice(1)}`
    expect(() => openText([version, iv, tag, flipped].join('.'))).toThrow()
    expect(() => openText(sealed, Buffer.alloc(32, 9))).toThrow()
  })
})
