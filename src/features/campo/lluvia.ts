/**
 * La lluvia por semana y por zona (Lau, 14/12, muestra B).
 *
 * - Zonas: los campos a menos de 25 km entre sí comparten el clima del modelo,
 *   así que van juntos; campos lejos (Las Flores y Misiones) son zonas aparte.
 * - Semanas: las 4 que terminan ayer (lo que llovió) y la que arranca hoy (el
 *   pronóstico). Cada una dice su rango de días: «16 al 22 nov».
 */

export type Lugar = { id: string; nombre: string; ubicacion: { lat: number; lon: number }; localidad?: string | null }
export type Zona = { clave: string; campos: Lugar[]; ubicacion: { lat: number; lon: number } }
export type Semana = { desde: string; hasta: string; mm: number; pronostico: boolean }

const CERCA_KM = 25

function km(a: { lat: number; lon: number }, b: { lat: number; lon: number }) {
  const r = Math.PI / 180
  const x = (b.lon - a.lon) * r * Math.cos(((a.lat + b.lat) / 2) * r)
  const y = (b.lat - a.lat) * r
  return Math.sqrt(x * x + y * y) * 6371
}

/** Agrupa los campos por cercanía, en el orden en que vienen. */
export function zonasDe(lugares: Lugar[]): Zona[] {
  const zonas: Zona[] = []
  for (const l of lugares) {
    const z = zonas.find((z) => z.campos.some((c) => km(c.ubicacion, l.ubicacion) <= CERCA_KM))
    if (z) z.campos.push(l)
    else zonas.push({ clave: l.id, campos: [l], ubicacion: l.ubicacion })
  }
  for (const z of zonas) {
    const n = z.campos.length
    z.ubicacion = { lat: z.campos.reduce((s, c) => s + c.ubicacion.lat, 0) / n, lon: z.campos.reduce((s, c) => s + c.ubicacion.lon, 0) / n }
  }
  return zonas
}

/** El pueblo de la zona, si alguno de sus campos lo tiene cargado (el que más se repite). Sin eso, null: no se inventa. */
export function pueblo(z: Zona): string | null {
  const cuenta = new Map<string, number>()
  for (const c of z.campos) if (c.localidad?.trim()) cuenta.set(c.localidad.trim(), (cuenta.get(c.localidad.trim()) ?? 0) + 1)
  return [...cuenta].sort((a, b) => b[1] - a[1])[0]?.[0] ?? null
}

/** «Toimil», «Toimil y La Porteña», «Toimil, La Porteña y 2 más». */
export function nombreDeZona(z: Zona): string {
  const n = z.campos.map((c) => c.nombre)
  if (n.length === 1) return n[0]!
  if (n.length === 2) return `${n[0]} y ${n[1]}`
  if (n.length === 3) return `${n[0]}, ${n[1]} y ${n[2]}`
  return `${n[0]}, ${n[1]} y ${n.length - 2} más`
}

/** Las 4 semanas que terminan ayer y la que empieza hoy. Sin dato de un día, no se inventa: cuenta 0. */
export function semanasDe(pasado: { fecha: string; mm: number }[], dias: { fecha: string; lluviaMm: number }[], hoy: string): Semana[] {
  const mmDe = new Map(pasado.map((d) => [d.fecha, d.mm]))
  const futuro = new Map(dias.map((d) => [d.fecha, d.lluviaMm]))
  const semanas: Semana[] = []
  for (let k = 4; k >= 1; k--) {
    const desde = sumar(hoy, -7 * k)
    const hasta = sumar(hoy, -7 * k + 6)
    let mm = 0
    for (let i = 0; i < 7; i++) mm += mmDe.get(sumar(desde, i)) ?? 0
    semanas.push({ desde, hasta, mm, pronostico: false })
  }
  let mm = 0
  for (let i = 0; i < 7; i++) mm += futuro.get(sumar(hoy, i)) ?? 0
  semanas.push({ desde: hoy, hasta: sumar(hoy, 6), mm, pronostico: true })
  return semanas
}

const MESES = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic']

/** El rango en dos renglones: días («16 al 22») y mes («nov», o «nov · dic» si cruza). */
export function rango(desde: string, hasta: string): { dias: string; mes: string } {
  const [, m1, d1] = desde.split('-').map(Number)
  const [, m2, d2] = hasta.split('-').map(Number)
  const mes = m1 === m2 ? MESES[m1! - 1]! : `${MESES[m1! - 1]} · ${MESES[m2! - 1]}`
  return { dias: `${d1} al ${d2}`, mes }
}

/** YYYY-MM-DD + n días (al mediodía: sin saltos por horario). */
export function sumar(ymd: string, n: number): string {
  const d = new Date(`${ymd}T12:00:00Z`)
  d.setUTCDate(d.getUTCDate() + n)
  return d.toISOString().slice(0, 10)
}
