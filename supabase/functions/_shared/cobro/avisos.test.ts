import { describe, expect, it } from 'vitest'
import { armarAviso, PLANTILLA } from './avisos'

const base = { nombre: 'Daniel', empresa: 'La Porteña', vence: '2027-01-13T12:00:00-03:00', precio: 32900, hoy: new Date('2026-12-14T12:00:00-03:00') }

describe('avisos del cobro por WhatsApp (COB-09)', () => {
  it('fin de prueba: plantilla con nombre, cuenta, fecha y precio', () => {
    const a = armarAviso({ ...base, tipo: 'prueba_7' })
    expect(a.plantilla).toBe('fin_prueba')
    expect(a.variables).toEqual(['Daniel', 'La Porteña', '13 de enero', '$32.900'])
    expect(a.texto).toBe('Hola Daniel. La prueba gratis de Troppero para La Porteña termina el 13 de enero. Para seguir usándolo, suscribite desde Configuración → Plan: $32.900 por mes por toda la cuenta.')
  })
  it('el último día usa la misma plantilla', () => {
    expect(armarAviso({ ...base, tipo: 'prueba_ultimo' }).plantilla).toBe('fin_prueba')
  })
  it('cobro rechazado y último día de gracia', () => {
    const a = armarAviso({ ...base, tipo: 'gracia_ultimo', vence: '2027-02-20T12:00:00-03:00' })
    expect(a.plantilla).toBe('cobro_rechazado')
    expect(a.variables).toEqual(['Daniel', 'La Porteña', '20 de febrero'])
  })
  it('lanzamiento', () => {
    const a = armarAviso({ ...base, tipo: 'lanzamiento' })
    expect(a.variables).toEqual(['Daniel', '14 de diciembre', '$32.900', '13 de enero'])
    expect(a.texto).toMatch(/^Hola Daniel\. Desde el 14 de diciembre Troppero pasa a ser pago/)
  })
  it('sin nombre', () => {
    const a = armarAviso({ ...base, nombre: null, tipo: 'prueba_2' })
    expect(a.texto.startsWith('Hola. ')).toBe(true)
    expect(a.variables[0]).toBe('productor')
  })
  it('cada plantilla lleva las variables que dice', () => {
    for (const t of ['lanzamiento', 'prueba_7', 'cobro_rechazado'] as const) {
      const a = armarAviso({ ...base, tipo: t })
      expect(a.variables).toHaveLength(PLANTILLA[a.plantilla].variables)
    }
  })
})
