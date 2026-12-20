/** The provider no longer accepts the stored token; the connection is revoked. */
export class TokenRefusedError extends Error {
  constructor(message = 'The calendar provider refused the stored token.') {
    super(message)
  }
}

export type TokenAnswer = {
  access_token: string
  refresh_token?: string
  id_token?: string
  scope?: string
}

/** Posts a form to an OAuth token endpoint. `invalid_grant` means revoked. */
export async function requestToken(
  url: string,
  params: Record<string, string>,
): Promise<TokenAnswer> {
  const response = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams(params),
  })
  const body = (await response.json().catch(() => ({}))) as Partial<
    TokenAnswer & { error: string }
  >
  if (response.ok && body.access_token) return body as TokenAnswer
  if (body.error === 'invalid_grant') throw new TokenRefusedError()
  throw new Error(
    `Token request to ${new URL(url).host} failed: ${response.status} ${body.error ?? ''}`.trim(),
  )
}

/**
 * Calls a calendar API with a fresh access token. A 401 means the grant is
 * gone; statuses in `gone` (such as a 404 on delete) answer null.
 */
export async function callApi<T>(
  url: string,
  accessToken: string,
  init: RequestInit = {},
  gone: number[] = [],
): Promise<T | null> {
  const response = await fetch(url, {
    ...init,
    headers: {
      Authorization: `Bearer ${accessToken}`,
      'Content-Type': 'application/json',
      ...init.headers,
    },
  })
  if (response.status === 401) throw new TokenRefusedError()
  if (gone.includes(response.status) || response.status === 204) return null
  if (!response.ok)
    throw new Error(`${new URL(url).host} answered ${response.status}`)
  return (await response.json()) as T
}

/**
 * The account id in an OpenID id_token. The token came straight from the
 * provider's token endpoint over TLS, so its signature is not checked again.
 */
export function idTokenSubject(idToken: string | undefined): string {
  const payload = idToken?.split('.')[1]
  if (!payload) throw new Error('The provider sent no id_token')
  const { sub } = JSON.parse(
    Buffer.from(payload, 'base64url').toString('utf8'),
  ) as { sub?: string }
  if (!sub) throw new Error('The id_token has no subject')
  return sub
}
