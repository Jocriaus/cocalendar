import axios from 'axios'
import type { AxiosError } from 'axios'
import { ZodError } from 'zod'

export const CONNECTION_MESSAGES = {
  timeout:
    'The server took too long to respond. Check your connection and try again.',
  offline: "You're offline. Reconnect to the internet and try again.",
  unreachable:
    "Can't reach the server right now. Check your connection, or try again in a moment.",
  canceled: 'The request was interrupted. Please try again.',
} as const

export const FORBIDDEN_MESSAGE = "You don't have access to do that."

/**
 * Plain-language text for a request that never reached the API or got no
 * answer in time, in place of axios's "Network Error" or
 * "timeout of 150000ms exceeded". Null for anything else.
 */
function connectionMessage(error: AxiosError): string | null {
  if (error.code === 'ECONNABORTED' || error.code === 'ETIMEDOUT')
    return CONNECTION_MESSAGES.timeout
  if (error.code === 'ERR_CANCELED') return CONNECTION_MESSAGES.canceled
  if (!error.response && error.code === 'ERR_NETWORK')
    return navigator.onLine
      ? CONNECTION_MESSAGES.unreachable
      : CONNECTION_MESSAGES.offline
  return null
}

/** At most this many field errors are spelled out; the rest are counted. */
const MAX_FIELD_ERRORS = 3

/** "academic_term_id" or "items.0.start_time" to "Academic term" / "Start time". */
function fieldLabel(field: string): string {
  const name =
    field
      .split(/[.[\]]/)
      .filter((part) => part && !/^\d+$/.test(part))
      .at(-1) ?? ''
  const words = name
    .replace(/_id$/, '')
    .replace(/([a-z])([A-Z])/g, '$1 $2')
    .replace(/[_-]+/g, ' ')
    .trim()
    .toLowerCase()
  return words ? words.charAt(0).toUpperCase() + words.slice(1) : ''
}

/** "Start time: Required", unless the message already names the field. */
function fieldMessage(field: string, message: string): string {
  const text = message.trim().replace(/\.$/, '')
  const label = fieldLabel(field)
  if (!label) return text
  // Whole words only: a field named "d" is not named by "Required".
  const words = (value: string) =>
    ` ${value
      .toLowerCase()
      .split(/[^a-z0-9]+/)
      .filter(Boolean)
      .join(' ')} `
  if (words(text).includes(words(label))) return text
  return `${label}: ${text}`
}

function joinFieldMessages(messages: string[]): string | null {
  const unique = [...new Set(messages.filter(Boolean))]
  if (!unique.length) return null
  const shown = unique.slice(0, MAX_FIELD_ERRORS).join('. ')
  const rest = unique.length - MAX_FIELD_ERRORS
  return rest > 0 ? `${shown}. And ${rest} more.` : `${shown}.`
}

/**
 * The field errors behind a validation failure, from the API's
 * `errors: [{ field, message }]` (or a `{ field: message | message[] }` map).
 */
function apiFieldErrors(errors: unknown): string | null {
  if (Array.isArray(errors)) {
    return joinFieldMessages(
      errors.map((entry) => {
        if (typeof entry === 'string') return entry.trim()
        if (entry && typeof entry === 'object') {
          const { field, path, message } = entry as Record<string, unknown>
          if (typeof message !== 'string' || !message.trim()) return ''
          const name =
            typeof field === 'string'
              ? field
              : Array.isArray(path)
                ? path.join('.')
                : ''
          return fieldMessage(name, message)
        }
        return ''
      }),
    )
  }
  if (errors && typeof errors === 'object') {
    return joinFieldMessages(
      Object.entries(errors as Record<string, unknown>).flatMap(
        ([field, value]) =>
          (Array.isArray(value) ? value : [value])
            .filter((text): text is string => typeof text === 'string')
            .map((text) => fieldMessage(field, text)),
      ),
    )
  }
  return null
}

/** A Zod parse failure thrown in the client, spelled out per field. */
function zodFieldErrors(error: ZodError): string {
  return (
    joinFieldMessages(
      error.issues.map((issue) =>
        fieldMessage(issue.path.join('.'), issue.message),
      ),
    ) ?? 'Some fields are not valid.'
  )
}

export function isPageRequestError(error: unknown): boolean {
  return (
    axios.isAxiosError(error) &&
    (error.response?.status === 400 || error.response?.status === 420)
  )
}

/**
 * The message to show for a failed request. A validation failure shows what
 * is wrong with each field instead of the generic "Validation error".
 */
export function getAxiosErrorMessage(error: unknown): string {
  if (error instanceof ZodError) return zodFieldErrors(error)
  if (axios.isAxiosError(error)) {
    const data = error.response?.data
    const forbidden = error.response?.status === 403
    // A 403 with a text body is usually the proxy's HTML block page, which
    // means nothing to the user, so it falls through to the access message.
    if (typeof data === 'string' && data.trim() && !forbidden) {
      return data
    }
    if (data && typeof data === 'object') {
      const fieldErrors = apiFieldErrors(
        (data as Record<string, unknown>).errors,
      )
      if (fieldErrors) return fieldErrors
      const msg =
        (data as Record<string, unknown>).message ||
        (data as Record<string, unknown>).error
      if (typeof msg === 'string' && msg.trim()) {
        return msg
      }
    }
    // Only when the API said nothing itself: its own message always wins.
    if (forbidden) return FORBIDDEN_MESSAGE
    const connection = connectionMessage(error)
    if (connection) return connection
    if (error.message) {
      return error.message
    }
  }
  if (error instanceof Error) {
    return error.message
  }
  if (typeof error === 'string') {
    return error
  }
  return 'An unexpected error occurred'
}

export function normalizeErrorMessage(message: unknown): string {
  if (typeof message !== 'string' || !message.trim()) {
    return 'An unexpected error occurred'
  }
  const trimmed = message.trim()
  return trimmed.charAt(0).toUpperCase() + trimmed.slice(1)
}
