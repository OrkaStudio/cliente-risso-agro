// Estirar los potreros hasta el borde nuevo (Lau, 15/12): cuando el borde del campo se agranda, la franja nueva
// no va entera a un potrero. Se corta prolongando las divisiones entre potreros hasta el borde, y cada pedazo
// va al potrero que tiene al lado. Sin React ni red.
import { dividir } from '@/features/campos/tropero/dividir'
import { adentroDe, compartidas, hectareasDe, restar, unirAParte, votos, type LatLng } from './reglas'

type Potrero = { id: string; nombre: string; poligono: LatLng[] }

const K = 111_320
/** Metros entre dos puntos cercanos. */
function metros([a, b]: LatLng, [c, d]: LatLng): number {
  const k = Math.cos(((a + c) / 2) * (Math.PI / 180))
  return Math.hypot((c - a) * K, (d - b) * K * k)
}
/** Metros de un punto al lado p–q. */
function aLado(pt: LatLng, p: LatLng, q: LatLng): number {
  const k = Math.cos(pt[0] * (Math.PI / 180))
  const [x, y] = [(pt[1] - p[1]) * k, pt[0] - p[0]]
  const [dx, dy] = [(q[1] - p[1]) * k, q[0] - p[0]]
  const t = Math.max(0, Math.min(1, (x * dx + y * dy) / (dx * dx + dy * dy || 1)))
  return Math.hypot(x - t * dx, y - t * dy) * K
}

/** El punto del lado p–q más cerca de pt. */
function alPie(pt: LatLng, p: LatLng, q: LatLng): LatLng {
  const k = Math.cos(pt[0] * (Math.PI / 180))
  const [x, y] = [(pt[1] - p[1]) * k, pt[0] - p[0]]
  const [dx, dy] = [(q[1] - p[1]) * k, q[0] - p[0]]
  const t = Math.max(0, Math.min(1, (x * dx + y * dy) / (dx * dx + dy * dy || 1)))
  return [p[0] + t * (q[0] - p[0]), p[1] + t * (q[1] - p[1])]
}
const lados = (pol: LatLng[]) => pol.map((p, i) => [p, pol[(i + 1) % pol.length]!] as const)
/** Metros de un punto al borde de un dibujo. */
const alBorde = (pt: LatLng, pol: LatLng[]) => Math.min(...lados(pol).map(([p, q]) => aLado(pt, p, q)))

/**
 * Dónde se corta la franja: recorriendo su borde, cada vez que el potrero que tiene pegado cambia (del 4C al 5C),
 * una línea corta cruza la franja hasta el borde nuevo por el camino más corto. Así cada potrero se estira «hacia
 * afuera» por su lado, aunque entre los potreros haya una rendija o sus esquinas no coincidan (Lau, 15/12).
 */
export function cortes(franja: LatLng[], potreros: Potrero[], _viejas?: LatLng[][]): [LatLng, LatLng][] {
  void _viejas
  const ring = franja
  const TOCA = 4
  const pegado = ring.map((pt) => {
    let mejor: { id: string; d: number } | null = null
    for (const p of potreros) {
      const d = alBorde(pt, p.poligono)
      if (d < TOCA && (!mejor || d < mejor.d)) mejor = { id: p.id, d }
    }
    return mejor?.id ?? null
  })
  // Los lados de afuera: los que no están pegados a ningún potrero (el borde nuevo).
  const afuera = lados(ring).filter(([p, q]) => {
    const m: LatLng = [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2]
    return potreros.every((x) => alBorde(m, x.poligono) >= TOCA)
  })
  if (!afuera.length) return []
  const r: [LatLng, LatLng][] = []
  const n = ring.length
  for (let i = 0; i < n; i++) {
    const a = pegado[i]
    const b = pegado[(i + 1) % n]
    if (!a || !b || a === b) continue
    // Dónde cambia, sobre ese lado: el punto que está igual de cerca de los dos.
    const pa = potreros.find((x) => x.id === a)!.poligono
    const pb = potreros.find((x) => x.id === b)!.poligono
    let [lo, hi] = [ring[i]!, ring[(i + 1) % n]!]
    for (let k = 0; k < 30; k++) {
      const m: LatLng = [(lo[0] + hi[0]) / 2, (lo[1] + hi[1]) / 2]
      if (alBorde(m, pa) <= alBorde(m, pb)) lo = m
      else hi = m
    }
    const desde = lo
    let fin: LatLng | null = null
    let dist = Infinity
    for (const [p, q] of afuera) {
      const f = alPie(desde, p, q)
      const m = metros(desde, f)
      if (m > 1 && m < dist) [fin, dist] = [f, m]
    }
    if (fin && !r.some(([x]) => metros(x, desde) < 3)) r.push([desde, fin])
  }
  return r
}

