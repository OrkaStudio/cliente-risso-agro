import { describe, expect, it } from 'vitest'
import { hectareasDe, type LatLng } from './reglas'
import { unirPartidas, haDePartidas, type Partida } from './partidas'
import arba from './partidas.arba.json'

// Parcelas reales del WFS de GeoARBA (Las Flores, partido 058), bajadas el 07/12.
const P = (n: string) => (arba as unknown as Record<string, Partida>)[n]!

describe('un campo con varias partidas (07/12)', () => {
  it('una sola partida: su borde, como siempre', () => {
    const r = unirPartidas([P('058-001401')])
    expect(r).toEqual({ ok: true, borde: P('058-001401').anillo })
  })

  it('dos que se tocan: un solo borde con las dos superficies', () => {
    const r = unirPartidas([P('058-001401'), P('058-002226')])
    expect(r.ok).toBe(true)
    if (!r.ok) return
    const suma = hectareasDe(P('058-001401').anillo) + hectareasDe(P('058-002226').anillo)
    expect(hectareasDe(r.borde)).toBeCloseTo(suma, 0)
  })

  it('con un camino en el medio (15 m): un solo borde que cubre el camino', () => {
    for (const [a, b] of [
      ['058-000449', '058-006580'],
      ['058-002179', '058-001191'],
    ] as const) {
      const r = unirPartidas([P(a), P(b)])
      expect(r.ok, `${a} + ${b}`).toBe(true)
      if (!r.ok) continue
      const suma = hectareasDe(P(a).anillo) + hectareasDe(P(b).anillo)
      const unido = hectareasDe(r.borde)
      expect(unido).toBeGreaterThan(suma)
      // El camino suma poco: nunca un 15 % más que las partidas.
      expect(unido).toBeLessThan(suma * 1.15)
    }
  })

  it('tres en cadena, cada una a un camino de la otra: un solo borde', () => {
    // 000449 —15 m— 006580 —26 m— 005326, aunque 000449 y 005326 estén a 165 m.
    const r = unirPartidas([P('058-000449'), P('058-006580'), P('058-005326')])
    expect(r.ok).toBe(true)
  })

  it('una que queda lejos (165 m): no se une y se dice cuál y a cuánto', () => {
    const r = unirPartidas([P('058-000449'), P('058-005326')])
    expect(r).toEqual({ ok: false, sueltas: [{ partida: '058-005326', metros: expect.any(Number) }] })
    if (r.ok) return
    expect(r.sueltas[0]!.metros).toBeGreaterThan(150)
  })

  it('el orden no cambia el borde de las que se unen', () => {
    const a = unirPartidas([P('058-001401'), P('058-002226')])
    const b = unirPartidas([P('058-002226'), P('058-001401')])
    if (!a.ok || !b.ok) throw new Error('debían unirse')
    expect(hectareasDe(a.borde)).toBeCloseTo(hectareasDe(b.borde), 3)
  })

  it('la misma partida dos veces no duplica la superficie', () => {
    const r = unirPartidas([P('058-001401'), P('058-001401')])
    if (!r.ok) throw new Error('debía unirse')
    expect(hectareasDe(r.borde)).toBeCloseTo(hectareasDe(P('058-001401').anillo), 1)
  })

  it('sin partidas válidas no inventa un borde', () => {
    expect(unirPartidas([])).toEqual({ ok: false, sueltas: [] })
    expect(unirPartidas([{ partida: 'x', ha: 0, anillo: [[0, 0]] as LatLng[] }])).toEqual({ ok: false, sueltas: [] })
  })

  it('la suma de la boleta', () => {
    expect(haDePartidas([P('058-001401'), P('058-002226')])).toBe(10.32)
  })
})
