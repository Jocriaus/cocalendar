import { z } from 'zod'

// Server-only settings, checked once when this module is first imported.
// A setting becomes required in the phase that first uses it.
const MIN_SECRET_LENGTH = 32

const secret = (name: string) =>
  z
    .string({ required_error: `${name} is required` })
    .trim()
    .min(
      MIN_SECRET_LENGTH,
      `${name} must be at least ${MIN_SECRET_LENGTH} characters`,
    )

const optional = z
  .string()
  .trim()
  .optional()
  .transform((value) => (value ? value : undefined))

// 32 random bytes in base64, as `openssl rand -base64 32` prints them.
const encryptionKey = z
  .string({ required_error: 'TOKEN_ENC_KEY is required' })
  .trim()
  .refine(
    (value) => Buffer.from(value, 'base64').length === 32,
    'TOKEN_ENC_KEY must be 32 bytes in base64, such as `openssl rand -base64 32` prints',
  )

// Each calendar provider is set up with both of its values or neither. One
// without them is shown as not available yet.
const PROVIDER_PAIRS = [
  ['GOOGLE_CLIENT_ID', 'GOOGLE_CLIENT_SECRET'],
  ['MICROSOFT_CLIENT_ID', 'MICROSOFT_CLIENT_SECRET'],
] as const

const schema = z
  .object({
    NODE_ENV: z
      .enum(['development', 'production', 'test'])
      .default('development'),
    TURSO_DATABASE_URL: z
      .string({ required_error: 'TURSO_DATABASE_URL is required' })
      .trim()
      .min(1, 'TURSO_DATABASE_URL is required'),
    TURSO_AUTH_TOKEN: optional,
    APP_URL: z
      .string({ required_error: 'APP_URL is required' })
      .trim()
      .url('APP_URL must be a full address, such as http://localhost:3000')
      .transform((value) => value.replace(/\/+$/, '')),
    JWT_SECRET: secret('JWT_SECRET'),
    REFRESH_TOKEN_PEPPER: secret('REFRESH_TOKEN_PEPPER'),
    TOKEN_ENC_KEY: encryptionKey,
    GOOGLE_CLIENT_ID: optional,
    GOOGLE_CLIENT_SECRET: optional,
    MICROSOFT_CLIENT_ID: optional,
    MICROSOFT_CLIENT_SECRET: optional,
    CALENDAR_PROVIDER: z.enum(['real', 'fake']).default('real'),
    // Vercel sends it as a bearer token with the daily purge. Without it the
    // purge route refuses every call.
    CRON_SECRET: optional.refine(
      (value) => !value || value.length >= MIN_SECRET_LENGTH,
      `CRON_SECRET must be at least ${MIN_SECRET_LENGTH} characters`,
    ),
    SMTP_HOST: optional,
    SMTP_PORT: z.coerce.number().int().positive().optional(),
    SMTP_USER: optional,
    SMTP_PASS: optional,
    MAIL_FROM: optional,
  })
  .superRefine((value, ctx) => {
    if (value.NODE_ENV === 'production' && value.CALENDAR_PROVIDER === 'fake') {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['CALENDAR_PROVIDER'],
        message: 'CALENDAR_PROVIDER=fake is not allowed in production',
      })
    }
    for (const [id, secret] of PROVIDER_PAIRS)
      if (Boolean(value[id]) !== Boolean(value[secret]))
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: [value[id] ? secret : id],
          message: `Set ${id} and ${secret} together`,
        })
  })

export type Env = z.infer<typeof schema>

// Pure, so tests can check the rules against any object.
export function parseEnv(source: Record<string, string | undefined>): Env {
  const result = schema.safeParse(source)
  if (result.success) return result.data
  const problems = result.error.issues.map((issue) => issue.message)
  throw new Error(`Invalid environment: ${problems.join('; ')}`)
}

export const env = parseEnv(process.env)
