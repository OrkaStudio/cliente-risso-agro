import { describe, expect, it } from 'vitest'
import { detallePotreros } from './plan-uso'

describe('detallePotreros (CFG-03)', () => {
  it('dice cuántos de todos los potreros tienen hacienda', () => {
    expect(detallePotreros(13, 26)).toBe('en 13 de los 26 potreros')
    expect(detallePotreros(1, 26)).toBe('en 1 de los 26 potreros')
  })
  it('si están en todos, no repite el número', () => {
    expect(detallePotreros(26, 26)).toBe('en los 26 potreros')
    expect(detallePotreros(1, 1)).toBe('en su único potrero')
  })
  it('sin hacienda en ningún potrero, no hay detalle', () => {
    expect(detallePotreros(0, 26)).toBeNull()
  })
  it('sin el total (todavía cargando), dice sólo los ocupados', () => {
    expect(detallePotreros(13, 0)).toBe('en 13 potreros')
    expect(detallePotreros(1, 0)).toBe('en 1 potrero')
  })
})
