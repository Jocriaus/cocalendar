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
    TOKEN_ENC_KEY: optional,
    GOOGLE_CLIENT_ID: optional,
    GOOGLE_CLIENT_SECRET: optional,
    MICROSOFT_CLIENT_ID: optional,
    MICROSOFT_CLIENT_SECRET: optional,
    CALENDAR_PROVIDER: z.enum(['real', 'fake']).default('real'),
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
