import { NextResponse } from 'next/server'

/**
 * Proxy de imágenes de adjuntos de GitHub (repo privado). Las trae autenticadas
 * con GITHUB_TOKEN y las sirve, para poder previsualizarlas en el sitio.
 *
 * roadmap#3065: el token solo viaja a la URL de entrada, que tiene que ser un
 * adjunto de issue (`https://github.com/user-attachments/...`, lo único que genera
 * `lib/utils.ts`). Nada de `*.githubusercontent.com` arbitrario: con el token
 * puesto, ese host sirve cualquier archivo de un repo privado.
 */

/** Solo formatos raster. SVG queda afuera: puede traer scripts y no hay CSP que lo frene. */
const TIPOS_PERMITIDOS = new Set(['image/png', 'image/jpeg', 'image/gif', 'image/webp'])

/** Hosts a los que puede redirigir GitHub al servir un adjunto (URL firmada). */
function esHostDeGithub(host: string): boolean {
  return host === 'github.com' || host.endsWith('.githubusercontent.com')
}

export async function GET(request: Request) {
  const u = new URL(request.url).searchParams.get('u')
  if (!u) return new NextResponse('Falta parámetro u', { status: 400 })

  let target: URL
  try {
    target = new URL(u)
  } catch {
    return new NextResponse('URL inválida', { status: 400 })
  }

  const allowed =
    target.protocol === 'https:' &&
    target.hostname === 'github.com' &&
    !target.username &&
    !target.password &&
    target.pathname.startsWith('/user-attachments/')

  if (!allowed) {
    return new NextResponse('Host no permitido', { status: 400 })
  }

  const token = process.env.GITHUB_TOKEN
  const res = await fetch(target, {
    headers: token ? { Authorization: `Bearer ${token}` } : {},
  })

  if (!res.ok) {
    return new NextResponse('No se pudo obtener la imagen', { status: 404 })
  }

  // Tras seguir redirecciones, el contenido tiene que seguir viniendo de GitHub.
  if (!esHostDeGithub(new URL(res.url).hostname)) {
    return new NextResponse('Origen no permitido', { status: 502 })
  }

  const contentType = (res.headers.get('content-type') || '').split(';')[0].trim().toLowerCase()
  if (!TIPOS_PERMITIDOS.has(contentType)) {
    return new NextResponse('El recurso no es una imagen permitida', { status: 415 })
  }

  const buf = await res.arrayBuffer()
  return new NextResponse(buf, {
    headers: {
      'Content-Type': contentType,
      'X-Content-Type-Options': 'nosniff',
      'Content-Security-Policy': "default-src 'none'; sandbox",
      // `private`: una CDN no debe guardar y servir a cualquiera una imagen de un repo privado.
      'Cache-Control': 'private, max-age=86400',
    },
  })
}
