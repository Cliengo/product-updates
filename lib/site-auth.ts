import { createHash, timingSafeEqual } from 'node:crypto'

/**
 * Acceso al sitio completo (roadmap#3065).
 *
 * Es una CONTRASEÑA COMPARTIDA, el mismo modelo que ya usan `DELIVERY_PASSWORD` y
 * `EDIT_PASSWORD`. Cierra el sitio a quien no es del equipo, pero NO registra quién
 * entró y hay que rotarla cuando alguien se va. Si hace falta identidad por persona,
 * eso es Google OAuth con el dominio de Cliengo: otro proyecto, no una variante de esto.
 *
 * Va en una variable aparte (`SITE_PASSWORD`) a propósito: ver el sitio, ver Delivery y
 * editar contenido son audiencias distintas.
 */

export const SITE_COOKIE = 'site_ok'

/** Lo que se guarda en la cookie no es la contraseña: es un hash de un solo sentido. */
function marca(password: string): string {
  return createHash('sha256').update(`site:${password}`).digest('hex')
}

function iguales(a: string, b: string): boolean {
  const ha = createHash('sha256').update(a).digest()
  const hb = createHash('sha256').update(b).digest()
  return timingSafeEqual(ha, hb)
}

/** ¿La contraseña ingresada coincide con la configurada? */
export function verificar(password: string): boolean {
  const esperada = process.env.SITE_PASSWORD
  return Boolean(esperada) && iguales(password, esperada as string)
}

/** ¿La cookie de la request corresponde a la contraseña actual? */
export function cookieValida(valor: string | undefined): boolean {
  const esperada = process.env.SITE_PASSWORD
  if (!esperada || !valor) return false
  return iguales(valor, marca(esperada))
}

export function cookieDeAcceso(): { name: string; value: string; options: object } {
  return {
    name: SITE_COOKIE,
    value: marca(process.env.SITE_PASSWORD ?? ''),
    options: {
      httpOnly: true,
      secure: process.env.NODE_ENV === 'production',
      sameSite: 'lax' as const,
      path: '/',
      maxAge: 60 * 60 * 24 * 30,
    },
  }
}

/** Solo rutas internas: evita que `?next=` redirija a otro sitio tras el login. */
export function destinoSeguro(next: string | null | undefined): string {
  if (!next || !next.startsWith('/') || next.startsWith('//') || next.startsWith('/\\')) return '/'
  return next
}
