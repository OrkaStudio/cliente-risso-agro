// Estirar los potreros hasta el borde nuevo (Lau, 15/12): cuando el borde del campo se agranda, la franja nueva
// no va entera a un potrero. Se corta prolongando las divisiones entre potreros hasta el borde, y cada pedazo
// va al potrero que tiene al lado. Sin React ni red.
import { dividir } from '@/features/campos/tropero/dividir'
import { adentroDe, hectareasDe, restar, unirAParte, votos, type LatLng } from './reglas'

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
const sobreBorde = (pt: LatLng, pol: LatLng[], tol: number) => pol.some((p, i) => aLado(pt, p, pol[(i + 1) % pol.length]!) < tol)

/** Dónde corta por primera vez el segmento a–b al borde del dibujo, más allá de `desde` metros de a. */
function salida(a: LatLng, b: LatLng, pol: LatLng[], desde: number): LatLng | null {
  let mejor: LatLng | null = null
  let dist = Infinity
  for (let i = 0; i < pol.length; i++) {
    const [c, d] = [pol[i]!, pol[(i + 1) % pol.length]!]
    const den = (b[0] - a[0]) * (d[1] - c[1]) - (b[1] - a[1]) * (d[0] - c[0])
    if (Math.abs(den) < 1e-18) continue
    const t = ((c[0] - a[0]) * (d[1] - c[1]) - (c[1] - a[1]) * (d[0] - c[0])) / den
    const u = ((c[0] - a[0]) * (b[1] - a[1]) - (c[1] - a[1]) * (b[0] - a[0])) / den
    if (t < 0 || t > 1 || u < 0 || u > 1) continue
    const pt: LatLng = [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]
    const m = metros(a, pt)
    if (m > desde && m < dist) [mejor, dist] = [pt, m]
  }
  return mejor
}

/**
 * Las líneas de corte: donde dos potreros que tocan la franja se dividen y la división llega al borde viejo,
 * esa división sigue derecho hasta el borde nuevo.
 */
export function cortes(franja: LatLng[], potreros: Potrero[], viejas: LatLng[][]): [LatLng, LatLng][] {
  const r: [LatLng, LatLng][] = []
  const vistos: LatLng[] = []
  for (const a of potreros)
    for (const b of potreros) {
      if (a.id >= b.id) continue
      const ring = a.poligono
      const comp = ring.map((pt) => sobreBorde(pt, b.poligono, 2))
      ring.forEach((p, i) => {
        if (!comp[i]) return
        // La punta de la división: sobre el borde viejo y pegada a la franja.
        if (!viejas.some((v) => sobreBorde(p, v, 5)) || !sobreBorde(p, franja, 5)) return
        if (vistos.some((x) => metros(x, p) < 3)) return
        // El punto anterior de la división, adentro del campo: da la dirección.
        const q = [ring[(i + ring.length - 1) % ring.length]!, ring[(i + 1) % ring.length]!].find((x, j) => comp[(i + (j ? 1 : ring.length - 1)) % ring.length] && metros(x, p) > 1)
        if (!q) return
        const largo = metros(q, p)
        const lejos: LatLng = [p[0] + ((p[0] - q[0]) / largo) * 5000, p[1] + ((p[1] - q[1]) / largo) * 5000]
        const fin = salida(p, lejos, franja, 1)
        if (!fin) return
        vistos.push(p)
        r.push([p, fin])
      })
    }
  return r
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
    const d = dividir(piezas[i]!, [p, fin])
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
      const u = unirAParte(pieza, base)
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
  tomados: { id: string; nombre: string; ha: number; queda: LatLng[] | null }[]
}

/**
 * Corregir el borde de un potrero mueve el alambrado con sus vecinos (Lau, 15/12): lo que deja libre se les
 * devuelve a los de al lado (o queda sin potrero) y lo que les saca se les descuenta. Sin React ni red.
 */
export function cambioDePotrero(nuevo: LatLng[], viejo: LatLng[], otros: Potrero[]): CambioDePotrero {
  const libres = restar(viejo, [nuevo]).map(limpiar).filter((x) => x.length >= 3 && hectareasDe(x) >= 0.05)
  const tomados = otros.flatMap((o) => {
    const resto = restar(o.poligono, [nuevo]).map(limpiar).filter((x) => x.length >= 3 && hectareasDe(x) >= 0.01)
    const ha = hectareasDe(o.poligono) - resto.reduce((a, x) => a + hectareasDe(x), 0)
    if (ha < 0.05) return []
    return [{ id: o.id, nombre: o.nombre, ha, queda: resto.length === 1 ? resto[0]! : null }]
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
