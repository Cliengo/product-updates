import { NextResponse } from 'next/server'

/**
 * Proxy de imágenes de adjuntos de GitHub (repo privado). Las trae autenticadas
 * con GITHUB_TOKEN y las sirve, para poder previsualizarlas en el sitio.
 *
 * roadmap#3065: el token solo viaja a la URL de entrada, que tiene que ser un
 * adjunto de issue (`https://github.com/user-attachments/...`, lo único que genera
 * `lib/utils.ts`). Nada de `*.githubusercontent.com` arbitrario: con el token
 * puesto, ese host sirve cualquier archivo de un repo privado. Las redirecciones se
 * siguen a mano y el token no sale de github.com.
 */

/** Solo formatos raster. SVG queda afuera: puede traer scripts y no hay CSP que lo frene. */
const TIPOS_PERMITIDOS = new Set(['image/png', 'image/jpeg', 'image/gif', 'image/webp'])

/**
 * Destinos a los que GitHub redirige un adjunto: sus dominios y el bucket de S3 donde
 * guarda los adjuntos (`github-production-user-asset-<hash>.s3.amazonaws.com`).
 * Esas URLs ya vienen firmadas, así que no llevan el token.
 */
function esDestinoDeGithub(host: string): boolean {
  return (
    host === 'github.com' ||
    host.endsWith('.githubusercontent.com') ||
    /^github-production-[a-z0-9-]+\.s3\.amazonaws\.com$/.test(host)
  )
}

const MAX_REDIRECCIONES = 3

/**
 * Sigue las redirecciones a mano: el token viaja solo a github.com y cada salto se
 * valida contra la lista de destinos de GitHub. Devuelve null si algo no cierra.
 */
async function traerAdjunto(inicial: URL, token: string | undefined): Promise<Response | null> {
  let actual = inicial
  for (let i = 0; i <= MAX_REDIRECCIONES; i++) {
    const headers: Record<string, string> = {}
    if (token && actual.hostname === 'github.com') headers.Authorization = `Bearer ${token}`

    const res = await fetch(actual, { headers, redirect: 'manual' })
    if (res.status < 300 || res.status >= 400) return res

    const location = res.headers.get('location')
    if (!location) return null
    let siguiente: URL
    try {
      siguiente = new URL(location, actual)
    } catch {
      return null
    }
    if (siguiente.protocol !== 'https:' || !esDestinoDeGithub(siguiente.hostname)) return null
    actual = siguiente
  }
  return null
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

  const res = await traerAdjunto(target, process.env.GITHUB_TOKEN)
  if (!res) {
    return new NextResponse('Origen no permitido', { status: 502 })
  }
  if (!res.ok) {
    return new NextResponse('No se pudo obtener la imagen', { status: 404 })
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
