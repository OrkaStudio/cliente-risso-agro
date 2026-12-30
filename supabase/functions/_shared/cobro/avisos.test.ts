import { describe, expect, it } from 'vitest'
import { armarAviso, PLANTILLA, type DatosAviso, type TipoAvisoCobro } from './avisos'

const hoy = new Date('2026-12-24T12:00:00-03:00')
const base: Omit<DatosAviso, 'tipo'> = { nombre: 'Daniel', empresa: 'La Porteña', vence: '2026-12-27T09:00:00-03:00', tope: '2027-01-03T09:00:00-03:00', monto: 25350, anual: false, oferta: false, fundador: 38, usd: 15, usdLista: 20, hoy }
const texto = (tipo: TipoAvisoCobro, d: Partial<DatosAviso> = {}) => armarAviso({ ...base, ...d, tipo }).texto
const TIPOS: TipoAvisoCobro[] = ['lanzamiento', 'prueba_7', 'prueba_2', 'prueba_ultimo', 'cobro_proximo', 'entro_pago', 'cobro_rechazado', 'gracia_ultimo', 'anual_15', 'anual_7', 'anual_2', 'anual_hoy', 'en_pausa']

describe('avisos del plan por WhatsApp', () => {
  it('cada plantilla lleva las variables que dice, sin vacías, y el botón entra en las 20 letras de WhatsApp', () => {
    for (const tipo of TIPOS) for (const anual of [false, true]) for (const fundador of [null, 38]) {
      const a = armarAviso({ ...base, tipo, anual, fundador, nombre: null })
      expect(a.variables, tipo).toHaveLength(PLANTILLA[a.plantilla].variables)
      for (const v of a.variables) expect(v, tipo).toMatch(/\S/)
      expect(a.enlace.titulo.length, tipo).toBeLessThanOrEqual(20)
      // «usás todo» y «seguís con todo» los descartó Lau.
      expect(a.texto, tipo).not.toMatch(/undefined|NaN|null|https?:|usás todo|con todo/)
    }
  })
  it('3 días antes: la fecha, el monto justo y que revise la tarjeta', () => {
    expect(texto('cobro_proximo')).toBe('Hola Daniel. El *27 de diciembre* te cobramos *$25.350* (USD 15) por Troppero.\n\nSe cobra solo. Fijate que tu tarjeta tenga saldo y no esté vencida.')
  })
  it('la oferta de fundador, sólo si le corresponde', () => {
    expect(texto('prueba_7', { oferta: true, fundador: null })).toContain('USD 15 por mes en vez de USD 20')
    expect(texto('prueba_7', { usd: 20, fundador: null })).not.toContain('en vez de')
  })
  it('en pausa, la última chance del precio de fundador sólo si todavía la tiene', () => {
    expect(texto('en_pausa', { oferta: true, fundador: null, tope: '2026-12-27T09:00:00-03:00' })).toContain('hasta el *1 de enero* para volver con 25% menos')
    expect(texto('en_pausa', { oferta: false, fundador: null })).not.toContain('menos')
  })
  it('no dice que pierde el lugar al que no es fundador', () => {
    for (const t of ['cobro_rechazado', 'gracia_ultimo', 'anual_7', 'anual_hoy'] as const) {
      expect(texto(t), t).toContain('fundador')
      expect(texto(t, { fundador: null }), t).not.toContain('fundador')
    }
  })
  it('los días se cuentan por fecha, no por horas', () => {
    expect(texto('prueba_ultimo', { vence: '2026-12-24T23:00:00-03:00' })).toContain('Hoy termina')
    expect(texto('prueba_ultimo', { vence: '2026-12-25T01:00:00-03:00' })).toContain('Mañana termina')
    expect(texto('gracia_ultimo', { tope: '2026-12-25T08:00:00-03:00' })).toContain('hasta mañana')
    expect(texto('anual_hoy', { vence: '2026-12-23T03:00:00-03:00' })).toContain('Venció tu año')
  })
  it('entró el pago: por mes, el próximo; por año, hasta cuándo', () => {
    expect(texto('entro_pago')).toContain('El próximo es el *27 de diciembre*')
    expect(texto('entro_pago', { anual: true, vence: '2027-12-22T12:00:00-03:00' })).toContain('fundadora N° 38. Usás Troppero hasta el *22 de diciembre de 2027*')
  })
})
