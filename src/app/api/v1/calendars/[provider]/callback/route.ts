import { env } from '#/lib/env'
import {
  clearOauthCookie,
  finishConnect,
  readOauthCookie,
} from '#/server/calendar/oauth'
import { isProviderName } from '#/server/calendar/provider'
import { HttpError } from '#/server/http'

type Context = RouteContext<'/api/v1/calendars/[provider]/callback'>

const backToSettings = (query: Record<string, string>) =>
  new Response(null, {
    status: 303,
    headers: {
      Location: `${env.APP_URL}/settings?${new URLSearchParams(query)}`,
      'Set-Cookie': clearOauthCookie(),
      'Cache-Control': 'no-store',
    },
  })

// The provider sends the person back here. There is no access token on a
// redirect: the sealed cookie from the connect step says who started it.
// Every outcome goes back to Settings, which shows what happened.
export async function GET(request: Request, { params }: Context) {
  const { provider } = await params
  if (!isProviderName(provider))
    return backToSettings({ calendar_error: 'not_found' })
  try {
    await finishConnect(
      provider,
      readOauthCookie(request),
      new URL(request.url).searchParams,
    )
    return backToSettings({ connected: provider })
  } catch (error) {
    if (!(error instanceof HttpError)) console.error(error)
    return backToSettings({
      calendar: provider,
      calendar_error: error instanceof HttpError ? error.code : 'server_error',
    })
  }
}
