import { describe, expect, test } from 'vitest'
import { cookieRouteAllowed } from '#/server/auth/csrfGuard'

const APP = 'http://localhost:3000'

describe('csrf guard', () => {
  test('needs the app origin and X-Requested-With', () => {
    expect(
      cookieRouteAllowed({ origin: APP, requestedWith: 'XMLHttpRequest' }, APP),
    ).toBe(true)
    expect(cookieRouteAllowed({ origin: APP, requestedWith: null }, APP)).toBe(
      false,
    )
    expect(
      cookieRouteAllowed(
        { origin: null, requestedWith: 'XMLHttpRequest' },
        APP,
      ),
    ).toBe(false)
    expect(
      cookieRouteAllowed(
        { origin: 'https://evil.example', requestedWith: 'XMLHttpRequest' },
        APP,
      ),
    ).toBe(false)
  })
})
