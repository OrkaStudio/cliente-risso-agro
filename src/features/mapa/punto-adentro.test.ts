import { describe, expect, it } from 'vitest'
import { puntoAdentro } from './punto-adentro'

describe('punto adentro', () => {
  it('en una L cae adentro y lejos del borde, no en el centro del recuadro', () => {
    // L: brazo vertical (0..10 x 0..2) y horizontal (0..2 x 0..10). El centro del recuadro (5,5) queda afuera.
    const l: [number, number][] = [[0, 0], [10, 0], [10, 2], [2, 2], [2, 10], [0, 10]]
    const [y, x] = puntoAdentro(l)
    expect(y < 2 || x < 2).toBe(true)
    expect(y).toBeGreaterThan(0.5)
    expect(x).toBeGreaterThan(0.5)
  })
  it('en un cuadrado, el centro', () => {
    const [y, x] = puntoAdentro([[0, 0], [4, 0], [4, 4], [0, 4]])
    expect(y).toBeCloseTo(2, 0)
    expect(x).toBeCloseTo(2, 0)
  })
})
