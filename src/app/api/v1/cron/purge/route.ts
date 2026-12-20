import { timingSafeEqual } from 'node:crypto'
import { env } from '#/lib/env'
import { HttpError, handle } from '#/server/http'
import { purgeOldRows } from '#/server/maintenance/purge'

// Vercel's daily cron calls this with `Authorization: Bearer <CRON_SECRET>`.
function requireCronSecret(request: Request) {
  if (!env.CRON_SECRET)
    throw new HttpError(503, 'cron_not_configured', 'CRON_SECRET is not set.')
  const sent = Buffer.from(request.headers.get('authorization') ?? '')
  const expected = Buffer.from(`Bearer ${env.CRON_SECRET}`)
  if (sent.length !== expected.length || !timingSafeEqual(sent, expected))
    throw new HttpError(401, 'unauthorized', 'Invalid or missing cron secret.')
}

export const GET = handle(async (request: Request) => {
  requireCronSecret(request)
  return Response.json({ purged: await purgeOldRows() })
})
