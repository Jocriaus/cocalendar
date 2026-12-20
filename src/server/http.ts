import { unstable_rethrow } from 'next/navigation'
import { ZodError } from 'zod'
import type { ZodType, ZodTypeDef } from 'zod'

/** An error a route answers with: status, a stable code and a message. */
export class HttpError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    message?: string,
    readonly details: Record<string, unknown> = {},
  ) {
    super(message ?? code)
  }
}

export const errorBody = (
  status: number,
  code: string,
  message: string,
  details = {},
) => ({
  status,
  code,
  message,
  ...details,
})

/** Wraps a route handler so thrown HttpErrors and validation errors become JSON. */
export function handle<Args extends unknown[]>(
  fn: (...args: Args) => Promise<Response>,
) {
  return async (...args: Args): Promise<Response> => {
    try {
      return await fn(...args)
    } catch (error) {
      // Next signals a request-time read during prerendering by throwing.
      // Caught here it would be saved as a static 500.
      unstable_rethrow(error)
      if (error instanceof HttpError)
        return Response.json(
          errorBody(error.status, error.code, error.message, error.details),
          { status: error.status },
        )
      if (error instanceof ZodError) {
        const first = error.issues[0]
        return Response.json(
          errorBody(
            422,
            'validation_failed',
            first?.message ?? 'Check the form.',
            {
              errors: error.issues.map((i) => ({
                path: i.path.join('.'),
                message: i.message,
              })),
            },
          ),
          { status: 422 },
        )
      }
      console.error(error)
      return Response.json(
        errorBody(500, 'server_error', 'Something went wrong. Try again.'),
        { status: 500 },
      )
    }
  }
}

/** The request's JSON body checked against a schema. */
export async function readBody<T>(
  request: Request,
  schema: ZodType<T, ZodTypeDef, unknown>,
): Promise<T> {
  let raw: unknown
  try {
    raw = await request.json()
  } catch {
    throw new HttpError(
      400,
      'invalid_json',
      'The request body is not valid JSON.',
    )
  }
  return schema.parse(raw)
}

/** The caller's address: the first hop of x-forwarded-for on Vercel. */
export function clientIp(request: Request): string {
  const forwarded = request.headers.get('x-forwarded-for')
  return (
    forwarded?.split(',')[0]?.trim() ||
    request.headers.get('x-real-ip') ||
    'local'
  )
}
