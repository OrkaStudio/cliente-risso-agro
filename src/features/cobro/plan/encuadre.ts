/** Dónde cae cada cuadro del satélite y cada punto para que un campo entre justo en una caja. Sin red ni React. */
import type { LatLng } from '@/features/mapa/reglas'

const LADO = 256
const Z_MAX = 17 // el más cercano que Esri tiene en el campo

/** Web Mercator, en fracción del mundo (0 a 1). */
const mundo = ([lat, lng]: LatLng) => {
  const s = Math.sin((lat * Math.PI) / 180)
  return [(lng + 180) / 360, 0.5 - Math.log((1 + s) / (1 - s)) / (4 * Math.PI)] as const
}

export type Encuadre = { z: number; cuadros: { x: number; y: number; left: number; top: number; lado: number }[]; xy: (p: LatLng) => [number, number] }

export function encuadre(puntos: LatLng[], { w, h }: { w: number; h: number }, m: { arriba: number; abajo: number; izq: number; der: number }): Encuadre | null {
  if (!puntos.length || w <= 0 || h <= 0) return null
  const p = puntos.map(mundo)
  const xs = p.map((q) => q[0]), ys = p.map((q) => q[1])
  const [x0, x1, y0, y1] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)]
  const util = { w: Math.max(w - m.izq - m.der, 1), h: Math.max(h - m.arriba - m.abajo, 1) }
  // Píxeles que mide el mundo entero. Un campo chico no se acerca más de lo que la foto aguanta.
  const escala = Math.min(util.w / Math.max(x1 - x0, 1e-9), util.h / Math.max(y1 - y0, 1e-9), LADO * 2 ** (Z_MAX + 1))
  const z = Math.max(0, Math.min(Z_MAX, Math.ceil(Math.log2(escala / LADO) + 0.5)))
  const lado = escala / 2 ** z
  const ox = m.izq + util.w / 2 - ((x0 + x1) / 2) * escala
  const oy = m.arriba + util.h / 2 - ((y0 + y1) / 2) * escala
  const cuadros: Encuadre['cuadros'] = []
  for (let x = Math.floor(-ox / lado); x * lado + ox < w; x++)
    for (let y = Math.floor(-oy / lado); y * lado + oy < h; y++) cuadros.push({ x, y, left: x * lado + ox, top: y * lado + oy, lado })
  return { z, cuadros, xy: (q) => { const [a, b] = mundo(q); return [a * escala + ox, b * escala + oy] } }
}

/** Dónde escribir adentro de un potrero: el punto más lejos de todos sus lados, y cuánto lugar hay (en píxeles). */
export function lugarParaEscribir(p: [number, number][]): { x: number; y: number; radio: number } {
  const xs = p.map((q) => q[0]), ys = p.map((q) => q[1])
  const [x0, x1, y0, y1] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)]
  let mejor = { x: (x0 + x1) / 2, y: (y0 + y1) / 2, radio: 0 }
  const N = 24
  for (let i = 1; i < N; i++)
    for (let j = 1; j < N; j++) {
      const x = x0 + ((x1 - x0) * i) / N, y = y0 + ((y1 - y0) * j) / N
      let adentro = false, cerca = Infinity
      for (let a = 0, b = p.length - 1; a < p.length; b = a++) {
        const [ax, ay] = p[a], [bx, by] = p[b]
        if (ay > y !== by > y && x < ((bx - ax) * (y - ay)) / (by - ay) + ax) adentro = !adentro
        const l = (bx - ax) ** 2 + (by - ay) ** 2
        const t = l ? Math.max(0, Math.min(1, ((x - ax) * (bx - ax) + (y - ay) * (by - ay)) / l)) : 0
        cerca = Math.min(cerca, Math.hypot(x - ax - t * (bx - ax), y - ay - t * (by - ay)))
      }
      if (adentro && cerca > mejor.radio) mejor = { x, y, radio: cerca }
    }
  return mejor
}

/** Para qué usa cada potrero, tenga o no animales hoy (Lau, 28/12). Claros y transparentes: abajo se ve el campo. */
export const COLOR_DE_USO = { ganadero: '#ffb02e', agricola: '#a9e04f', descanso: '#8aa5c4' } as const
