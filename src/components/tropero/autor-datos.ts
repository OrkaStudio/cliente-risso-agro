/** Quién cargó algo, cuándo y por dónde (Lau, 07/12: «ese tipo de visual… para todos los avisos»). */
export type DatosAutor = { nombre: string; whatsapp: boolean; cuando: string | null }

/** «dd/mm hh:mm» en hora argentina de un instante ISO (created_at). */
export const cuandoAR = (iso?: string | null): string | null => {
  if (!iso) return null
  const ar = new Date(Date.parse(iso) - 3 * 3600_000).toISOString()
  return `${ar.slice(8, 10)}/${ar.slice(5, 7)} ${ar.slice(11, 16)}`
}

/**
 * El sello de quién cargó algo, sin React (PLA-09, TRO-53): siempre con el nombre, también lo propio
 * (Lau, 09/12: «evitar decir Vos»). Lo que no tiene autor ni vino por WhatsApp (datos de antes, la carga
 * inicial) no lleva sello.
 */
export function datosAutor(
  createdBy: string | null | undefined,
  canal: string | null | undefined,
  createdAt: string | null | undefined,
  quienes: { nombres?: Map<string, { nombre: string }>; yo?: string | null; propio: string },
): DatosAutor | null {
  if (!createdBy && canal !== 'whatsapp') return null
  const nombre = !createdBy ? 'Alguien' : (quienes.nombres?.get(createdBy)?.nombre ?? (createdBy === quienes.yo ? quienes.propio : 'Alguien de tu equipo'))
  return { nombre, whatsapp: canal === 'whatsapp', cuando: cuandoAR(createdAt) }
}
