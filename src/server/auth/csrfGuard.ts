import { HttpError } from '#/server/http'

/** An origin as scheme://host[:port] in lower case, or null. */
export const normalizeOrigin = (value: unknown): string | null => {
  if (!value) return null
  try {
    const url = new URL(String(value))
    return `${url.protocol}//${url.host}`.toLowerCase()
  } catch {
    return null
  }
}

/**
 * CSRF on the cookie routes: the request needs the app's own
 * Origin and an X-Requested-With header. A cross-site form cannot set the
 * header, and a cross-site fetch that does is refused by the browser.
 */
export const cookieRouteAllowed = (
  headers: { origin: string | null; requestedWith: string | null },
  appUrl: string,
) => {
  const origin = normalizeOrigin(headers.origin)
  return Boolean(
    origin &&
    origin === normalizeOrigin(appUrl) &&
    headers.requestedWith?.trim(),
  )
}

export const assertCookieRoute = (request: Request, appUrl: string) => {
  const ok = cookieRouteAllowed(
    {
      origin: request.headers.get('origin'),
      requestedWith: request.headers.get('x-requested-with'),
    },
    appUrl,
  )
  if (!ok)
    throw new HttpError(
      403,
      'CSRF_CHECK_FAILED',
      'This request must come from CoCalendar.',
    )
}
