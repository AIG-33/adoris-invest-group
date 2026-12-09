import { createHash, createHmac, timingSafeEqual } from 'crypto'

/**
 * Spam guard for the public RFQ form (/api/rfq).
 *
 * Only a filled honeypot or a validly signed token submitted faster than
 * MIN_FILL_MS drops the request (silently). Everything else — including a
 * missing, forged or expired token — is still emailed, with an advisory score
 * in X-Adoris-Spam-Score so the RFQ admin can quarantine it.
 */

export const HONEYPOT_FIELD = 'website'
export const MIN_FILL_MS = 3_000
export const MAX_TOKEN_AGE_MS = 24 * 60 * 60 * 1000

function key(): string | null {
  const secret = process.env.RFQ_FORM_SECRET || process.env.NEXTAUTH_SECRET
  return secret ? createHash('sha256').update(`rfq-form-token:${secret}`).digest('hex') : null
}

function sign(payload: string, k: string): string {
  return createHmac('sha256', k).update(payload).digest('base64url')
}

export function issueFormToken(now = Date.now()): string | null {
  const k = key()
  if (!k) return null
  const ts = String(now)
  return `${ts}.${sign(ts, k)}`
}

export type TokenCheck =
  | { status: 'ok'; ageMs: number }
  | { status: 'too-fast'; ageMs: number }
  | { status: 'expired'; ageMs: number }
  | { status: 'missing' | 'invalid' }

export function checkFormToken(token: unknown, now = Date.now()): TokenCheck {
  if (typeof token !== 'string' || !token) return { status: 'missing' }
  const k = key()
  const [ts, mac] = token.split('.')
  if (!k || !ts || !mac || !/^\d{10,16}$/.test(ts)) return { status: 'invalid' }
  const expected = Buffer.from(sign(ts, k))
  const given = Buffer.from(mac)
  if (expected.length !== given.length || !timingSafeEqual(expected, given)) return { status: 'invalid' }
  const ageMs = now - Number(ts)
  if (ageMs < -60_000) return { status: 'invalid' }
  if (ageMs < MIN_FILL_MS) return { status: 'too-fast', ageMs }
  if (ageMs > MAX_TOKEN_AGE_MS) return { status: 'expired', ageMs }
  return { status: 'ok', ageMs }
}

const LATIN_WORD = /^[A-Za-z]+$/

/** Checks for the random-looking single words bots put in name/message. */
function gibberishSignals(value: string, field: 'name' | 'message'): [string, number][] {
  const words = value.trim().split(/\s+/).filter(Boolean)
  if (words.length !== 1) return []
  const word = words[0]
  const out: [string, number][] = []
  if (field === 'message' && word.length >= 5) out.push(['message-one-word', 1])
  if (!LATIN_WORD.test(word) || word.length < 5) return out

  const inner = word.slice(1)
  const lowerToUpper = (word.match(/[a-z](?=[A-Z])/g) || []).length
  const innerUpper = (inner.match(/[A-Z]/g) || []).length
  const isAllCaps = word === word.toUpperCase()
  if (!isAllCaps && lowerToUpper >= 2 && innerUpper >= 3) out.push([`${field}-mixed-case`, 3])

  const vowels = (word.match(/[aeiouy]/gi) || []).length
  if (vowels / word.length < 0.25) out.push([`${field}-few-vowels`, 2])
  if (/[bcdfghjklmnpqrstvwxz]{5,}/i.test(word)) out.push([`${field}-consonant-run`, 1])
  return out
}

export interface SpamInput {
  name: string
  email: string
  message: string
  quantity: number
  token: TokenCheck
}

export interface SpamScore {
  score: number
  signals: string[]
}

export function scoreRfq({ name, email, message, quantity, token }: SpamInput): SpamScore {
  const hits: [string, number][] = [
    ...gibberishSignals(name, 'name'),
    ...gibberishSignals(message, 'message'),
  ]

  const [local = '', domain = ''] = email.toLowerCase().split('@')
  if ((domain === 'gmail.com' || domain === 'googlemail.com') && (local.match(/\./g) || []).length >= 2) {
    hits.push(['dotted-gmail', 2])
  }

  const meaningfulMessage = message.trim().split(/\s+/).filter(Boolean).length >= 3
  if (quantity > 20 && !meaningfulMessage) hits.push(['high-qty-no-context', 1])

  if (token.status === 'missing') hits.push(['token-missing', 2])
  else if (token.status === 'invalid') hits.push(['token-invalid', 2])
  else if (token.status === 'expired') hits.push(['token-expired', 1])

  return {
    score: hits.reduce((sum, [, points]) => sum + points, 0),
    signals: hits.map(([signal]) => signal),
  }
}
