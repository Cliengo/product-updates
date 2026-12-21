import { destinoSeguro } from '@/lib/site-auth'

export const metadata = { title: 'Entrar · Product Updates' }

interface PageProps {
  searchParams: Promise<{ e?: string; next?: string }>
}

export default async function LoginPage({ searchParams }: PageProps) {
  const params = await searchParams
  const next = destinoSeguro(params.next)

  return (
    <div className="min-h-screen bg-neutral-50">
      <main className="max-w-md mx-auto px-6 py-20">
        <h1 className="font-heading text-2xl font-extrabold tracking-tight text-neutral-900 mb-2">
          Product Updates
        </h1>
        <p className="text-neutral-500 text-sm mb-6">
          Sitio interno de Cliengo. La clave la comparte el equipo de Producto.
        </p>

        {params.e === 'config' ? (
          <div className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900">
            Falta configurar <code className="font-mono text-xs">SITE_PASSWORD</code> en las
            variables de entorno del sitio. Hasta que esté, nadie puede entrar.
          </div>
        ) : (
          <form action="/api/site-auth" method="post" className="space-y-3">
            <input type="hidden" name="next" value={next} />
            <label htmlFor="password" className="block text-sm font-medium text-neutral-700">
              Clave
            </label>
            <input
              id="password"
              name="password"
              type="password"
              autoComplete="current-password"
              required
              autoFocus
              className="w-full rounded-lg border border-neutral-300 px-3 py-2 text-sm outline-none focus:border-violet-500 focus:ring-2 focus:ring-violet-200"
            />
            {params.e === '1' && (
              <p className="text-sm text-red-600">La clave no coincide. Probá de nuevo.</p>
            )}
            <button
              type="submit"
              className="w-full rounded-lg bg-violet-600 px-4 py-2 text-sm font-semibold text-white hover:bg-violet-700"
            >
              Entrar
            </button>
          </form>
        )}
      </main>
    </div>
  )
}
