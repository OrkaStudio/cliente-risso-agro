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

/**
 * Las partes del campo: la primera, la más grande (va en `contorno`); las otras,
 * las que quedan separadas (`otras_partes`). `lejos`: a cuántos metros queda cada
 * otra parte de la principal, para decirlo.
 */
export type Partes = {
  partes: LatLng[][]
  lejos: number[]
  /** Las que quedan a más de LEJISIMOS de la parte principal: casi seguro un número mal escrito u otro campo. */
  lejanas: { partida: string; metros: number }[]
}

/**
 * Más lejos que esto no es un pedazo del mismo campo: es un número mal escrito (otro partido)
 * u otro establecimiento (Lau, 07/12: una partida de otro partido a 279 km).
 */
export const LEJISIMOS = 10_000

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
 * Las partidas de un campo → sus partes. Se unen en una parte las que se tocan y
 * las que tienen un camino en el medio; las que quedan más lejos son otra parte
 * del mismo campo (Lau, 07/12: «que sea un mismo campo aunque esté separado»).
 * null si no hay ninguna partida con borde.
 */
export function unirPartidas(partidas: Partida[]): Partes | null {
  const validas = partidas.filter((p) => p.anillo.length >= 3)
  if (validas.length === 0) return null
  if (validas.length === 1) return { partes: [validas[0]!.anillo], lejos: [], lejanas: [] }

  const { a, de } = plano(validas[0]!.anillo[0]![0])
  const rs = validas.map((p) => p.anillo.map(a))
  const n = rs.length
  const sep: number[][] = rs.map(() => rs.map(() => 0))
  for (let i = 0; i < n; i++) for (let k = i + 1; k < n; k++) sep[i]![k] = sep[k]![i]! = separacion(rs[i]!, rs[k]!)

  // Grupos: las que se alcanzan saltando de a un camino.
  const grupoDe = rs.map((_, i) => i)
  const raiz = (i: number): number => (grupoDe[i] === i ? i : (grupoDe[i] = raiz(grupoDe[i]!)))
  for (let i = 0; i < n; i++) for (let k = i + 1; k < n; k++) if (sep[i]![k]! <= CAMINO) grupoDe[raiz(i)] = raiz(k)
  const grupos = new Map<number, number[]>()
  for (let i = 0; i < n; i++) grupos.set(raiz(i), [...(grupos.get(raiz(i)) ?? []), i])

  const partes: { anillos: LatLng[][]; miembros: number[] }[] = []
  for (const miembros of grupos.values()) {
    // Una partida sola queda tal cual vino del catastro.
    if (miembros.length === 1) {
      partes.push({ anillos: [validas[miembros[0]!]!.anillo], miembros })
      continue
    }
    const piezas = miembros.map((i) => turfPolygon([anilloTurf(rs[i]!, de)]))
    for (const i of miembros)
      for (const k of miembros) {
        const d = sep[i]![k]!
        if (i < k && d > 0.5 && d <= CAMINO) {
          const p = puente(rs[i]!, rs[k]!, d)
          if (p) piezas.push(turfPolygon([anilloTurf(p, de)]))
        }
      }
    let anillos: number[][][]
    try {
      const u = piezas.length === 1 ? piezas[0]! : union(featureCollection(piezas))
      if (!u) continue
      const g = u.geometry
      // Sin huecos: el cruce de dos caminos entre cuatro partidas queda adentro del campo.
      anillos = g.type === 'Polygon' ? [g.coordinates[0]!] : g.coordinates.map((pol) => pol[0]!)
    } catch {
      anillos = miembros.map((i) => anilloTurf(rs[i]!, de))
    }
    // Si un puente no alcanzó a unir, quedan como partes aparte (nunca se pierde una partida).
    const conArea = anillos.map((r) => ({ r, ha: area(turfPolygon([r])) / 10_000 })).filter((x) => x.ha > 0.01)
    partes.push({ anillos: conArea.map((x) => x.r.slice(0, -1).map(([lng, lat]) => [lat!, lng!] as LatLng)), miembros })
  }

  const todas = partes.flatMap((p) => p.anillos).map((r) => ({ r, ha: hectareas(r) }))
  todas.sort((x, y) => y.ha - x.ha)
  if (todas.length === 0) return null
  const principal = todas[0]!.r.map(a)
  return {
    partes: todas.map((x) => x.r),
    lejos: todas.slice(1).map((x) => Math.round(separacion(principal, x.r.map(a)))),
    lejanas: validas.flatMap((p, i) => {
      const metros = separacion(principal, rs[i]!)
      return metros > LEJISIMOS ? [{ partida: p.partida, metros: Math.round(metros) }] : []
    }),
  }
}

const hectareas = (r: LatLng[]) => area(turfPolygon([[...r.map(([lat, lng]) => [lng, lat]), [r[0]![1], r[0]![0]]]])) / 10_000

/** La suma de las partidas, como la dice la boleta. */
export const haDePartidas = (ps: Partida[]) => Math.round(ps.reduce((s, p) => s + p.ha, 0) * 100) / 100

/**
 * ¿Cae en la provincia de Buenos Aires (donde está el catastro de ARBA)? Un rectángulo aproximado:
 * sirve para los campos cargados antes de pedir la provincia. Si toca un borde y no es, ARBA no
 * encuentra la parcela y se avisa como siempre.
 */
export const enBuenosAires = (lat: number, lon: number) => lat >= -41.1 && lat <= -33.2 && lon >= -63.4 && lon <= -56.6
