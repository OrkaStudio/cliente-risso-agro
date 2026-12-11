// Cómo se nombra a cada uno en Personas (CFG-06, auditoría del 7/12): un dueño figuraba
// «Sin nombre · Dueño · desde el 6 de ago», sin nada que dijera quién era. Se usa, en este
// orden: el nombre de la invitación o del registro (lo trae la base), y para vos, tu nombre
// y apellido o tu mail. El celular nunca: es lo que no se muestra.

export const SIN_NOMBRE = 'Sin nombre cargado'

type Yo = { user_metadata?: Record<string, unknown> | null; email?: string | null }

const texto = (v: unknown) => (typeof v === 'string' && v.trim() ? v.trim() : null)

/** El nombre a mostrar y si hubo que caer en «Sin nombre cargado». `yo`, sólo para tu fila. */
export function nombrePersona(nombre: string | null | undefined, yo?: Yo | null): { nombre: string; sinNombre: boolean } {
  const n = texto(nombre)
  if (n) return { nombre: n, sinNombre: false }
  if (yo) {
    const m = yo.user_metadata ?? {}
    const completo = [texto(m.nombre), texto(m.apellido)].filter(Boolean).join(' ')
    const propio = completo || texto(m.mail) || texto(yo.email)
    if (propio) return { nombre: propio, sinNombre: false }
  }
  return { nombre: SIN_NOMBRE, sinNombre: true }
}
