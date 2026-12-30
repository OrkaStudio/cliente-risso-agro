/** Dónde se para cada uno de los cien fundadores, con aire alrededor del propio. Sin React, para probarlo. */
export const ANCHO = 320
export const PASO = 16
export const FILA = 23
/** Una persona, parada en el centro. */
export const PERSONA = 'M0-7.4a3.1 3.1 0 1 1 0 6.2a3.1 3.1 0 0 1 0-6.2ZM-5.3 6.6V5.3a5.3 5.3 0 0 1 10.6 0V6.6Z'
export const ALTO = FILA * 5 + 6
/** Hasta dónde se corren los de al lado. */
const CERCA = 72

export type Lugar = { x: number; y: number; /** Cuánto se corre para hacerle lugar. */ dx: number; dy: number; /** A cuánto está del propio. */ lejos: number }

const sitio = (i: number) => ({ x: (i % 20) * PASO + PASO / 2, y: Math.floor(i / 20) * FILA + FILA / 2 + 3 })

/** `propio`: de 0 a 99. En los bordes, el suyo se mete un poco para que el círculo entre entero. */
export function lugares(propio: number): Lugar[] {
  const s = sitio(propio)
  const c = { x: Math.min(ANCHO - 16, Math.max(16, s.x)), y: Math.min(ALTO - 17, Math.max(17, s.y)) }
  return Array.from({ length: 100 }, (_, i) => {
    const p = sitio(i)
    if (i === propio) return { ...p, dx: c.x - p.x, dy: c.y - p.y, lejos: 0 }
    const [ax, ay] = [p.x - c.x, p.y - c.y]
    const lejos = Math.hypot(ax, ay)
    if (lejos >= CERCA || lejos === 0) return { ...p, dx: 0, dy: 0, lejos }
    const empuje = 11 * (1 - lejos / CERCA)
    const x = Math.min(ANCHO - 6, Math.max(6, p.x + (ax / lejos) * empuje))
    const y = Math.min(ALTO - 9, Math.max(9, p.y + (ay / lejos) * empuje * 0.45))
    return { ...p, dx: x - p.x, dy: y - p.y, lejos }
  })
}
