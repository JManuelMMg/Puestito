import { NextResponse } from 'next/server'
import type { NextRequest } from 'next/server'
import { getToken } from 'next-auth/jwt'

import { staffRedirect } from './lib/staff-guard'

const SECURE_COOKIE = process.env.NODE_ENV === 'production'

/**
 * Protección de paneles por rol (la API vuelve a validar todo en servidor):
 * - /admin: solo roles de administración; el resto va a /puesto.
 * - /puesto: requiere tener un puesto (o ser superadmin); un admin va a /admin y un comprador a /mercados.
 * Rutas públicas (/mercados, /ingresar, /comprobante, /api/auth…) no pasan por aquí.
 */
async function guardStaffPages(request: NextRequest): Promise<NextResponse | null> {
  const { pathname } = request.nextUrl
  if (!pathname.startsWith('/admin') && !pathname.startsWith('/puesto')) return null
  const secret = process.env.NEXTAUTH_SECRET
  // Sin secreto (desarrollo local) no se puede leer la sesión aquí: lo resuelven el panel y la API.
  if (!secret) return null
  let token = null
  try {
    token = await getToken({
      req: request,
      secret,
      secureCookie: SECURE_COOKIE,
      cookieName: `${SECURE_COOKIE ? '__Secure-' : ''}next-auth.session-token`,
    })
  } catch {
    return null
  }
  const to = staffRedirect(pathname, token)
  return to ? NextResponse.redirect(new URL(to, request.url)) : null
}

/**
 * Primera barrera de las APIs (cada ruta vuelve a validar sesión, permisos y límites en la base):
 * 1. Anti-CSRF: una escritura (POST/PUT/PATCH/DELETE) que viene de OTRO sitio se rechaza.
 *    El navegador siempre manda Origin / Sec-Fetch-Site en esas peticiones y no se pueden
 *    falsificar desde una página web. Sin esos headers no es un navegador (app móvil con
 *    token, servidores): esas peticiones no llevan la cookie de sesión de nadie.
 * 2. Ráfagas: tope por IP y minuto en memoria de esta instancia (los límites finos y
 *    compartidos viven en la base: login, registro, chat, voz, pagos…).
 * Webhooks y cron se excluyen: los firma su emisor (PEY, Stripe, Telegram, Vercel).
 */
const API_EXEMPT = ['/api/v1/webhooks/', '/api/webhooks/', '/api/v1/cron/']
const SENSITIVE_API = ['/api/auth', '/api/v1/auth', '/api/v1/onboarding', '/api/v1/stalls/']
const WINDOW_MS = 60_000
const GENERAL_MAX = 300 // por IP y minuto (un mercado puede compartir la misma red)
const SENSITIVE_MAX = 40
const bursts = new Map<string, { count: number; reset: number }>()

function clientIp(req: NextRequest): string {
  return req.headers.get('x-real-ip')?.trim() || req.headers.get('x-forwarded-for')?.split(',')[0]?.trim() || 'unknown'
}

function burstAllowed(key: string, max: number): boolean {
  const now = Date.now()
  const rec = bursts.get(key)
  if (!rec || now > rec.reset) {
    bursts.set(key, { count: 1, reset: now + WINDOW_MS })
    if (bursts.size > 20_000) bursts.delete(bursts.keys().next().value as string)
    return true
  }
  rec.count++
  return rec.count <= max
}

function crossSiteWrite(req: NextRequest): boolean {
  if (['GET', 'HEAD', 'OPTIONS'].includes(req.method)) return false
  const site = req.headers.get('sec-fetch-site')
  if (site === 'cross-site' || site === 'same-site') return true
  const origin = req.headers.get('origin')
  if (!origin) return false
  if (origin === 'null') return true
  try {
    const host = req.headers.get('x-forwarded-host') ?? req.headers.get('host')
    return new URL(origin).host !== host
  } catch {
    return true
  }
}

function guardApi(request: NextRequest): NextResponse {
  const { pathname } = request.nextUrl
  if (API_EXEMPT.some((p) => pathname.startsWith(p))) return NextResponse.next()

  if (crossSiteWrite(request)) {
    return NextResponse.json({ ok: false, error: 'Solicitud bloqueada: origen no permitido' }, { status: 403 })
  }

  const sensitive = SENSITIVE_API.some((p) => pathname.startsWith(p)) && request.method !== 'GET'
  const ip = clientIp(request)
  if (!burstAllowed(`${sensitive ? 's' : 'g'}:${ip}`, sensitive ? SENSITIVE_MAX : GENERAL_MAX)) {
    return NextResponse.json(
      { ok: false, error: 'Demasiadas solicitudes. Espera un momento e intenta de nuevo.' },
      { status: 429, headers: { 'Retry-After': '60' } },
    )
  }

  const response = NextResponse.next()
  // Respuestas de la API con datos de sesión: nunca en cachés compartidas ni del navegador.
  if (request.headers.get('cookie')?.includes('next-auth.session-token') || request.headers.get('authorization')) {
    response.headers.set('Cache-Control', 'private, no-store')
  }
  return response
}

export async function proxy(request: NextRequest) {
  if (request.nextUrl.pathname.startsWith('/api/')) return guardApi(request)

  const guard = await guardStaffPages(request)
  if (guard) return guard
  return NextResponse.next()
}

export const config = {
    matcher: ['/api/:path*', '/((?!api/|_next/static|_next/image|favicon.ico|manifest.webmanifest|sw.js|icons/|image/|brand/|icon.png|apple-icon.png|fonts/).*)'],
}
