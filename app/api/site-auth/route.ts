import { NextResponse } from 'next/server'
import { cookieDeAcceso, destinoSeguro, verificar } from '@/lib/site-auth'

/** Valida la clave del sitio y deja la cookie de acceso. */
export async function POST(request: Request) {
  const form = await request.formData()
  const password = String(form.get('password') ?? '')
  const next = destinoSeguro(String(form.get('next') ?? ''))

  if (!process.env.SITE_PASSWORD) {
    return NextResponse.redirect(new URL('/login?e=config', request.url), 303)
  }
  if (!verificar(password)) {
    const volver = new URL('/login', request.url)
    volver.searchParams.set('e', '1')
    if (next !== '/') volver.searchParams.set('next', next)
    return NextResponse.redirect(volver, 303)
  }

  const res = NextResponse.redirect(new URL(next, request.url), 303)
  const { name, value, options } = cookieDeAcceso()
  res.cookies.set(name, value, options)
  return res
}
