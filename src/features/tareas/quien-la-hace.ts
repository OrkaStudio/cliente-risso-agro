import { nombreRol } from '@/features/empresa/secciones'

/**
 * Lo que pone la base (`nombres_de_empresa`) cuando no tiene ningún nombre para alguien: ni el de la invitación ni el
 * del registro. En «¿Quién la hace?» un dueño así figuraba «Alguien» (AGE-01, prueba del 11/12).
 */
export const SIN_NOMBRE_EN_LA_BASE = 'Alguien'

export type PersonaDeLaCuenta = { id: string; nombre: string; rol: string }

const real = (n: string | null | undefined) => {
  const t = n?.trim()
  return t && t !== SIN_NOMBRE_EN_LA_BASE ? t : null
}

/**
 * Cómo se nombra a cada uno en «¿Quién la hace?». El mismo criterio que ya usa la app:
 * - vos: tu nombre y «(vos)»; si la base no lo tiene, el de tu cuenta (como `useNombres`), y si tampoco hay, «Vos».
 * - los demás: el nombre, con el rol entre paréntesis salvo el dueño (como «Cargó Juan (encargado)»).
 * - alguien sin nombre: «Sin nombre» (como Personas en main) y siempre el rol, también «(dueño)», para saber quién es.
 * El celular nunca va como nombre (CFG-06).
 */
export function etiquetaResponsable(p: PersonaDeLaCuenta, yo: string | null, miNombre?: string | null): string {
  const nombre = real(p.nombre)
  if (yo && p.id === yo) {
    const propio = nombre ?? real(miNombre)
    return propio ? `${propio} (vos)` : 'Vos'
  }
  const rol = nombreRol(p.rol).toLowerCase()
  if (!nombre) return `Sin nombre (${rol})`
  return p.rol === 'dueno' ? nombre : `${nombre} (${rol})`
}

/** Las opciones de «¿Quién la hace?»: vos primero, después los demás por nombre y al final los que no tienen nombre. */
export function opcionesResponsable(personas: PersonaDeLaCuenta[], yo: string | null, miNombre?: string | null): { id: string; etiqueta: string }[] {
  const orden = (p: PersonaDeLaCuenta) => (yo && p.id === yo ? 0 : real(p.nombre) ? 1 : 2)
  return [...personas]
    .sort((a, b) => orden(a) - orden(b) || etiquetaResponsable(a, yo, miNombre).localeCompare(etiquetaResponsable(b, yo, miNombre), 'es'))
    .map((p) => ({ id: p.id, etiqueta: etiquetaResponsable(p, yo, miNombre) }))
}
