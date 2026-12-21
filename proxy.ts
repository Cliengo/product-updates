import { NextResponse } from 'next/server'
import type { NextRequest } from 'next/server'
import { SITE_COOKIE, cookieValida } from '@/lib/site-auth'

/**
 * Candado del sitio (roadmap#3065): sin la cookie de `SITE_PASSWORD`, todo va a /login.
 *
 * - En producción falla CERRADO: si `SITE_PASSWORD` no está configurada, nadie entra.
 * - `BYPASS_AUTH=true` solo vale fuera de producción (el .env.example lo trae en true y
 *   copiarlo a Vercel no debe abrir el sitio).
 * - `/api/sync` y `/api/digest` quedan afuera: los llaman los workflows de GitHub Actions
 *   y se protegen solos con `SYNC_SECRET_TOKEN`.
 */
export function proxy(request: NextRequest) {
  const enProduccion = process.env.NODE_ENV === 'production'

  if (!enProduccion && process.env.BYPASS_AUTH === 'true') {
    return NextResponse.next()
  }

  if (!process.env.SITE_PASSWORD) {
    if (!enProduccion) return NextResponse.next()
    return new NextResponse('Sitio sin configurar: falta SITE_PASSWORD.', { status: 503 })
  }

  if (cookieValida(request.cookies.get(SITE_COOKIE)?.value)) {
    return NextResponse.next()
  }

  const { pathname, search } = request.nextUrl
  if (pathname.startsWith('/api/')) {
    return NextResponse.json({ error: 'No autorizado' }, { status: 401 })
  }

  const login = new URL('/login', request.url)
  login.searchParams.set('next', `${pathname}${search}`)
  return NextResponse.redirect(login)
}

export const config = {
  matcher: [
    '/((?!(?:api/sync|api/digest|api/site-auth|login)(?:/|$)|_next/static|_next/image|favicon\\.ico$).*)',
  ],
}
