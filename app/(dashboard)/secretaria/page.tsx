'use client'

import { useAuth } from '@/lib/auth-context'
import { SecretariaPanel } from '@/components/secretaria/secretaria-panel'

export default function SecretariaPage() {
  const { user, isLoaded } = useAuth()
  const buildingId = user?.buildingId ?? null

  if (!isLoaded) {
    return (
      <div className="flex min-h-screen items-center justify-center">
        <p className="text-muted-foreground">Cargando…</p>
      </div>
    )
  }

  if (!buildingId) {
    return (
      <div className="flex min-h-screen items-center justify-center px-4">
        <div className="text-center space-y-2">
          <h1 className="text-2xl font-bold text-foreground">Secretaría Documental</h1>
          <p className="text-muted-foreground">
            No tienes un edificio asignado. Contacta al administrador para obtener acceso.
          </p>
        </div>
      </div>
    )
  }

  const canManage = user?.role === 'super_admin' || user?.role === 'admin'

  return (
    <main className="mx-auto max-w-4xl space-y-6 px-4 py-8">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-foreground">Secretaría Documental</h1>
        <p className="text-sm text-muted-foreground">
          Repositorio de actas, reglamentos y documentos oficiales de tu copropiedad.
        </p>
      </div>
      <SecretariaPanel buildingId={buildingId} canManage={canManage} />
    </main>
  )
}