/**
 * Mete medio metro adentro del potrero los puntos de la pieza que están sobre su borde: así se pisan un poco y la
 * unión da un solo dibujo aunque haya una rendija de milímetros entre los dos (lo de adentro ya era del potrero).
 */
function pegar(pieza: LatLng[], a: LatLng[]): LatLng[] {
  const c: LatLng = [a.reduce((x, p) => x + p[0], 0) / a.length, a.reduce((x, p) => x + p[1], 0) / a.length]
  return pieza.map((pt) => {
    if (alBorde(pt, a) > 1.5) return pt
    const m = metros(pt, c) || 1
    return [pt[0] + ((c[0] - pt[0]) / m) * 0.5, pt[1] + ((c[1] - pt[1]) / m) * 0.5] as LatLng
  })
}

/**
 * Sin puntos repetidos: la resta de polígonos deja vértices a milímetros uno del otro, y una línea que pasa por
 * ahí cuenta como varios cruces (la división se negaba con «cruza de más»).
 */
function limpiar(pol: LatLng[]): LatLng[] {
  const r: LatLng[] = []
  for (const pt of pol) if (!r.length || metros(r[r.length - 1]!, pt) > 0.5) r.push(pt)
  while (r.length > 3 && metros(r[0]!, r[r.length - 1]!) <= 0.5) r.pop()
  return r
}

/**
 * Reparte la franja entre los potreros que la tocan: cada pedazo, al potrero de al lado. Devuelve los potreros
 * estirados (cada uno con su dibujo nuevo) y lo que no tocaba a ninguno, que queda sin potrero.
 */
export function estirarHastaElBorde(franja: LatLng[], potreros: Potrero[], viejas: LatLng[][]): { estirados: Map<string, LatLng[]>; sobra: LatLng[][] } {
  let piezas: LatLng[][] = [limpiar(franja)]
  for (const [p, fin] of cortes(franja, potreros, viejas)) {
    const medio: LatLng = [(p[0] + fin[0]) / 2, (p[1] + fin[1]) / 2]
    const i = piezas.findIndex((x) => adentroDe(medio, x))
    if (i < 0) continue
    // Un poco más larga en las dos puntas, para que cruce el borde de la pieza de lado a lado.
    const largo = metros(p, fin)
    const mas = (x: LatLng, y: LatLng): LatLng => [y[0] + ((y[0] - x[0]) / largo) * 1.5, y[1] + ((y[1] - x[1]) / largo) * 1.5]
    const d = dividir(piezas[i]!, [mas(fin, p), mas(p, fin)])
    if (d.ok) piezas = [...piezas.slice(0, i), ...d.piezas, ...piezas.slice(i + 1)]
  }
  const estirados = new Map<string, LatLng[]>()
  const sobra: LatLng[][] = []
  for (const pieza of piezas) {
    if (hectareasDe(pieza) < 0.01) continue
    const v = votos(pieza, potreros)
    const orden = [...v.entries()].sort((a, b) => b[1] - a[1]).map(([id]) => id)
    let puesto = false
    for (const id of orden) {
      const base = estirados.get(id) ?? potreros.find((x) => x.id === id)!.poligono
      const u = unirAParte(pieza, base) ?? unirAParte(pegar(pieza, base), base)
      if (u) {
        estirados.set(id, u)
        puesto = true
        break
      }
    }
    if (!puesto) sobra.push(pieza)
  }
  return { estirados, sobra }
}

