import { describe, expect, it } from 'vitest'
import type { LatLng } from '@/features/mapa/reglas'
import { encuadre, lugarParaEscribir } from './encuadre'

const CAMPO: LatLng[] = [[-37.1, -57.2], [-37.1, -57.15], [-37.14, -57.15], [-37.14, -57.2]]
const M = { arriba: 70, izq: 40, der: 20, abajo: 16 }

describe('el campo entra justo en la caja', () => {
  for (const c of [{ w: 620, h: 260 }, { w: 288, h: 210 }]) {
    it(`en ${c.w}×${c.h} queda adentro y el satélite lo cubre todo`, () => {
      const e = encuadre(CAMPO, c, M)!
      for (const p of CAMPO) {
        const [x, y] = e.xy(p)
        expect(x).toBeGreaterThanOrEqual(M.izq - 0.01)
        expect(x).toBeLessThanOrEqual(c.w - M.der + 0.01)
        expect(y).toBeGreaterThanOrEqual(M.arriba - 0.01)
        expect(y).toBeLessThanOrEqual(c.h - M.abajo + 0.01)
      }
      expect(Math.min(...e.cuadros.map((t) => t.left))).toBeLessThanOrEqual(0)
      expect(Math.max(...e.cuadros.map((t) => t.left + t.lado))).toBeGreaterThanOrEqual(c.w)
      expect(Math.max(...e.cuadros.map((t) => t.top + t.lado))).toBeGreaterThanOrEqual(c.h)
      expect(e.cuadros.length).toBeLessThan(40)
    })
  }
  it('sin puntos no hay nada que encuadrar', () => expect(encuadre([], { w: 100, h: 100 }, M)).toBeNull())
  it('un lote de una hectárea no pide una foto que no existe', () => expect(encuadre([[-37.1, -57.2], [-37.101, -57.199]], { w: 620, h: 260 }, M)!.z).toBeLessThanOrEqual(17))
})

describe('lugarParaEscribir', () => {
  it('en un cuadrado, el medio', () => {
    const r = lugarParaEscribir([[0, 0], [100, 0], [100, 100], [0, 100]])
    expect(r.x).toBeCloseTo(50, 0)
    expect(r.radio).toBeCloseTo(50, 0)
  })
  it('en una L no cae afuera, donde caería el promedio', () => {
    const r = lugarParaEscribir([[0, 0], [30, 0], [30, 100], [130, 100], [130, 130], [0, 130]])
    expect(r.x <= 30 || r.y >= 100).toBe(true)
    expect(r.radio).toBeGreaterThan(10)
  })
})
