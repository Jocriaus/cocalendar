import { createCipheriv, createDecipheriv, randomBytes } from 'node:crypto'
import { env } from '#/lib/env'

const ALGORITHM = 'aes-256-gcm'
const VERSION = 'v1'

const keyFromEnv = () => Buffer.from(env.TOKEN_ENC_KEY, 'base64')

/**
 * Seals text with AES-256-GCM under TOKEN_ENC_KEY: `v1.iv.tag.data`, each
 * part base64url. A leaked database alone cannot open it.
 */
export function sealText(plain: string, key = keyFromEnv()): string {
  const iv = randomBytes(12)
  const cipher = createCipheriv(ALGORITHM, key, iv)
  const data = Buffer.concat([cipher.update(plain, 'utf8'), cipher.final()])
  return [VERSION, iv, cipher.getAuthTag(), data]
    .map((part) =>
      typeof part === 'string' ? part : part.toString('base64url'),
    )
    .join('.')
}

/** Opens what sealText made. Throws if it was changed or the key differs. */
export function openText(sealed: string, key = keyFromEnv()): string {
  const [version, iv, tag, data] = sealed.split('.')
  if (version !== VERSION || !iv || !tag || data === undefined)
    throw new Error('Not a sealed value')
  const decipher = createDecipheriv(
    ALGORITHM,
    key,
    Buffer.from(iv, 'base64url'),
  )
  decipher.setAuthTag(Buffer.from(tag, 'base64url'))
  return Buffer.concat([
    decipher.update(Buffer.from(data, 'base64url')),
    decipher.final(),
  ]).toString('utf8')
}
