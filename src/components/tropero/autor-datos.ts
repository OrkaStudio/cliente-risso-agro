/** Quién cargó algo, cuándo y por dónde (Lau, 07/12: «ese tipo de visual… para todos los avisos»). */
export type DatosAutor = { nombre: string; whatsapp: boolean; cuando: string | null }

/** «dd/mm hh:mm» en hora argentina de un instante ISO (created_at). */
export const cuandoAR = (iso?: string | null): string | null => {
  if (!iso) return null
  const ar = new Date(Date.parse(iso) - 3 * 3600_000).toISOString()
  return `${ar.slice(8, 10)}/${ar.slice(5, 7)} ${ar.slice(11, 16)}`
}

