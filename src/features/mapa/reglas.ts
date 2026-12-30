// Mapa del campo (spec «Troppero para código», sección 3): las reglas, sin
// React ni red. Se prueban solas en reglas.test.ts.
import area from '@turf/area'
import difference from '@turf/difference'
import intersect from '@turf/intersect'
import union from '@turf/union'
import { featureCollection, polygon as turfPolygon } from '@turf/helpers'

/** [lat, lng], como se guarda en la base (jsonb). */
export type LatLng = [number, number]

export type PotreroMapa = {
  id: string
  nombre: string
  /** Lo que se cargó en el onboarding. */
  hectareas: number | null
  poligono: LatLng[] | null
  cabezas: number
  /** «60 cabezas», «Trigo», «En descanso»: lo que ayuda a reconocerlo. */
  que: string
  /** Lo que tiene, para el color en el mapa (el mismo que el ejemplo). */
  tipo?: 'hacienda' | 'sembrado' | 'descanso' | 'vacio'
}

export type CampoMapa = {
  id: string
  nombre: string
  provincia: string
  /** Su color en la app (el mismo índice de siempre). */
  colorIdx?: number | null
  /** El pueblo que se puso en el alta: «Chascomús». */
  localidad?: string | null
  lat: number | null
  lon: number | null
  hectareas: number | null
  /** La parte principal del borde (la única, casi siempre). */
  contorno: LatLng[] | null
  /** Las partes separadas del mismo campo (varias partidas que no se tocan, 07/12). */
  otrasPartes?: LatLng[][]
  /** Las partidas del catastro que lo forman, si salió del catastro. */
  partidas?: { partida: string; ha: number }[] | null
  potreros: PotreroMapa[]
}

/** Todas las partes del borde del campo: la principal y las separadas. Vacío sin borde. */
export function partesDe(c: { contorno: LatLng[] | null; otrasPartes?: LatLng[][] }): LatLng[][] {
  return c.contorno ? [c.contorno, ...(c.otrasPartes ?? [])] : []
}

/** Hectáreas del campo según su borde: todas sus partes. */
export const hectareasDelBorde = (partes: LatLng[][]) => partes.reduce((s, p) => s + hectareasDe(p), 0)

// ===== Geometría =====

function anillo(p: LatLng[]): number[][] {
  const r = p.map(([lat, lng]) => [lng, lat])
  const [a, b] = [r[0]!, r[r.length - 1]!]
  if (a[0] !== b[0] || a[1] !== b[1]) r.push([...a])
  return r
}

/** Hectáreas de un anillo cerrado de turf. Una línea que va y vuelve (A, B, A) no encierra nada: turf la rechaza con un error. */
export const haDeAnillo = (r: number[][]) => (r.length < 4 ? 0 : area(turfPolygon([r])) / 10_000)

/** Hectáreas de un dibujo. */
export function hectareasDe(p: LatLng[]): number {
  return p.length < 3 ? 0 : haDeAnillo(anillo(p))
}

/** «unas 312 ha»: redondeado como lo diría alguien. */
export function haRedondo(n: number): number {
  return n >= 20 ? Math.round(n) : Math.round(n * 10) / 10
}

/** Como se lee: «8,5», «1.015». */
export const haTexto = (n: number) => n.toLocaleString('es-AR', { maximumFractionDigits: 1 })

/** Hectáreas que dos dibujos comparten. */
export function compartidas(a: LatLng[], b: LatLng[]): number {
  try {
    const i = intersect(featureCollection([turfPolygon([anillo(a)]), turfPolygon([anillo(b)])]))
    return i ? area(i) / 10_000 : 0
  } catch {
    return 0
  }
}

/** Se pisa con otro potrero ya dibujado (más del 10 % del más chico). */
export function pisaA(dibujo: LatLng[], otros: PotreroMapa[]): PotreroMapa | null {
  const ha = hectareasDe(dibujo)
  for (const o of otros) {
    if (!o.poligono) continue
    const c = compartidas(dibujo, o.poligono)
    if (c > Math.min(ha, hectareasDe(o.poligono)) * 0.1) return o
  }
  return null
}

/**
 * La parte del campo que pisa un dibujo nuevo (más del 10 % del más chico), o -1.
 * Una parte dibujada a mano va separada de las otras: si cae encima, es la misma.
 */
export function pisaParte(dibujo: LatLng[], partes: LatLng[][]): number {
  const ha = hectareasDe(dibujo)
  return partes.findIndex((p) => compartidas(dibujo, p) > Math.min(ha, hectareasDe(p)) * 0.1)
}

