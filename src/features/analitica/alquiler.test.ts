import { describe, expect, it } from 'vitest'
import { fechasDePago, finEnAnios } from './alquiler'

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
})
