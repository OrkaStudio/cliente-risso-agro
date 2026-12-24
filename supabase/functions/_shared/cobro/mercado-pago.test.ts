import { describe, expect, it } from 'vitest'
import { armarPagoDelAnio, armarPlan, diasSinCobrar, estadoMp, motivo } from './mercado-pago'

const base = {
  empresaId: 'e9400000-0000-0000-0000-000000000001',
  nombre: 'La  Porteña ',
  monto: 25350.4,
  cobraDesde: null as string | null,
  ahora: new Date('2026-12-14T12:00:00-03:00'),
  appUrl: 'https://app.troppero.com/',
}

describe('lo que se le pide a Mercado Pago', () => {
  it('por mes: en pesos redondos, con la cuenta como referencia, sin mail y con la vuelta al Plan', () => {
    expect(armarPlan(base)).toEqual({
      reason: 'Troppero · La Porteña',
      external_reference: base.empresaId,
      auto_recurring: { frequency: 1, frequency_type: 'months', transaction_amount: 25350, currency_id: 'ARS' },
      back_url: 'https://app.troppero.com/configuracion?tab=plan&volvio=1',
    })
  })
  it('lo que ya tiene gratis o pago no se cobra: los días van para arriba', () => {
    expect(armarPlan({ ...base, cobraDesde: '2026-12-30T18:00:00-03:00' }).auto_recurring).toMatchObject({ free_trial: { frequency: 17, frequency_type: 'days' } })
    expect(diasSinCobrar('2026-12-14T12:30:00-03:00', base.ahora)).toBe(1)
    expect(armarPlan({ ...base, cobraDesde: '2026-12-01T12:00:00-03:00' }).auto_recurring).not.toHaveProperty('free_trial')
  })
  it('por año: la orden como referencia, sin efectivo y con vencimiento', () => {
    const p = armarPagoDelAnio({ orden: 'o1', nombre: 'La Porteña', monto: 253500, vence: '2026-12-16T12:00:00-03:00', appUrl: base.appUrl })
    expect(p).toMatchObject({ external_reference: 'o1', expires: true, expiration_date_to: '2026-12-16T15:00:00.000Z' })
    expect(p.items[0].unit_price).toBe(253500)
    expect(p.back_urls.failure).not.toContain('volvio')
  })
  it('el motivo entra en las 60 letras que acepta', () => {
    expect(motivo('   ')).toBe('Troppero')
    expect(motivo('Establecimiento Agropecuario '.repeat(4)).length).toBeLessThanOrEqual(60)
  })

  it('estados conocidos', () => {
    expect(estadoMp('authorized')).toBe('authorized')
    expect(estadoMp('otra cosa')).toBeNull()
  })
})

describe('avisos de Mercado Pago (COB-06)', () => {
  it('lee la firma', async () => {
    const { leerFirma } = await import('./mercado-pago')
    expect(leerFirma('ts=1704908010,v1=abc123')).toEqual({ ts: '1704908010', v1: 'abc123' })
    expect(leerFirma('v1=abc')).toBeNull()
    expect(leerFirma(null)).toBeNull()
  })

  it('arma el texto firmado, con el id en minúsculas y sin las partes que faltan', async () => {
    const { textoFirmado } = await import('./mercado-pago')
    expect(textoFirmado('ABC123', 'req-1', '99')).toBe('id:abc123;request-id:req-1;ts:99;')
    expect(textoFirmado(null, 'req-1', '99')).toBe('request-id:req-1;ts:99;')
    expect(textoFirmado('2c93', null, '99')).toBe('id:2c93;ts:99;')
  })

  it('valida una firma bien hecha y rechaza una mal hecha', async () => {
    const { firmaValida, hmacHex, textoFirmado } = await import('./mercado-pago')
    const v1 = await hmacHex('secreto', textoFirmado('123', 'req-1', '1704908010'))
    expect(await firmaValida({ encabezado: `ts=1704908010,v1=${v1}`, requestId: 'req-1', dataId: '123', secreto: 'secreto' })).toBe(true)
    expect(await firmaValida({ encabezado: `ts=1704908010,v1=${v1}`, requestId: 'req-2', dataId: '123', secreto: 'secreto' })).toBe(false)
    expect(await firmaValida({ encabezado: `ts=1704908010,v1=${v1}`, requestId: 'req-1', dataId: '123', secreto: 'otro' })).toBe(false)
    expect(await firmaValida({ encabezado: null, requestId: 'req-1', dataId: '123', secreto: 'secreto' })).toBe(false)
  })

  it('lee un cobro aprobado y uno rechazado', async () => {
    const { leerCobro } = await import('./mercado-pago')
    expect(leerCobro({ id: 77, preapproval_id: 'pre-1', status: 'processed', transaction_amount: 32900, debit_date: '2027-01-13T10:00:00Z', payment: { id: 555, status: 'approved' } }))
      .toEqual({ cobro: '77', preapproval: 'pre-1', payment: '555', estado: 'approved', aprobado: true, monto: 32900, fecha: '2027-01-13T10:00:00Z' })
    expect(leerCobro({ id: 78, preapproval_id: 'pre-1', status: 'recycling', payment: { id: 556, status: 'rejected' } }))
      .toMatchObject({ estado: 'rejected', aprobado: false })
    expect(leerCobro({ id: 79, preapproval_id: 'pre-1', status: 'scheduled' })).toMatchObject({ payment: null, estado: 'scheduled', aprobado: false })
  })
})
