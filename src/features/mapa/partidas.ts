// Un campo con varias partidas (Grancar, 07/12: «tienen 1 mismo campo con
// diferentes número de partida»). Cada partida del catastro es una parcela; el
// campo es el borde que forman juntas. Sin React ni red: se prueba en
// partidas.test.ts con parcelas reales de ARBA.
//
// En ARBA los caminos rurales no son parcelas: dos partidas del mismo campo
// separadas por un camino quedan a 15–40 m (medido en Las Flores el 07/12, 32
// de 114 pares vecinos). Por eso se unen también las que están a menos de
// CAMINO metros, cubriendo el camino. Más lejos, es otro pedazo: no se une.
import area from '@turf/area'
import union from '@turf/union'
import { featureCollection, polygon as turfPolygon } from '@turf/helpers'
import type { LatLng } from './reglas'

/** El ancho máximo de un camino entre dos partidas del mismo campo. */
export const CAMINO = 50

export type Partida = { partida: string; ha: number; anillo: LatLng[] }

export type Union =
  | { ok: true; borde: LatLng[] }
  /** `sueltas`: las que quedan lejos del resto; `metros`: a cuánto de la más cercana. */
  | { ok: false; sueltas: { partida: string; metros: number }[] }

type XY = [number, number]

/** Metros planos alrededor de una latitud: alcanza para distancias de un campo. */
function plano(lat0: number) {
  const kx = 111_320 * Math.cos((lat0 * Math.PI) / 180)
  const ky = 110_540
  return {
    a: ([lat, lng]: LatLng): XY => [lng * kx, lat * ky],
    de: ([x, y]: XY): LatLng => [y / ky, x / kx],
  }
}

function alSegmento(p: XY, a: XY, b: XY): XY {
  const dx = b[0] - a[0]
  const dy = b[1] - a[1]
  const l = dx * dx + dy * dy
  const t = l === 0 ? 0 : Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / l))
  return [a[0] + t * dx, a[1] + t * dy]
}

const dist = (p: XY, q: XY) => Math.hypot(p[0] - q[0], p[1] - q[1])

/** El punto del borde de `r` más cercano a `p`. */
function masCerca(p: XY, r: XY[]): XY {
  let mejor = r[0]!
  for (let i = 0; i < r.length; i++) {
    const q = alSegmento(p, r[i]!, r[(i + 1) % r.length]!)
    if (dist(p, q) < dist(p, mejor)) mejor = q
  }
  return mejor
}

function adentro(p: XY, r: XY[]): boolean {
  let si = false
  for (let i = 0, j = r.length - 1; i < r.length; j = i++) {
    const [xi, yi] = r[i]!
    const [xj, yj] = r[j]!
    if (yi > p[1] !== yj > p[1] && p[0] < ((xj - xi) * (p[1] - yi)) / (yj - yi) + xi) si = !si
  }
  return si
}

/** Distancia entre dos parcelas (0 si se tocan o se pisan). */
function separacion(a: XY[], b: XY[]): number {
  if (a.some((p) => adentro(p, b)) || b.some((p) => adentro(p, a))) return 0
  let m = Infinity
  for (const p of a) m = Math.min(m, dist(p, masCerca(p, b)))
  for (const p of b) m = Math.min(m, dist(p, masCerca(p, a)))
  return m
}

/** Envolvente convexa (cadena monótona). */
function envolvente(ps: XY[]): XY[] {
  const xs = [...ps].sort((p, q) => p[0] - q[0] || p[1] - q[1])
  if (xs.length < 3) return xs
  const giro = (o: XY, a: XY, b: XY) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0])
  const abajo: XY[] = []
  for (const p of xs) {
    while (abajo.length >= 2 && giro(abajo[abajo.length - 2]!, abajo[abajo.length - 1]!, p) <= 0) abajo.pop()
    abajo.push(p)
  }
  const arriba: XY[] = []
  for (const p of [...xs].reverse()) {
    while (arriba.length >= 2 && giro(arriba[arriba.length - 2]!, arriba[arriba.length - 1]!, p) <= 0) arriba.pop()
    arriba.push(p)
  }
  return [...abajo.slice(0, -1), ...arriba.slice(0, -1)]
}

/**
 * El tramo de camino entre dos parcelas cercanas: la envolvente de los puntos de
 * cada una que miran a la otra y de su proyección enfrente. null si no hay tramo.
 */
