import { describe, expect, it } from 'vitest'
import { fechasDePago, finEnAnios, mismaDuracion, vencimientosPosibles } from './alquiler'

describe('los pagos del alquiler', () => {
  it('van desde el próximo pago hasta que vence el contrato, inclusive', () => {
    expect(fechasDePago('2027-01-01', 3, '2027-10-01')).toEqual(['2027-01-01', '2027-04-01', '2027-07-01', '2027-10-01'])
    expect(fechasDePago('2027-01-01', 3, '2027-09-30')).toHaveLength(3)
  })
  it('un pago del 31 no se corre ni se queda en 28', () => {
    expect(fechasDePago('2026-12-31', 2, '2027-07-01')).toEqual(['2026-12-31', '2027-02-28', '2027-04-30', '2027-06-30'])
    expect(fechasDePago('2027-01-31', 1, '2027-03-31')).toEqual(['2027-01-31', '2027-02-28', '2027-03-31'])
  })
  it('si el contrato vence antes del próximo pago, no hay pagos', () => {
    expect(fechasDePago('2027-01-01', 1, '2026-12-31')).toEqual([])
  })
  it('un contrato por años tiene los pagos justos', () => {
    expect(finEnAnios('2027-01-01', 1)).toBe('2027-12-31')
    expect(fechasDePago('2027-01-01', 1, finEnAnios('2027-01-01', 1))).toHaveLength(12)
    expect(fechasDePago('2027-01-01', 6, finEnAnios('2027-01-01', 3))).toHaveLength(6)
  })
  it('los años se cuentan desde que empezó el contrato, sin ofrecer los que ya vencieron', () => {
    // Ferretti: empezó el 1/8/2025 y el próximo pago es el 1/2/2027.
    expect(vencimientosPosibles('2025-08-01', '2027-02-01')).toEqual([{ anios: 2, vence: '2027-07-31' }, { anios: 3, vence: '2028-07-31' }, { anios: 5, vence: '2030-07-31' }])
    expect(vencimientosPosibles('2010-01-01', '2027-02-01')).toEqual([])
  })
  it('si eligió «5 años», poner el inicio después lo mantiene en 5 años; una fecha a mano no se toca', () => {
    const antes = { desde: '2027-02-01', proximoPago: '2027-02-01' }
    const ahora = { desde: '2025-08-01', proximoPago: '2027-02-01' }
    expect(mismaDuracion('2032-01-31', antes, ahora)).toBe('2030-07-31')
    expect(mismaDuracion('2029-03-15', antes, ahora)).toBe('2029-03-15')
    // Un año desde 2025 ya pasó: queda para elegir de nuevo.
    expect(mismaDuracion('2028-01-31', antes, ahora)).toBe('')
  })
})