/**
 * Lo dibujado pegado a una parte del campo (la toca o se pisa con ella): las dos juntas, como un solo borde
 * (Lau, 14/12: «Sumar otra parte» pegada al campo agranda el campo, no se rechaza). null si quedan separadas.
 */
export function unirAParte(dibujo: LatLng[], parte: LatLng[]): LatLng[] | null {
  if (dibujo.length < 3 || parte.length < 3) return null
  try {
    const u = union(featureCollection([turfPolygon([anillo(dibujo)]), turfPolygon([anillo(parte)])]))
    if (!u || u.geometry.type !== 'Polygon') return null
    // Sólo el anillo de afuera: un hueco que quede entre los dos dibujos se cierra.
    return u.geometry.coordinates[0]!.slice(0, -1).map(([lng, lat]) => [lat!, lng!] as LatLng)
  } catch {
    return null
  }
}

/** Los anillos de afuera de un resultado de turf (Polygon o MultiPolygon), como [lat, lng]. */
function anillosDe(g: { type: string; coordinates: unknown } | null | undefined): LatLng[][] {
  if (!g) return []
  const polis = (g.type === 'Polygon' ? [g.coordinates] : g.type === 'MultiPolygon' ? g.coordinates : []) as number[][][][]
  return polis.map((pol) => pol[0]!.slice(0, -1).map(([lng, lat]) => [lat!, lng!] as LatLng))
}

/**
 * `a` menos todos los `b`, en pedazos. La resta se hace sobre la figura entera, con sus huecos, y recién al
 * final se pasa a anillos: restando pedazo por pedazo, un potrero que quedaba rodeado de tierra todavía sin
 * restar se volvía un hueco que se perdía, y su lugar contaba como libre (15/12: Toimil daba 17,7 ha sin
 * potrero con los potreros cubriendo todo el borde).
 */
export function restar(a: LatLng[], bs: LatLng[][]): LatLng[][] {
  if (!hectareasDe(a)) return []
  let queda: ReturnType<typeof difference> | ReturnType<typeof turfPolygon> = turfPolygon([anillo(a)])
  for (const b of bs) {
    if (!queda) break
    if (b.length < 3) continue
    try {
      queda = difference(featureCollection([queda, turfPolygon([anillo(b)])]))
    } catch {
      /* un dibujo roto no se resta */
    }
  }
  return anillosDe(queda?.geometry)
}

/** Metros entre dos puntos cercanos (alcanza para decir si un punto está sobre un borde). */
function metros([a, b]: LatLng, [c, d]: LatLng): number {
  const k = Math.cos(((a + c) / 2) * (Math.PI / 180))
  return Math.hypot((c - a) * 111_320, (d - b) * 111_320 * k)
}

/** Metros de un punto al lado p–q. */
function aLado(pt: LatLng, p: LatLng, q: LatLng): number {
  const k = Math.cos(pt[0] * (Math.PI / 180))
  const [x, y] = [(pt[1] - p[1]) * k, pt[0] - p[0]]
  const [dx, dy] = [(q[1] - p[1]) * k, q[0] - p[0]]
  const t = Math.max(0, Math.min(1, (x * dx + y * dy) / (dx * dx + dy * dy || 1)))
  return Math.hypot(x - t * dx, y - t * dy) * 111_320
}

/** Si el punto está adentro del dibujo. */
export function adentroDe([lat, lng]: LatLng, pol: LatLng[]): boolean {
  let si = false
  for (let i = 0, j = pol.length - 1; i < pol.length; j = i++) {
    const [ai, oi] = pol[i]!
    const [aj, oj] = pol[j]!
    if (ai > lat !== aj > lat && lng < ((oj - oi) * (lat - ai)) / (aj - ai) + oi) si = !si
  }
  return si
}

/**
 * De qué potrero está más cerca cada parte de la franja, por área: se reparten puntos parejos
 * por la franja y cada uno vota por el potrero más cercano. Un hilo que roza un potrero a lo
 * largo pesa poco; el cuerpo de la franja decide.
 */
