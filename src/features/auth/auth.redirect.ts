const URL_PLACEHOLDER = 'https://cocalendar.local'
const LANDING_PATH = '/groups'

/**
 * A same-site path to return to after signing in, or the landing page. Only
 * plain paths pass, so a crafted `?redirect=` cannot send anyone off-site.
 */
export function getSessionReturnUrl(value: string | null) {
  if (!value || !value.startsWith('/') || value.startsWith('//'))
    return LANDING_PATH

  try {
    const decoded = decodeURIComponent(value)

    if (
      decoded.includes('\\') ||
      decoded.startsWith('//') ||
      Array.from(decoded).some(
        (character) =>
          character.charCodeAt(0) < 32 || character.charCodeAt(0) === 127,
      )
    ) {
      return LANDING_PATH
    }

    const url = new URL(decoded, URL_PLACEHOLDER)

    if (
      url.origin !== URL_PLACEHOLDER ||
      url.pathname === '/' ||
      /^\/(login|register|forgot-password|reset-password)(?:\/|$)/i.test(
        url.pathname,
      )
    ) {
      return LANDING_PATH
    }

    const original = new URL(value, URL_PLACEHOLDER)

    return original.pathname + original.search + original.hash
  } catch {
    return LANDING_PATH
  }
}

export function getSessionLoginUrl(
  location: { pathname: string; search: string },
  cause: 'logout' | 'expired' | null,
) {
  if (cause === 'logout') return '/login'

  const destination = getSessionReturnUrl(location.pathname + location.search)

  return `/login?redirect=${encodeURIComponent(destination)}`
}
