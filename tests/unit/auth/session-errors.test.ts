// @vitest-environment happy-dom
import { AxiosError } from 'axios'
import { describe, expect, it } from 'vitest'
import { isSessionTokenError } from '#/features/auth/auth.session'

function requestError(status: number, message: string) {
  const error = new AxiosError(message)
  error.response = {
    status,
    data: { message },
    statusText: '',
    headers: {},
    config: { headers: {} },
  } as AxiosError['response']
  return error
}

describe('session error classification', () => {
  it('recognizes missing or invalid authentication', () => {
    expect(
      isSessionTokenError(requestError(401, 'Missing or invalid token')),
    ).toBe(true)
    expect(
      isSessionTokenError(requestError(403, 'Invalid or expired token.')),
    ).toBe(true)
  })

  it.each([
    [403, 'Forbidden for this role'],
    [403, 'PASSWORD_CHANGE_REQUIRED'],
    [400, 'Invalid current password'],
    [500, 'Service unavailable'],
  ])('does not end the session for %s %s', (status, message) => {
    expect(isSessionTokenError(requestError(status, message))).toBe(false)
  })
})
