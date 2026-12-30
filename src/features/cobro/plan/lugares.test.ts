import { describe, expect, it } from 'vitest'
import { ALTO, ANCHO, lugares } from './lugares'

describe('lugares', () => {
  it.each([0, 19, 37, 50, 80, 99])('con el lugar %i entran los cien y nadie queda abajo del propio', (propio) => {
    const l = lugares(propio)
    const [cx, cy] = [l[propio]!.x + l[propio]!.dx, l[propio]!.y + l[propio]!.dy]
    expect(cx).toBeGreaterThanOrEqual(16)
    expect(cx).toBeLessThanOrEqual(ANCHO - 16)
    expect(l).toHaveLength(100)
    l.forEach((p, i) => {
      const [x, y] = [p.x + p.dx, p.y + p.dy]
      expect(x).toBeGreaterThanOrEqual(5)
      expect(x).toBeLessThanOrEqual(ANCHO - 5)
      expect(y).toBeLessThanOrEqual(ALTO - 8)
      if (i !== propio) expect(Math.hypot(x - cx, y - cy)).toBeGreaterThan(17)
    })
  })
})
