import type { Uso } from './use-campo-mapa'

/**
 * El color de lo que tiene cada potrero: el mismo en el mapa, el croquis, la leyenda, la lista
 * y el editor de mapa (CAM-06, auditoría del 07/12: el editor pintaba con otros colores).
 */
export const COLOR_USO: Record<Uso, string> = {
  ganadero: 'var(--color-principal)',
  agricola: 'var(--color-trigo-400)',
  // Azul grisáceo calmo: el verde se perdía contra el pasto del satélite (Lau, 09/11).
  vacio: '#8aa5c4',
}

export const USO_TEXTO: Record<Uso, string> = { ganadero: 'Con hacienda', agricola: 'Sembrado', vacio: 'Descansa' }

/**
 * Lo que se lee de un potrero al lado de su nombre, con las mismas palabras que la vista del campo:
 * «60 cabezas», «Trigo», «Descansa». Nunca «Vacío» (CAM-02 y CAM-06).
 */
export function detalleDeUso(p: { cabezas?: number | null; cultivo?: string | null }, uso: Uso): string {
  const cabezas = p.cabezas ?? 0
  if (uso === 'ganadero' && cabezas > 0) return `${cabezas} ${cabezas === 1 ? 'cabeza' : 'cabezas'}`
  if (uso === 'agricola' && p.cultivo?.trim()) {
    const c = p.cultivo.trim()
    return c.charAt(0).toLocaleUpperCase('es-AR') + c.slice(1)
  }
  return USO_TEXTO[uso]
}
