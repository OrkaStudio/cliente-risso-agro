import { useEffect, useRef } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { Navigate, Outlet, useLocation } from 'react-router-dom'
import { useIsMobile } from '@/lib/use-is-mobile'
import { useEstadoCuenta } from './api'
import { CuentaPausada } from './cuenta-pausada'
import { PLAN_CELU, PLAN_COMPU, useEnPausa } from './en-pausa'
import { abiertoPausada } from './reglas'

/**
 * Con la cuenta pausada (COB-01: terminó la prueba sin suscribirse, o no se
 * pagó) sólo queda abierta Configuración. Al dueño, cualquier otra ruta lo lleva
 * a su Plan, adentro de la app (Lau, 28/12: la pantalla que tapaba todo se sentía
 * afuera). Un invitado no puede pagar: ve `CuentaPausada`. No es lo único que
 * frena: la base no deja ver ni cargar (COB-02).
 *
 * Sin saber el estado (cargando, sin red, error) no se bloquea.
 */
export function RequireCuentaActiva() {
  const { data: estado } = useEstadoCuenta()
  const enPausa = useEnPausa()
  const { pathname } = useLocation()
  const movil = useIsMobile()
  const qc = useQueryClient()

  // Al reactivarse, lo que se pidió en pausa vino vacío (la base no lo deja leer): se pide de nuevo.
  const antes = useRef(estado)
  useEffect(() => {
    if (antes.current === 'pausada' && estado && estado !== 'pausada') void qc.invalidateQueries()
    if (estado) antes.current = estado
  }, [estado, qc])

  if (estado === 'pausada' && !abiertoPausada(pathname)) return enPausa ? <Navigate to={movil ? PLAN_CELU : PLAN_COMPU} replace /> : <CuentaPausada />
  return <Outlet />
}
