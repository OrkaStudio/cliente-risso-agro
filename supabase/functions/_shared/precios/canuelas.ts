// Lector de la tabla «Precios por Categoría» del Mercado Agroganadero de
// Cañuelas (haciinfo000502). Lo usa la edge function `precio-novillo`.
//
// EXT-01 (auditoría del 7/12, TASK-081/082): la tabla escribe las cabezas con
// punto de miles («1.095»). El lector anterior pedía `(\d+)` y salteaba toda
// fila de 1.000 cabezas o más, incluida la fila del total; entonces promediaba
// lo que quedaba y el gordo salía más barato los días de remate grande
// (01/12: $3.601,51 contra $3.938,48 de Cañuelas). Este lector sigue el que se
// probó contra 10 remates reales (17/11–04/12) en la spec
// `2026-12-08-precios-hacienda-en-la-barra` del cerebro.

export type Categoria = { nombre: string; promedio: number; cabezas: number }
export type Novillos = { valor: number; cabezas: number; categorias: Categoria[] }

/** El gordo sólo vale con 300 novillos o más: la regla con la que Cañuelas calcula el INMAG. */
export const MIN_NOVILLOS = 300

/** «3.938,480» → 3938.48 · «1.095» → 1095 */
export const num = (s: string) => Number(s.replace(/\./g, '').replace(',', '.'))

const NUM_DEC = String.raw`([\d.]+,\d{3})`
const NUM_ENT = String.raw`([\d.]+)`

/**
 * Lee el bloque NOVILLOS hasta su fila de total
 * («------- ... <promedio general> <cabezas> $...») y sus filas
 * («NOVILLOS <nombre> <mín> <máx> <promedio> <mediana> <cabezas> $...»).
 * Devuelve null si no hay bloque o no hay fila de total: mejor sin precio
 * (la app cae a la carga manual) que con uno armado a medias.
 */
export function leerNovillos(html: string): Novillos | null {
  const texto = html.replace(/<[^>]+>/g, ' ').replace(/&nbsp;/g, ' ').replace(/\s+/g, ' ')
  const bloque = texto.match(new RegExp(String.raw`\bNOVILLOS\b.*?-{5,}[\s-]*${NUM_DEC}\s+${NUM_ENT}\s+\$`))
  if (!bloque) return null
  const valor = num(bloque[1]!)
  const cabezas = num(bloque[2]!)
  if (!Number.isFinite(valor) || valor <= 0 || !Number.isFinite(cabezas)) return null
  const filas = [
    ...bloque[0].matchAll(
      new RegExp(String.raw`\bNOVILLOS\s+(.+?)\s+${NUM_DEC}\s+${NUM_DEC}\s+${NUM_DEC}\s+${NUM_DEC}\s+${NUM_ENT}\s+\$`, 'g'),
    ),
  ]
  const categorias: Categoria[] = filas.map((m) => ({
    nombre: `Novillos ${m[1]!.trim()}`,
    promedio: num(m[4]!),
    cabezas: num(m[6]!),
  }))
  return { valor: Math.round(valor * 100) / 100, cabezas, categorias }
}

/** El promedio de novillos de ese remate, o null si no hubo o fueron menos de MIN_NOVILLOS. */
export function gordoDelRemate(html: string): Novillos | null {
  const n = leerNovillos(html)
  return n && n.cabezas >= MIN_NOVILLOS ? n : null
}

const RUBROS = ['NOVILLOS', 'NOVILLITOS', 'VAQUILLONAS', 'VACAS', 'TOROS', 'MEJ'] as const
type Rubro = typeof RUBROS[number]
export type CotizacionCanuelas = { rubro: Rubro; valor: number; cabezas: number }

const esRubro = (s: string): s is Rubro => RUBROS.some((rubro) => rubro === s)

/** Lee los totales de la tabla. Cada total pertenece al último bloque que lo precede. */
export function leerCotizaciones(html: string): CotizacionCanuelas[] {
  const cotizaciones: CotizacionCanuelas[] = []
  let rubro: Rubro | null = null
  for (const [, fila] of html.matchAll(/<tr\b[^>]*>([\s\S]*?)<\/tr\s*>/gi)) {
    const celdas = [...fila!.matchAll(/<td\b[^>]*>([\s\S]*?)<\/td\s*>/gi)]
      .map(([, celda]) => celda!.replace(/<[^>]+>/g, ' ').replace(/&nbsp;/gi, ' ').trim())
    if (celdas[0]) {
      const nombre = celdas[0].split(/\s+/, 1)[0]!.toUpperCase()
      rubro = esRubro(nombre) ? nombre : null
      continue
    }
    if (!rubro || celdas[1] || celdas[2] || !celdas[6]?.startsWith('$')) continue
    if (!/^[\d.]+,\d{3}$/.test(celdas[3] ?? '') || !/^[\d.]+$/.test(celdas[5] ?? '')) continue
    const valor = num(celdas[3]!)
    const cabezas = num(celdas[5]!)
    if (Number.isFinite(valor) && valor > 0 && Number.isInteger(cabezas) && cabezas > 0) {
      cotizaciones.push({ rubro, valor: Math.round(valor * 100) / 100, cabezas })
    }
    rubro = null
  }
  return cotizaciones
}
