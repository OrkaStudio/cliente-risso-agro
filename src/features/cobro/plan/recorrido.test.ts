import { describe, expect, it } from 'vitest'
import { recorrido } from './recorrido'

describe('recorrido', () => {
  it('por mes: un tramo por día', () => {
    const r = recorrido('2027-01-29T12:00:00-03:00', 'mes', new Date('2027-01-13T12:00:00-03:00'))
    expect(r.tramos).toBe(31)
    expect(r.hechos).toBe(15)
  })
  it('recién pagó arranca en cero y no se pasa del final', () => {
    expect(recorrido('2027-01-29T12:00:00-03:00', 'mes', new Date('2026-12-29T12:00:00-03:00'))).toMatchObject({ hechos: 0, parte: 0 })
    expect(recorrido('2027-01-29T12:00:00-03:00', 'mes', new Date('2027-02-03T12:00:00-03:00'))).toMatchObject({ hechos: 31, parte: 1 })
  })
  it('por año: un tramo por mes, aunque haya renovado antes', () => {
    expect(recorrido('2027-12-29T12:00:00-03:00', 'anio', new Date('2027-07-05T12:00:00-03:00'))).toMatchObject({ tramos: 12, hechos: 6 })
    expect(recorrido('2028-12-29T12:00:00-03:00', 'anio', new Date('2027-07-05T12:00:00-03:00'))).toMatchObject({ parte: 0, empezo: false })
  })
  it('del 31 al mes corto: arranca el último día', () => {
    expect(recorrido('2027-03-31T12:00:00-03:00', 'mes', new Date('2027-03-10T12:00:00-03:00')).inicio.getMonth()).toBe(1)
  })
})
