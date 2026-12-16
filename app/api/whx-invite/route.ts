import { NextResponse } from 'next/server'
import { sendExhibitionVisitorEmail } from '@/lib/email'

export const dynamic = 'force-dynamic'

const RECIPIENT = 'info@ivdgroup.eu'
const EVENT = 'WHX Dubai 2027'
const STAND = 'S1.J77'

/** Sites that show the WHX popup; the supplier portal loads the script from adorisgroup.com. */
const ALLOWED_HOSTS = new Set([
  'adorisgroup.com',
  'ivdgroup.eu',
  'shop.samplify.org',
  'ivd.by',
  'suppliers.adorisgroup.com',
])

function allowedOrigin(origin: string | null): string | null {
  if (!origin) return null
  try {
    const host = new URL(origin).hostname.replace(/^www\./, '')
    return ALLOWED_HOSTS.has(host) ? origin : null
  } catch {
    return null
  }
}

function cors(origin: string | null): Record<string, string> {
  const allowed = allowedOrigin(origin)
  return allowed
    ? {
        'Access-Control-Allow-Origin': allowed,
        'Access-Control-Allow-Methods': 'POST, OPTIONS',
        'Access-Control-Allow-Headers': 'Content-Type, Accept',
        Vary: 'Origin',
      }
    : { Vary: 'Origin' }
}

function text(value: unknown, max: number): string {
  return String(value ?? '').replace(/\s+/g, ' ').trim().slice(0, max)
}

export async function OPTIONS(request: Request) {
  return new NextResponse(null, { status: 204, headers: cors(request.headers.get('origin')) })
}

export async function POST(request: Request) {
  const headers = cors(request.headers.get('origin'))
  try {
    const body = await request.json()
    if (body?.website) return NextResponse.json({ success: true }, { headers })

    const name = text(body?.name, 120)
    const email = text(body?.email, 200)
    const page = text(body?.page, 500)
    const visitorType = text(body?.visitor_type, 80)
    const viewed = text(body?.viewed, 80)
    if (name.length < 2 || !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) {
      return NextResponse.json({ error: 'Invalid name or email' }, { status: 400, headers })
    }
    if (body?.consent !== true) {
      return NextResponse.json({ error: 'Consent required' }, { status: 400, headers })
    }

    await sendExhibitionVisitorEmail({ to: RECIPIENT, name, email, event: EVENT, stand: STAND, page, visitorType, viewed })
    return NextResponse.json({ success: true }, { headers })
  } catch (error) {
    console.error('[whx-invite]', error)
    return NextResponse.json({ error: 'Failed to send' }, { status: 500, headers })
  }
}
