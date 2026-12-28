import { Navigate, Outlet } from 'react-router-dom'
import { PantallaCargando } from '@/components/tropero/cargando'
import { ContrasenaObligatoria } from '@/features/acceso/contrasena-obligatoria'
import { useAuth } from '@/features/auth/auth-context'
import { AceptacionLegal } from '@/features/legales/aceptacion-legal'

/**
 * Guard de rutas. Mientras resuelve la sesión muestra un placeholder
 * (evita redirigir a /login por un instante antes de leer localStorage).
 */
export function ProtectedRoute() {
  const { session, loading } = useAuth()

  if (loading) return <PantallaCargando />

  if (!session) return <Navigate to="/login" replace />

  return (
    <>
      <Outlet />
      <AceptacionLegal />
      <ContrasenaObligatoria />
    </>
  )
}
