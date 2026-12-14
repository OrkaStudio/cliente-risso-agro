/**
 * El punto más adentro de un polígono (el más lejos de sus bordes), para poner el nombre.
 * El centro de un potrero en L cae en el borde o afuera (Lau, 14/12); éste, nunca.
 * Búsqueda en grilla y después más fina alrededor del mejor: alcanza para potreros.
 */
type P = [number, number]

function adentro(p: P, pol: P[]): boolean {
  let si = false
  for (let i = 0, j = pol.length - 1; i < pol.length; j = i++) {
    const [yi, xi] = pol[i]!
    const [yj, xj] = pol[j]!
    if (yi > p[0] !== yj > p[0] && p[1] < ((xj - xi) * (p[0] - yi)) / (yj - yi) + xi) si = !si
  }
  return si
}

function distBorde(p: P, pol: P[], kx: number): number {
  let min = Infinity
  for (let i = 0, j = pol.length - 1; i < pol.length; j = i++) {
    const ax = pol[j]![1] * kx, ay = pol[j]![0], bx = pol[i]![1] * kx, by = pol[i]![0]
    const px = p[1] * kx, py = p[0]
    const dx = bx - ax, dy = by - ay
    const t = dx || dy ? Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / (dx * dx + dy * dy))) : 0
    min = Math.min(min, Math.hypot(px - (ax + t * dx), py - (ay + t * dy)))
  }
  return min
}

export function puntoAdentro(pol: P[]): P {
  if (pol.length < 3) return pol[0] ?? [0, 0]
  const lats = pol.map((p) => p[0]), lons = pol.map((p) => p[1])
  const kx = Math.cos(((Math.min(...lats) + Math.max(...lats)) / 2) * (Math.PI / 180))
  let s = Math.min(...lats), n = Math.max(...lats), o = Math.min(...lons), e = Math.max(...lons)
  let mejor: P = [(s + n) / 2, (o + e) / 2]
  let d = adentro(mejor, pol) ? distBorde(mejor, pol, kx) : -1
  for (let vuelta = 0; vuelta < 3; vuelta++) {
    const pasos = 24
    for (let i = 0; i <= pasos; i++)
      for (let j = 0; j <= pasos; j++) {
        const p: P = [s + ((n - s) * i) / pasos, o + ((e - o) * j) / pasos]
        if (!adentro(p, pol)) continue
        const dp = distBorde(p, pol, kx)
        if (dp > d) { d = dp; mejor = p }
      }
    // Más fino alrededor del mejor.
    const dy = (n - s) / 8, dx = (e - o) / 8
    s = mejor[0] - dy; n = mejor[0] + dy; o = mejor[1] - dx; e = mejor[1] + dx
  }
  return mejor
}
