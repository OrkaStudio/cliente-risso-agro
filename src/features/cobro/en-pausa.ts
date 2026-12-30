import { useEmpresa } from '@/features/empresa/use-empresa'
import { esDueno } from '@/features/empresa/secciones'
import { useEstadoCuenta } from './api'

/**
 * La cuenta en pausa, para el dueño (Lau, 28/12): no se tapa la app. Queda en Configuración → Plan,
 * con la barra a la vista y las secciones con candado, igual que cuando falta el mapa.
 */
export function useEnPausa(): boolean {
  const { data: membresia } = useEmpresa()
  const { data: estado } = useEstadoCuenta()
  return estado === 'pausada' && esDueno(membresia)
}

export const PLAN_COMPU = '/configuracion?tab=plan'
export const PLAN_CELU = '/campo/configuracion?tab=plan'