export type CambioDePotrero = {
  /** Lo que el potrero deja libre: si se devuelve, a quién va cada pedazo; si no, queda sin potrero. */
  libres: LatLng[][]
  devueltos: Map<string, LatLng[]>
  /** A qué vecinos les saca lugar, cuánto, y cómo les queda (null: los tapa o los parte, no se puede). */
  tomados: { id: string; nombre: string; ha: number; queda: LatLng[] | null; partes?: LatLng[][] }[]
}

/**
 * Corregir el borde de un potrero mueve el alambrado con sus vecinos (Lau, 15/12): lo que deja libre se les
 * devuelve a los de al lado (o queda sin potrero) y lo que les saca se les descuenta. Sin React ni red.
 */
/**
 * Acerca al alambrado los puntos de un dibujo que quedaron a menos de `tope` metros (Lau, 15/12: nadie
 * hace clic justo sobre el alambrado, y un potrero a 10 m del borde quedaba «en el medio» del otro).
 * Primero a una esquina cercana; si no, al lado más cercano.
 */
export function pegarAlAlambrado(dibujo: LatLng[], anillos: LatLng[][], tope = 30): LatLng[] {
  return dibujo.map((pt) => {
    let mejor: { d: number; a: LatLng } | null = null
    for (const r of anillos)
      for (const v of r) {
        const d = metros(pt, v)
        if (d <= tope && (!mejor || d < mejor.d)) mejor = { d, a: v }
      }
    if (mejor) return mejor.a
    for (const r of anillos)
      for (let i = 0; i < r.length; i++) {
        const [p, q] = [r[i]!, r[(i + 1) % r.length]!]
        const d = aLado(pt, p, q)
        if (d <= tope && (!mejor || d < mejor.d)) mejor = { d, a: alPie(pt, p, q) }
      }
    return mejor?.a ?? pt
  }).filter((pt, i, xs) => i === 0 || metros(pt, xs[i - 1]!) > 0.5)
}

/**
 * El dibujo para cortar a los otros: los puntos que quedaron sobre un alambrado se pasan medio metro
 * hacia afuera. Pegado justo sobre la línea, el redondeo lo deja milímetros adentro y el otro potrero
 * quedaba con un agujero en vez de recortado (Lau, 15/12). Lo que se guarda es el dibujo pegado.
 */
export function paraCortar(dibujo: LatLng[], anillos: LatLng[][], afuera = 0.6): LatLng[] {
  const c: LatLng = [dibujo.reduce((a, p) => a + p[0], 0) / dibujo.length, dibujo.reduce((a, p) => a + p[1], 0) / dibujo.length]
  return dibujo.map((pt) => {
    const sobre = anillos.some((r) => r.some((p, i) => aLado(pt, p, r[(i + 1) % r.length]!) < 0.05))
    if (!sobre) return pt
    const m = metros(pt, c) || 1
    return [pt[0] + ((pt[0] - c[0]) / m) * afuera, pt[1] + ((pt[1] - c[1]) / m) * afuera] as LatLng
  })
}

/** Metros de contorno de un polígono. */
const perimetro = (pol: LatLng[]) => lados(pol).reduce((t, [p, q]) => t + metros(p, q), 0)
/** Metros de ancho medio: el de una tira larga es su ancho de verdad. */
const anchoMedio = (pol: LatLng[]) => (2 * hectareasDe(pol) * 10_000) / (perimetro(pol) || 1)

/**
 * Un hilo: una tira de pocos metros de ancho, que sale de dibujar dos veces el mismo alambrado. Nadie tiene un
 * potrero así (30/12: a una clienta le quedaron cuatro, de 0 a 0,4 ha y hasta 1.150 m de largo).
 */
export const esHilo = (pol: LatLng[], ancho = 8): boolean => anchoMedio(pol) < ancho

