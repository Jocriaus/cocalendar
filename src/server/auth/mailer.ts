import { mkdir, writeFile } from 'node:fs/promises'
import path from 'node:path'
import nodemailer from 'nodemailer'
import { env } from '#/lib/env'

export type Mail = { to: string; subject: string; text: string; html?: string }

export class MailNotConfiguredError extends Error {
  constructor() {
    super('Email is not set up yet.')
  }
}

export const MAIL_DIR = path.join(process.cwd(), '.tmp', 'mail')

export const canSendMail = () =>
  Boolean(env.SMTP_HOST) || env.NODE_ENV !== 'production'

/**
 * Sends through SMTP when SMTP_HOST is set. Outside production without it,
 * writes the message to .tmp/mail/ so tests and local runs can read the link.
 */
export async function sendMail(mail: Mail): Promise<void> {
  if (env.SMTP_HOST) {
    const transport = nodemailer.createTransport({
      host: env.SMTP_HOST,
      port: env.SMTP_PORT ?? 587,
      secure: (env.SMTP_PORT ?? 587) === 465,
      auth: env.SMTP_USER
        ? { user: env.SMTP_USER, pass: env.SMTP_PASS }
        : undefined,
    })
    await transport.sendMail({ from: env.MAIL_FROM ?? env.SMTP_USER, ...mail })
    return
  }
  if (env.NODE_ENV === 'production') throw new MailNotConfiguredError()

  await mkdir(MAIL_DIR, { recursive: true })
  const stamp = new Date().toISOString().replace(/[:.]/g, '-')
  const safeTo = mail.to.replace(/[^a-z0-9@._-]/gi, '_')
  await writeFile(
    path.join(MAIL_DIR, `${stamp}-${safeTo}.json`),
    JSON.stringify(mail, null, 2),
  )
}
