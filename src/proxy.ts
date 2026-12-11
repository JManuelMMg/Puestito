import { NextResponse } from 'next/server'
import type { NextRequest } from 'next/server'
import { getToken } from 'next-auth/jwt'

const BAGISTO_ENABLED = Boolean(process.env.NEXT_PUBLIC_BAGISTO_ENDPOINT)

/**
 * Rate limiting en memoria (simple).
 * Para producción, usar Redis/Upstash con redis-rate-limit.
 */
const rateLimit = new Map<string, { count: number; resetTime: number }>()

const RATE_LIMIT_WINDOW = 60 * 1000 // 1 minuto
const RATE_LIMIT_MAX = 100 // 100 requests por minuto por IP
const SENSITIVE_RATE_LIMIT_MAX = 10 // 10 requests por minuto para endpoints sensibles

function getRateLimitKey(req: NextRequest, endpoint: string): string {
  const ip = req.headers.get('x-forwarded-for')?.split(',')[0] ||
             req.headers.get('x-real-ip') ||
             'unknown'
  return `${ip}:${endpoint}`
}

function checkRateLimit(key: string, max: number): boolean {
  const now = Date.now()
  const record = rateLimit.get(key)

  if (!record || now > record.resetTime) {
    rateLimit.set(key, { count: 1, resetTime: now + RATE_LIMIT_WINDOW })
    return true
  }

  if (record.count >= max) {
    return false
  }

  record.count++
  return true
}

/**
 * Endpoints sensibles que requieren rate limiting más estricto.
 */
const SENSITIVE_ENDPOINTS = [
  '/api/auth',
  '/api/v1/auth',
  '/api/v1/payments',
  '/api/v1/cash',
  '/api/v1/webhooks',
]

// Rutas que pertenecen a Puestito y nunca deben redirigirse.
const OWNED_PREFIXES = [
    '/puesto',
    '/admin',
    '/mercados',
    '/api',
    '/_next',
    '/icons',
    '/image',
    '/brand',
    '/fonts',
]

const OWNED_EXACT = new Set([
    '/favicon.ico',
    '/icon.png',
    '/apple-icon.png',
    '/manifest.webmanifest',
    '/sw.js',
    '/robots.txt',
    '/sitemap.xml',
])

// Storefront Bagisto → equivalente Puestito cuando no hay backend configurado.
const STOREFRONT_PREFIXES = [
    '/cart',
    '/checkout',
    '/compare',
    '/success',
    '/categories',
    '/search',
    '/product',
]

function storefrontTarget(pathname: string): string | null {
    if (pathname === '/') return '/mercados'
    if (pathname === '/login') return '/puesto/login'
    if (pathname.startsWith('/customer/register')) return '/puesto/registro'
    if (pathname.startsWith('/customer')) return '/puesto/login'
    if (pathname.startsWith('/account')) return '/puesto'
    if (STOREFRONT_PREFIXES.some((p) => pathname === p || pathname.startsWith(`${p}/`))) {
        return '/mercados'
    }
    // Rutas de un solo segmento que no son de Puestito (páginas CMS de Bagisto).
    const segments = pathname.split('/').filter(Boolean)
    if (
        segments.length === 1 &&
        !OWNED_EXACT.has(pathname) &&
        !OWNED_PREFIXES.some((p) => pathname === p || pathname.startsWith(`${p}/`))
    ) {
        return '/mercados'
    }
    return null
}

export async function proxy(request: NextRequest) {
    const { pathname } = request.nextUrl

    // Rate limiting para APIs
    if (pathname.startsWith('/api')) {
        const isSensitive = SENSITIVE_ENDPOINTS.some((ep) => pathname.startsWith(ep))
        const max = isSensitive ? SENSITIVE_RATE_LIMIT_MAX : RATE_LIMIT_MAX
        const key = getRateLimitKey(request, isSensitive ? 'sensitive' : 'general')

        if (!checkRateLimit(key, max)) {
            return NextResponse.json(
                { ok: false, error: 'Too many requests' },
                { status: 429, headers: { 'Retry-After': '60' } },
            )
        }

        // Verificar Content-Type para POST/PUT/PATCH
        if (['POST', 'PUT', 'PATCH'].includes(request.method)) {
            const contentType = request.headers.get('content-type')
            if (!contentType || !contentType.includes('application/json')) {
                return NextResponse.json(
                    { ok: false, error: 'Content-Type must be application/json' },
                    { status: 415 },
                )
            }
        }

        const response = NextResponse.next()

        // Headers de seguridad para APIs
        response.headers.set('X-Content-Type-Options', 'nosniff')
        response.headers.set('X-Frame-Options', 'DENY')
        response.headers.set('X-XSS-Protection', '1; mode=block')

        return response
    }

    if (!BAGISTO_ENABLED) {
        const target = storefrontTarget(pathname)
        if (target) {
            return NextResponse.redirect(new URL(target, request.url))
        }
        return NextResponse.next()
    }

    const restrictedPaths = ['/customer/login', '/customer/register']

    if (restrictedPaths.some((path) => pathname.startsWith(path))) {
        const token = await getToken({
            req: request,
            secret: process.env.NEXTAUTH_SECRET
        })

        if (token) {
            return NextResponse.redirect(new URL('/', request.url))
        }
    }

    return NextResponse.next()
}

export const config = {
    // Todo excepto estáticos y la API; el propio proxy decide qué redirigir.
    matcher: ['/((?!api/|_next/static|_next/image|favicon.ico|manifest.webmanifest|sw.js|icons/|image/|brand/|icon.png|apple-icon.png|fonts/).*)'],
}
