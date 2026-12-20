import { AxiosError } from 'axios'
import type { InternalAxiosRequestConfig } from 'axios'

export const PRACTICE_MESSAGE = 'Practice mode: nothing was saved.'
const PRACTICE_CODE = 'PRACTICE_MODE'

const READS = ['get', 'head', 'options']

// The session's own upkeep: without refresh a long practice would sign the
// person out, and signing out ends the practice anyway. Every other route
// under /auth/ changes the account (password, devices, deletion) and stops.
const SESSION_UPKEEP = /\/auth\/(refresh|logout)(?:[/?]|$)/

/** Whether a request would change something. In practice mode these never leave the browser. */
export function isPracticeWrite({
  method,
  url,
}: {
  method?: string
  url?: string
}) {
  if (READS.includes((method ?? 'get').toLowerCase())) return false
  return !SESSION_UPKEEP.test(url ?? '')
}

/**
 * The refusal a blocked write gets in place of an answer. It is shaped like
 * an API refusal, so every screen shows its message the way it shows any
 * other, with no request made.
 */
export function practiceRefusal(config: InternalAxiosRequestConfig) {
  return new AxiosError(PRACTICE_MESSAGE, PRACTICE_CODE, config, undefined, {
    status: 409,
    statusText: 'Practice mode',
    headers: {},
    config,
    data: { status: 409, code: PRACTICE_CODE, message: PRACTICE_MESSAGE },
  })
}

export const isPracticeRefusal = (error: unknown) =>
  error instanceof AxiosError && error.code === PRACTICE_CODE
