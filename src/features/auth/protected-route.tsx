import { useState } from 'react'
import { Navigate, Outlet, useLocation } from 'react-router-dom'
import { PantallaCargando } from '@/components/tropero/cargando'
import { conVolver, destinoSeguro } from '@/features/acceso/volver'
import { useAuth } from '@/features/auth/auth-context'
import { AceptacionLegal } from '@/features/legales/aceptacion-legal'

/**
 * Guard de rutas. Mientras resuelve la sesión muestra un placeholder
 * (evita redirigir a /login por un instante antes de leer localStorage).
 *
 * Sin sesión manda a entrar con el link pedido en `?volver=` (TRA-04): al
 * entrar se vuelve ahí, no al Inicio. Si la sesión se cerró estando adentro
 * (tocó «Salir»), va a entrar sin nada: el próximo que entre arranca del Inicio.
 */
export function ProtectedRoute() {
  const { session, loading } = useAuth()
  const location = useLocation()
  // ¿Hubo sesión mientras esta ruta estuvo abierta? (estado de un render anterior)
  const [habiaSesion, setHabiaSesion] = useState(!!session)
  if (session && !habiaSesion) setHabiaSesion(true)

  if (loading) return <PantallaCargando />

  if (!session) {
    const volver = habiaSesion ? null : destinoSeguro(`${location.pathname}${location.search}${location.hash}`)
    return <Navigate to={conVolver('/login', volver)} replace />
  }

  return (
    <>
      <Outlet />
      <AceptacionLegal />
    </>
  )
}
