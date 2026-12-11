/**
 * Los detalles que se ofrecen con un toque al anotar en el celular, según la
 * categoría elegida (auditoría del 7/12, MOV-06: con «Impuestos» ofrecía
 * Gasoil, Repuestos, Veterinaria…). Primero lo que ya se escribió en esa
 * categoría en este teléfono (lo más usado arriba); después, los de siempre
 * de esa categoría. Sin categoría elegida, no se sugiere nada.
 */

/** Los de siempre, por categoría de la semilla (`categoria_movimiento`). */
const DE_SIEMPRE: [RegExp, string[]][] = [
  [/impuesto/, ['Inmobiliario', 'Ingresos brutos', 'Ganancias', 'Tasa vial', 'Autónomos']],
  [/bancari/, ['Comisión', 'Intereses', 'Mantenimiento de cuenta']],
  [/combustible/, ['Gasoil', 'Nafta', 'Lubricantes']],
  [/veterinari|medicament/, ['Vacunas', 'Antiparasitario', 'Antibiótico', 'Visita del veterinario']],
  [/compra de hacienda/, ['Terneros', 'Vaquillonas', 'Toros', 'Flete', 'Comisión']],
  [/venta de hacienda/, ['Terneros', 'Novillos', 'Vacas', 'Vaquillonas']],
  [/semilla/, ['Soja', 'Maíz', 'Trigo', 'Girasol', 'Pasturas']],
  [/venta de cosecha/, ['Soja', 'Maíz', 'Trigo', 'Girasol']],
  [/maquinaria|labores/, ['Repuestos', 'Siembra', 'Cosecha', 'Pulverización', 'Taller']],
  [/fertilizante|agroquimic/, ['Urea', 'Fosfato', 'Glifosato', 'Herbicida', 'Insecticida']],
  [/alquiler/, ['Cuota del alquiler', 'Pastaje']],
  [/infraestructura|electric/, ['Alambrado', 'Ferretería', 'Molino', 'Corrales', 'Luz']],
]

const MAX = 6

/** Sin mayúsculas ni tildes, para comparar nombres. */
const llano = (s: string) =>
  s
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .trim()

/** Los de siempre de una categoría, por su nombre (las propias de la empresa pueden no tener). */
export function detallesDeSiempre(categoriaNombre: string): string[] {
  const n = llano(categoriaNombre)
  return DE_SIEMPRE.find(([re]) => re.test(n))?.[1] ?? []
}

/** Una descripción guardada se arma uniendo los detalles con « · ». */
export const SEPARADOR = ' · '

export function detallesSugeridos(
  categoria: { id: string; nombre: string } | null | undefined,
  historial: readonly { categoria_id: string; descripcion: string | null }[],
): string[] {
  if (!categoria) return []
  const usos = new Map<string, { texto: string; veces: number }>()
  for (const h of historial) {
    if (h.categoria_id !== categoria.id || !h.descripcion) continue
    for (const parte of h.descripcion.split(SEPARADOR)) {
      const texto = parte.trim()
      // Un detalle largo es una nota de esa vez, no algo que se repite.
      if (!texto || texto.length > 30) continue
      const clave = llano(texto)
      const u = usos.get(clave)
      if (u) u.veces++
      else usos.set(clave, { texto, veces: 1 })
    }
  }
  const usados = [...usos.values()].sort((a, b) => b.veces - a.veces).map((u) => u.texto)
  const todos: string[] = []
  const vistos = new Set<string>()
  for (const t of [...usados, ...detallesDeSiempre(categoria.nombre)]) {
    const clave = llano(t)
    if (vistos.has(clave)) continue
    vistos.add(clave)
    todos.push(t)
  }
  return todos.slice(0, MAX)
}
