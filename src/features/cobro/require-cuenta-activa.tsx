import { Outlet, useLocation } from 'react-router-dom'
import { useEstadoCuenta } from './api'
import { CuentaPausada } from './cuenta-pausada'
import { abiertoPausada } from './reglas'

/**
 * Con la cuenta pausada (COB-01: terminó la prueba sin suscribirse, o no se
 * pagó), toda la app lleva a `CuentaPausada`, salvo Configuración, donde se
 * paga. No es lo único que frena: la base no deja cargar (COB-02).
 *
 * Sin saber el estado (cargando, sin red, error) no se bloquea.
 */
export function RequireCuentaActiva() {
  const { data: estado } = useEstadoCuenta()
  const { pathname } = useLocation()
  if (estado === 'pausada' && !abiertoPausada(pathname)) return <CuentaPausada />
  return <Outlet />
}
