import { NextResponse } from 'next/server'
import type { NextRequest } from 'next/server'
import { getToken } from 'next-auth/jwt'

const BAGISTO_ENABLED = Boolean(process.env.NEXT_PUBLIC_BAGISTO_ENDPOINT)

// Rutas que pertenecen a Puestito y nunca deben redirigirse.
const OWNED_PREFIXES = [
    '/puesto',
    '/admin',
    '/mercados',
    '/api',
    '/_next',
    '/icons',
    '/image',
    '/fonts',
]

const OWNED_EXACT = new Set([
    '/favicon.ico',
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
    matcher: ['/((?!api/|_next/static|_next/image|favicon.ico|manifest.webmanifest|sw.js|icons/|image/|fonts/).*)'],
}