function puente(a: XY[], b: XY[], d: number): XY[] | null {
  const margen = d + 15
  const ps: XY[] = []
  for (const [r, otro] of [
    [a, b],
    [b, a],
  ] as const) {
    for (const p of r) {
      const q = masCerca(p, otro)
      const l = dist(p, q)
      if (l > margen || l === 0) continue
      // Un metro hacia adentro de cada parcela: el tramo las pisa y la unión no deja una rendija.
      const u: XY = [(q[0] - p[0]) / l, (q[1] - p[1]) / l]
      ps.push([p[0] - u[0], p[1] - u[1]], [q[0] + u[0], q[1] + u[1]])
    }
  }
  const h = envolvente(ps)
  return h.length >= 3 ? h : null
}

function anilloTurf(r: XY[], de: (p: XY) => LatLng): number[][] {
  const xs = r.map((p) => {
    const [lat, lng] = de(p)
    return [lng, lat]
  })
  xs.push([...xs[0]!])
  return xs
}

/**
 * Las partidas de un campo → su borde. Se unen las que se tocan y las que tienen
 * un camino en el medio; si alguna queda lejos del resto, no se une y se dice cuál.
 * La primera de la lista manda: las sueltas son las que no llegan a su grupo.
 */
export function unirPartidas(partidas: Partida[]): Union {
  const validas = partidas.filter((p) => p.anillo.length >= 3)
  if (validas.length === 0) return { ok: false, sueltas: [] }
  if (validas.length === 1) return { ok: true, borde: validas[0]!.anillo }

  const { a, de } = plano(validas[0]!.anillo[0]![0])
  const rs = validas.map((p) => p.anillo.map(a))
  const n = rs.length
  const sep: number[][] = rs.map((r, i) => rs.map((s, k) => (i === k ? 0 : k < i ? NaN : separacion(r, s))))
  for (let i = 0; i < n; i++) for (let k = 0; k < i; k++) sep[i]![k] = sep[k]![i]!

  // El grupo de la primera: las que se alcanzan saltando de a un camino.
  const grupo = new Set([0])
  for (let cambio = true; cambio; ) {
    cambio = false
    for (let i = 0; i < n; i++)
      if (!grupo.has(i) && [...grupo].some((k) => sep[i]![k]! <= CAMINO)) {
        grupo.add(i)
        cambio = true
      }
  }
  if (grupo.size < n) {
    const sueltas = validas.flatMap((p, i) =>
      grupo.has(i) ? [] : [{ partida: p.partida, metros: Math.round(Math.min(...[...grupo].map((k) => sep[i]![k]!))) }],
    )
    return { ok: false, sueltas }
  }

  const piezas = rs.map((r) => turfPolygon([anilloTurf(r, de)]))
  for (let i = 0; i < n; i++)
    for (let k = i + 1; k < n; k++) {
      const d = sep[i]![k]!
      if (d > 0.5 && d <= CAMINO) {
        const p = puente(rs[i]!, rs[k]!, d)
        if (p) piezas.push(turfPolygon([anilloTurf(p, de)]))
      }
    }

  try {
    const u = union(featureCollection(piezas))
    if (!u) return { ok: false, sueltas: [] }
    const g = u.geometry
    const anillos = g.type === 'Polygon' ? [g.coordinates[0]!] : g.coordinates.map((pol) => pol[0]!)
    // Sin huecos: el cruce de dos caminos entre cuatro partidas queda adentro del campo.
    // Si la unión dejó pedazos sueltos (un puente que no alcanzó), se queda el grande sólo
    // si los otros son astillas; si no, no se puede armar un solo borde.
    const medidas = anillos.map((r) => ({ r, ha: area(turfPolygon([r])) / 10_000 }))
    medidas.sort((x, y) => y.ha - x.ha)
    const total = medidas.reduce((s, x) => s + x.ha, 0)
    if (medidas[0]!.ha < total * 0.99) return { ok: false, sueltas: [] }
    return { ok: true, borde: medidas[0]!.r.slice(0, -1).map(([lng, lat]) => [lat!, lng!] as LatLng) }
  } catch {
    return { ok: false, sueltas: [] }
  }
}

/** La suma de las partidas, como la dice la boleta. */
export const haDePartidas = (ps: Partida[]) => Math.round(ps.reduce((s, p) => s + p.ha, 0) * 100) / 100
