import {
  DeleteAccountSchema,
  deleteAccount,
} from '#/server/auth/accountDeletion'
import { requireUser } from '#/server/auth/requireUser'
import { cookieRoute } from '#/server/auth/routeHelpers'
import { clearRefreshCookie } from '#/server/auth/sessions'
import { handle, readBody } from '#/server/http'

export const POST = handle(async (request: Request) => {
  cookieRoute(request)
  const { userId } = await requireUser(request)
  const { password } = await readBody(request, DeleteAccountSchema)
  await deleteAccount(userId, password)
  const headers = new Headers()
  clearRefreshCookie(headers)
  return Response.json({ message: 'Your account was deleted.' }, { headers })
})