export function votos(pieza: LatLng[], potreros: { id: string; poligono: LatLng[] }[]): Map<string, number> {
  const lats = pieza.map((x) => x[0])
  const lngs = pieza.map((x) => x[1])
  const [s, n, o, e] = [Math.min(...lats), Math.max(...lats), Math.min(...lngs), Math.max(...lngs)]
  const v = new Map<string, number>()
  const N = 24
  for (let i = 0; i < N; i++)
    for (let j = 0; j < N; j++) {
      const pt: LatLng = [s + ((i + 0.5) / N) * (n - s), o + ((j + 0.5) / N) * (e - o)]
      if (!adentroDe(pt, pieza)) continue
      let mejor: string | null = null
      let dist = Infinity
      for (const p of potreros)
        for (let k = 0; k < p.poligono.length; k++) {
          const d = aLado(pt, p.poligono[k]!, p.poligono[(k + 1) % p.poligono.length]!)
          if (d < dist) [dist, mejor] = [d, p.id]
        }
      if (mejor) v.set(mejor, (v.get(mejor) ?? 0) + 1)
    }
  return v
}

/** Cuántos puntos de `a` caen sobre el borde de `b` (a menos de 2 m de un lado): cuánto se tocan. */
function puntosSobre(a: LatLng[], b: LatLng[]): number {
  let n = 0
  for (const pt of a) {
    for (let i = 0; i < b.length; i++) {
      const [p, q] = [b[i]!, b[(i + 1) % b.length]!]
      const largo = metros(p, q)
      // El punto está sobre el lado si ir por él no alarga el camino.
      if (metros(p, pt) + metros(pt, q) - largo < 2) {
        n++
        break
      }
    }
  }
  return n
}

export type Franja = {
  poligono: LatLng[]
  ha: number
  /** Los potreros de al lado: los que tienen cerca el cuerpo de la franja, del que más al que menos. */
  vecinos: { id: string; nombre: string }[]
  /** Todos los que la tocan, aunque sea poco: entre ellos se reparte al estirar. */
  tocan: { id: string; nombre: string }[]
}

/**
 * Lo que el borde nuevo deja sin potrero al agrandarse (Lau, 14/12: «si se reacomoda el borde se
 * deberían estirar los potreros»). Son los pedazos del campo que ningún potrero cubre y que tienen
 * algo del área nueva; incluyen el hilo que quedaba entre un potrero y el borde viejo, así lo que se
 * suma a un potrero queda pegado a él. Menos de `minHa` no cuenta.
 */
export function franjasNuevas(
  nuevas: LatLng[][],
  viejas: LatLng[][],
  potreros: { id: string; nombre: string; poligono: LatLng[] }[],
  minHa = 0.3,
): Franja[] {
  // Una parte separada recién sumada no es franja: tiene su propio paso («La parte nueva no tiene potreros»).
  const crecidas = nuevas.filter((n) => viejas.some((v) => compartidas(n, v) >= 0.05))
  const agregado = crecidas.flatMap((n) => restar(n, viejas)).filter((x) => hectareasDe(x) >= minHa)
  if (!agregado.length) return []
  const sinPotrero = crecidas.flatMap((n) => restar(n, potreros.map((p) => p.poligono)))
  return sinPotrero
    .filter((pieza) => hectareasDe(pieza) >= minHa && agregado.some((a) => compartidas(pieza, a) >= minHa))
    .map((pieza) => {
      // Los que la tocan, ordenados por cuánto de la franja les queda cerca. Uno que apenas la roza
      // (un hilo a lo largo del borde) no es «el de al lado»: menos de un cuarto de los votos, afuera.
      const tocan = potreros.filter((p) => puntosSobre(pieza, p.poligono) + puntosSobre(p.poligono, pieza) >= 2)
      const v = votos(pieza, tocan)
      const total = [...v.values()].reduce((a, b) => a + b, 0)
      const vecinos = tocan
        .map((p) => ({ id: p.id, nombre: p.nombre, votos: v.get(p.id) ?? 0 }))
        .filter((p) => total === 0 || p.votos * 4 >= total)
        .sort((a, b) => b.votos - a.votos)
        .map(({ id, nombre }) => ({ id, nombre }))
      return { poligono: pieza, ha: hectareasDe(pieza), vecinos, tocan: tocan.map(({ id, nombre }) => ({ id, nombre })) }
    })
}

/** Las partes sin la de la posición `i`: la que queda primera pasa a ser la principal. */
export function sinParte(partes: LatLng[][], i: number): LatLng[][] {
  return partes.filter((_, k) => k !== i)
}