export function cambioDePotrero(nuevo: LatLng[], viejo: LatLng[], otros: Potrero[]): CambioDePotrero {
  const libres = restar(viejo, [nuevo]).map(limpiar).filter((x) => x.length >= 3 && hectareasDe(x) >= 0.05)
  const tomados = otros.flatMap((o): CambioDePotrero['tomados'] => {
    const todo = restar(o.poligono, [nuevo]).map(limpiar).filter((x) => x.length >= 3 && hectareasDe(x) >= 0.01)
    const suma = (xs: LatLng[][]) => xs.reduce((a, x) => a + hectareasDe(x), 0)
    const entero = hectareasDe(o.poligono)
    const ha = entero - suma(todo)
    // Lo que de verdad se pisan: si el dibujo cae entero adentro, el resto tiene un agujero que no se puede
    // guardar (sólo queda el anillo de afuera y parecería que no le saca nada). Eso es partirlo: no va.
    const pisa = compartidas(nuevo, o.poligono)
    if (pisa - ha > 0.05) return [{ id: o.id, nombre: o.nombre, ha: pisa, queda: null }]
    if (ha < 0.05) return []
    // Los hilos que sobran contra el alambrado no son pedazos de potrero: no se preguntan ni se guardan. Quedan
    // libres un momento y `cerrarRendijas` los suma al de al lado. Si todo lo que sobra son hilos, lo tapa entero.
    const resto = todo.filter((x) => !esHilo(x))
    if (!resto.length) return [{ id: o.id, nombre: o.nombre, ha: entero, queda: null }]
    // Partido en pedazos: no hay un «cómo queda», pero se dicen los pedazos (el más grande primero).
    const partes = resto.length > 1 ? [...resto].sort((a, b) => hectareasDe(b) - hectareasDe(a)) : undefined
    return [{ id: o.id, nombre: o.nombre, ha: entero - suma(resto), queda: resto.length === 1 ? resto[0]! : null, partes }]
  })
  // Los que reciben: los vecinos tal como quedan después de lo que se les saca.
  const vecinos = otros.map((o) => ({ ...o, poligono: tomados.find((t) => t.id === o.id)?.queda ?? o.poligono }))
  const devueltos = new Map<string, LatLng[]>()
  for (const l of libres) {
    const cerca = vecinos.filter((v) => unirAParte(l, devueltos.get(v.id) ?? v.poligono))
    if (!cerca.length) continue
    const r = estirarHastaElBorde(l, cerca.map((v) => ({ ...v, poligono: devueltos.get(v.id) ?? v.poligono })), [viejo])
    for (const [id, u] of r.estirados) devueltos.set(id, u)
  }
  return { libres, devueltos, tomados }
}

/**
 * Las rendijas sin potrero: tiras finitas (menos de `ancho` metros de ancho medio) o pedacitos que quedan entre
 * potreros, o entre un potrero y el borde, porque los dibujos no coinciden justo. No son tierra sin potrero: son
 * el mismo alambrado dibujado dos veces (Lau, 15/12: «no tiene sentido ese espacio en el medio»).
 */
export function rendijas(partes: LatLng[][], potreros: Potrero[], ancho = 8): LatLng[][] {
  const libres = partes.flatMap((p) => restar(p, potreros.map((x) => x.poligono)))
  return libres.filter((r) => {
    const m2 = hectareasDe(r) * 10_000
    if (m2 < 100) return false // invisibles: ni se ven ni suman
    return m2 < 500 || esHilo(r, ancho)
  })
}

/** Cada rendija va al potrero de al lado (si toca a varios, se reparte). Devuelve sólo los que cambian. */
export function cerrarRendijas(partes: LatLng[][], potreros: Potrero[]): Map<string, LatLng[]> {
  const cambian = new Map<string, LatLng[]>()
  let actuales = potreros
  for (const r of rendijas(partes, potreros)) {
    const { estirados } = estirarHastaElBorde(r, actuales, [])
    for (const [id, u] of estirados) {
      cambian.set(id, u)
      actuales = actuales.map((p) => (p.id === id ? { ...p, poligono: u } : p))
    }
  }
  return cambian
}
