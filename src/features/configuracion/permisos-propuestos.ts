import { ROLES, SECCIONES_CON_PERMISO, type Niveles, type RolConocido } from '@/features/empresa/secciones'

/** No ve ni manda nada en ninguna sección. */
export const vacios = (n: Niveles) => SECCIONES_CON_PERMISO.every((s) => (n[s.id] ?? 'no') === 'no')

/** Lo propuesto para un rol (lo que suele hacer); los demás arrancan sin nada. */
export const propuestoDe = (rol: string): Niveles => ROLES.find((r) => r.valor === rol)?.propuesto ?? {}

/** El rol con lo propuesto cambiado: «Cambiaste lo de peón». */
export function cambiado(rol: string, n: Niveles): boolean {
  const p = ROLES.find((r) => r.valor === (rol as RolConocido))?.propuesto
  return !!p && SECCIONES_CON_PERMISO.some((s) => (p[s.id] ?? 'no') !== (n[s.id] ?? 'no'))
}