/** Parte del dibujo que queda afuera del borde del campo (0 a 1), con todas sus partes. */
export function fueraDelBorde(dibujo: LatLng[], partes: LatLng[][]): number {
  const ha = hectareasDe(dibujo)
  if (ha === 0) return 0
  return Math.max(0, 1 - partes.reduce((s, p) => s + compartidas(dibujo, p), 0) / ha)
}

/**
 * Lo que queda de un dibujo adentro del borde del campo (la parte más grande), o null si
 * queda entero afuera. Al achicar el borde, los potreros que se salen se recortan (Lau, 14/12).
 */
export function recortarAlBorde(dibujo: LatLng[], partes: LatLng[][]): LatLng[] | null {
  let mejor: number[][] | null = null
  let mejorHa = 0
  for (const parte of partes) {
    try {
      const i = intersect(featureCollection([turfPolygon([anillo(dibujo)]), turfPolygon([anillo(parte)])]))
      if (!i) continue
      const anillos = i.geometry.type === 'Polygon' ? [i.geometry.coordinates[0]!] : i.geometry.coordinates.map((c) => c[0]!)
      for (const r of anillos) {
        const ha = haDeAnillo(r)
        if (ha > mejorHa) [mejor, mejorHa] = [r, ha]
      }
    } catch {
      continue
    }
  }
  if (!mejor) return null
  return mejor.slice(0, -1).map(([lng, lat]) => [lat!, lng!] as LatLng)
}

/** La esquina de más arriba a la izquierda del borde: ahí señala la mano. */
export function esquinaDe(p: LatLng[]): LatLng {
  return p.reduce((a, b) => (b[0] - b[1] > a[0] - a[1] ? b : a))
}

// ===== Qué potrero es (Tutorial · Qué potrero es / Cuál es) =====

export type Candidato = PotreroMapa & { parecido: boolean }

/**
 * Los potreros que faltan dibujar, del tamaño más parecido al dibujo al menos.
 * «Tamaño parecido»: hasta un 15 % de diferencia (los bordes dibujados a mano
 * nunca dan exacto).
 */
export function candidatos(faltan: PotreroMapa[], haDibujo: number): Candidato[] {
  return faltan
    .map((p) => {
      const ha = p.hectareas ?? 0
      return { ...p, parecido: ha > 0 && Math.abs(ha - haDibujo) <= Math.max(ha, haDibujo) * 0.15 }
    })
    .sort((a, b) => Math.abs((a.hectareas ?? 0) - haDibujo) - Math.abs((b.hectareas ?? 0) - haDibujo))
}

/**
 * Va elegido de entrada: el único que falta, o el único de tamaño parecido.
 * Si hay dos o más parecidos (o ninguno), que elija el productor.
 */
export function preseleccion(cs: Candidato[]): string | null {
  if (cs.length === 1) return cs[0]!.id
  const parecidos = cs.filter((c) => c.parecido)
  return parecidos.length === 1 ? parecidos[0]!.id : null
}

// ===== Dónde está cada campo =====

export type EstadoCampo =
  | { tipo: 'sin-borde' }
  | { tipo: 'sin-potreros' }
  | { tipo: 'faltan'; faltan: PotreroMapa[] }
  /** Una parte separada sin ningún potrero adentro (se sumó después, 10/12): `parte` es su posición. */
  | { tipo: 'parte-sin-potreros'; parte: number }
  | { tipo: 'listo' }

/**
 * Un potrero cuenta como dibujado si tiene su dibujo y cae dentro del borde del
 * campo (con más de la mitad afuera, quedó en otro lado: hay que redibujarlo).
 * Sin borde todavía, alcanza con tener el dibujo.
 */
export function dibujadoEn(p: PotreroMapa, partes: LatLng[][]): boolean {
  if (!p.poligono || p.poligono.length < 3) return false
  return partes.length === 0 || fueraDelBorde(p.poligono, partes) <= 0.5
}

/**
 * Las partes separadas del campo que no tienen ningún potrero adentro (sus posiciones).
 * Con una sola parte, o sin potreros dibujados, ninguna: eso ya lo dicen los otros estados.
 */
export function partesSinPotreros(c: { contorno: LatLng[] | null; otrasPartes?: LatLng[][]; potreros: PotreroMapa[] }): number[] {
  const partes = partesDe(c)
  if (partes.length < 2) return []
  const dibujos = c.potreros.flatMap((p) => (p.poligono && p.poligono.length >= 3 ? [p.poligono] : []))
  if (!dibujos.length) return []
  return partes.flatMap((parte, i) => (dibujos.some((d) => compartidas(d, parte) > Math.min(hectareasDe(d), hectareasDe(parte)) * 0.1) ? [] : [i]))
}

