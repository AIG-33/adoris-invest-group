'use client'

import { useEffect, useState } from 'react'

/** Must match HONEYPOT_FIELD in lib/rfq-spam.ts (server-only module). */
export const RFQ_HONEYPOT_FIELD = 'website'

/** Signed form-shown timestamp; null until loaded or if the request fails (the API still accepts the form). */
export function useRfqFormToken(): string | null {
  const [token, setToken] = useState<string | null>(null)
  useEffect(() => {
    let cancelled = false
    fetch('/api/rfq/token', { cache: 'no-store' })
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (!cancelled && typeof data?.token === 'string') setToken(data.token)
      })
      .catch(() => {})
    return () => {
      cancelled = true
    }
  }, [])
  return token
}

/** Reads the honeypot from the DOM, so bots that set input values directly are caught too. */
export function readRfqHoneypot(form: HTMLFormElement): string {
  const value = new FormData(form).get(RFQ_HONEYPOT_FIELD)
  return typeof value === 'string' ? value : ''
}

export function RfqHoneypot() {
  return (
    <div
      aria-hidden="true"
      style={{ position: 'absolute', left: '-10000px', top: 'auto', width: 1, height: 1, overflow: 'hidden' }}
    >
      <label>
        Website
        <input type="text" name={RFQ_HONEYPOT_FIELD} tabIndex={-1} autoComplete="off" defaultValue="" />
      </label>
    </div>
  )
}
