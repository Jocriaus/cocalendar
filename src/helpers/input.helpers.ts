const ALLOWED_KEYS = new Set([
  'Backspace',
  'Delete',
  'Tab',
  'Escape',
  'Enter',
  'ArrowLeft',
  'ArrowRight',
])

export function isAllowedInputKey(key: string, ctrlOrMeta: boolean): boolean {
  if (ctrlOrMeta) return true
  if (ALLOWED_KEYS.has(key)) return true
  return /^[0-9.]$/.test(key)
}

/**
 * The placeholder an Input shows when its caller sets none, picked from what
 * the field accepts. Any placeholder the caller passes, even '', wins.
 */
export function defaultPlaceholder({
  type,
  numbersOnly,
  asGrade,
  label,
}: {
  type?: string
  numbersOnly?: boolean
  asGrade?: boolean
  label?: unknown
}): string | undefined {
  if (asGrade) return 'e.g. 1.25'
  if (numbersOnly || type === 'number') return '0'
  if (type === 'email') return 'email@example.com'
  if (type === 'password') return '**************'
  if (type === 'tel') return 'e.g. 09XXXXXXXXX'
  if (type === 'url') return 'https://'
  if (type === 'search') return 'Search'

  // Labels can be elements; only plain text can be reused here.
  if (typeof label !== 'string' || !label.trim()) return undefined
  if (/\(optional\)/i.test(label)) return 'Optional'
  const text = label.trim()
  // Keep acronyms such as "OR number" as written; lowercase the rest.
  const lead = /^[A-Z]{2}/.test(text)
    ? text
    : text.charAt(0).toLowerCase() + text.slice(1)
  return `Enter ${lead}`
}

export function shouldBlockGradeDot(
  key: string,
  currentValue: string,
): boolean {
  return key === '.' && currentValue.includes('.')
}

export function cleanGradeValue(value: string): string {
  const parts = value.replace(/[^0-9.]/g, '').split('.')
  const integerPart = parts[0] === '100' ? '100' : (parts[0] || '').slice(0, 2)
  if (parts.length > 1) {
    const decimalPart = parts.slice(1).join('').slice(0, 2)
    return `${integerPart}.${decimalPart}`
  }
  return integerPart
}

export function cleanNumbersOnlyValue(value: string): string {
  return value.replace(/[^0-9.]/g, '')
}