/**
 * Primero el borde, después cada potrero dibujado adentro (Lau, 30/10). Una parte que se
 * sumó sin potreros tampoco deja el campo terminado (Lau, 10/12).
 */
export function estadoDe(c: CampoMapa): EstadoCampo {
  if (!c.contorno) return { tipo: 'sin-borde' }
  if (c.potreros.length === 0) return { tipo: 'sin-potreros' }
  const faltan = c.potreros.filter((p) => !dibujadoEn(p, partesDe(c)))
  if (faltan.length) return { tipo: 'faltan', faltan }
  const solas = partesSinPotreros(c)
  return solas.length ? { tipo: 'parte-sin-potreros', parte: solas[0]! } : { tipo: 'listo' }
}

/**
 * El borde de un campo que no lo tiene pero sí todos sus potreros dibujados:
 * el contorno exterior de la unión de los potreros (el caso de Daniel: La
 * Porteña y Los Pampas). null si falta dibujar alguno o no se pueden unir.
 */
export function bordeDesdePotreros(potreros: PotreroMapa[]): LatLng[] | null {
  if (potreros.length === 0 || potreros.some((p) => !p.poligono || p.poligono.length < 3)) return null
  try {
    const todos = potreros.map((p) => turfPolygon([anillo(p.poligono!)]))
    const u = todos.length === 1 ? todos[0]! : union(featureCollection(todos))
    if (!u) return null
    const g = u.geometry
    // Si quedaron separados (potreros sueltos), el más grande; adentro, sólo el anillo de afuera.
    const anillos = g.type === 'Polygon' ? [g.coordinates[0]!] : g.coordinates.map((pol) => pol[0]!)
    const mayor = anillos.reduce((a, b) => (haDeAnillo(b) > haDeAnillo(a) ? b : a))
    return mayor.slice(0, -1).map(([lng, lat]) => [lat!, lng!] as LatLng)
  } catch {
    return null
  }
}

/** El campo por el que sigue: el primero que no está listo (null = todos listos). */
export function campoPendiente(cs: CampoMapa[]): CampoMapa | null {
  return cs.find((c) => estadoDe(c).tipo !== 'listo') ?? null
}

/** Nadie ubicó nada todavía: se muestra la bienvenida con el ejemplo. */
export function nadaUbicado(cs: CampoMapa[]): boolean {
  return cs.every((c) => !c.contorno)
}

/** Totales del mapa: hectáreas medidas (del borde), potreros y cabezas. */
export function totalesDelMapa(cs: CampoMapa[]): { hectareas: number; potreros: number; cabezas: number } {
  return {
    hectareas: Math.round(cs.reduce((s, c) => s + hectareasDelBorde(partesDe(c)), 0)),
    potreros: cs.reduce((s, c) => s + c.potreros.length, 0),
    cabezas: cs.reduce((s, c) => s + c.potreros.reduce((t, p) => t + p.cabezas, 0), 0),
  }
}

/**
 * Lo dibujado es el doble o más (o la mitad o menos) de lo cargado en el alta:
 * lo más probable es que el dibujo no siga el alambrado. Ahí lo primero es
 * ajustar el dibujo, no pisar el alta (Lau, 30/10: «lo corrijo» rompía datos).
 */
export function lejosDelAlta(medido: number, alta: number | null): boolean {
  if (alta === null || alta <= 0 || medido <= 0) return false
  const r = medido / alta
  return r >= 2 || r <= 0.5
}

/** «unas 6 veces», «la mitad»: cuánto se aleja, dicho como se diría. */
export function cuantoSeAleja(medido: number, alta: number): string {
  const r = medido / alta
  return r >= 2 ? `unas ${Math.round(r)} veces lo que cargaste` : r <= 0.5 ? `menos de la mitad de lo que cargaste` : ''
}

/** Lo medido en el borde contra lo cargado en el alta (Tutorial · Borde marcado). */
export function compararBorde(medido: number, alta: number | null): 'sin-alta' | 'coincide' | 'adentro' | 'afuera' | 'muy-distinto' {
  if (alta === null || alta <= 0) return 'sin-alta'
  const d = (medido - alta) / alta
  if (Math.abs(d) <= 0.05) return 'coincide'
  if (Math.abs(d) > 0.25) return 'muy-distinto'
  return d < 0 ? 'adentro' : 'afuera'
}
