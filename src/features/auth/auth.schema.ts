import { z } from 'zod'

const email = z
  .string()
  .trim()
  .min(1, 'Enter your email')
  .email('Enter a valid email')

// Same rule as the server: at least 8 characters, spaces kept.
const newPassword = z
  .string()
  .min(8, 'Use at least 8 characters')
  .refine(
    (value) => new TextEncoder().encode(value).length <= 72,
    'Use at most 72 characters',
  )

export const LoginSchema = z.object({
  email,
  password: z.string().min(1, 'Enter your password'),
  remember: z.boolean(),
})

export type LoginDto = z.infer<typeof LoginSchema>

export const RegisterSchema = z.object({
  name: z
    .string()
    .trim()
    .min(1, 'Enter your name')
    .max(80, 'Use at most 80 characters'),
  email,
  password: newPassword,
})

export type RegisterForm = z.infer<typeof RegisterSchema>

export interface RegisterDto extends RegisterForm {
  timeZone: string
}

export const ForgotPasswordSchema = z.object({ email })

export type ForgotPasswordDto = z.infer<typeof ForgotPasswordSchema>

export const ResetPasswordSchema = z
  .object({
    newPassword,
    confirmPassword: z.string().min(1, 'Enter your new password again'),
  })
  .refine((values) => values.newPassword === values.confirmPassword, {
    message: 'Passwords do not match.',
    path: ['confirmPassword'],
  })

export type ResetPasswordForm = z.infer<typeof ResetPasswordSchema>

export interface ResetPasswordDto {
  token: string
  newPassword: string
}

export const ChangePasswordSchema = z
  .object({
    currentPassword: z.string().min(1, 'Enter your current password'),
    newPassword,
    confirmPassword: z.string().min(1, 'Enter your new password again'),
  })
  .refine((values) => values.newPassword === values.confirmPassword, {
    message: 'Passwords do not match.',
    path: ['confirmPassword'],
  })

export type ChangePasswordForm = z.infer<typeof ChangePasswordSchema>

export type ChangePasswordDto = Omit<ChangePasswordForm, 'confirmPassword'>

export const DeleteAccountSchema = z.object({
  password: z.string().min(1, 'Enter your password'),
})

export type DeleteAccountDto = z.infer<typeof DeleteAccountSchema>

/** What one tab tells the others through localStorage. */
export const SessionChangeSchema = z.object({
  id: z.string(),
  reason: z.enum(['login', 'logout', 'expired']),
})

export type SessionChange = z.infer<typeof SessionChangeSchema>['reason']
