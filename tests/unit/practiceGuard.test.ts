import { AxiosHeaders } from 'axios'
import { describe, expect, it } from 'vitest'
import {
  PRACTICE_MESSAGE,
  isPracticeRefusal,
  isPracticeWrite,
  practiceRefusal,
} from '#/features/practice/practice.guard'

describe('isPracticeWrite', () => {
  it.each(['post', 'put', 'patch', 'delete', 'POST'])(
    'refuses a %s',
    (method) => {
      expect(isPracticeWrite({ method, url: '/v1/schedule' })).toBe(true)
    },
  )

  it.each(['get', 'GET', 'head', 'options', undefined])(
    'lets a %s through',
    (method) => {
      expect(isPracticeWrite({ method, url: '/v1/schedule' })).toBe(false)
    },
  )

  it('keeps the session alive: refresh and sign-out go through', () => {
    for (const url of ['/v1/auth/refresh', '/v1/auth/logout'])
      expect(isPracticeWrite({ method: 'post', url })).toBe(false)
  })

  it('stops every write to the account itself', () => {
    for (const route of ['change-password', 'logout-all', 'delete-account'])
      expect(
        isPracticeWrite({ method: 'post', url: `/v1/auth/${route}` }),
      ).toBe(true)
  })
})

describe('practiceRefusal', () => {
  it('reads as a refusal with the message the screens show', () => {
    const error = practiceRefusal({
      method: 'post',
      url: '/v1/schedule',
      headers: new AxiosHeaders(),
    })
    expect(isPracticeRefusal(error)).toBe(true)
    expect(error.response?.data).toMatchObject({ message: PRACTICE_MESSAGE })
  })

  it('is not mistaken for another failure', () => {
    expect(isPracticeRefusal(new Error('Network Error'))).toBe(false)
  })
})
