import bcrypt from 'bcryptjs'
import { z } from 'zod'

const COST = 12
export const MIN_PASSWORD_LENGTH = 8
// bcrypt reads only the first 72 bytes; longer passwords are refused.
const MAX_PASSWORD_BYTES = 72

// Whitespace is kept: a password is exactly what was typed.
export const passwordSchema = z
  .string({ required_error: 'Enter a password' })
  .min(MIN_PASSWORD_LENGTH, `Use at least ${MIN_PASSWORD_LENGTH} characters`)
  .refine((value) => Buffer.byteLength(value) <= MAX_PASSWORD_BYTES, {
    message: 'Use at most 72 characters',
  })

export const hashPassword = (password: string) => bcrypt.hash(password, COST)

export const verifyPassword = (password: string, hash: string) =>
  bcrypt.compare(password, hash)
