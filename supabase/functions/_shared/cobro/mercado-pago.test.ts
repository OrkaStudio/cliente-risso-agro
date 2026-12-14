import { describe, expect, it } from 'vitest'
import { armarPreapproval, emailValido, estadoMp, motivo } from './mercado-pago'

const base = {
  empresaId: 'e9400000-0000-0000-0000-000000000001',
  nombre: 'La  Porteña ',
  email: ' dueno@campo.com ',
  monto: 32900,
  pruebaHasta: null as string | null,
  ahora: new Date('2026-12-14T12:00:00-03:00'),
  appUrl: 'https://app.troppero.com/',
}

describe('suscripción de Mercado Pago (COB-05)', () => {
  it('pendiente, mensual, en pesos, con la cuenta como referencia y vuelta al Plan', () => {
    const p = armarPreapproval(base)
    expect(p.status).toBe('pending')
    expect(p.reason).toBe('Troppero · La Porteña')
    expect(p.external_reference).toBe(base.empresaId)
    expect(p.payer_email).toBe('dueno@campo.com')
    expect(p.auto_recurring).toEqual({ frequency: 1, frequency_type: 'months', transaction_amount: 32900, currency_id: 'ARS' })
    expect(p.back_url).toBe('https://app.troppero.com/configuracion?tab=plan&volvio=1')
  })

  it('en la prueba, el primer cobro va el día que termina', () => {
    const p = armarPreapproval({ ...base, pruebaHasta: '2026-12-30T12:00:00-03:00' })
    expect(p.auto_recurring).toMatchObject({ start_date: '2026-12-30T15:00:00.000Z' })
  })

  it('con la prueba terminada, cobra al suscribirse', () => {
    const p = armarPreapproval({ ...base, pruebaHasta: '2026-12-01T12:00:00-03:00' })
    expect(p.auto_recurring).not.toHaveProperty('start_date')
  })

  it('redondea el monto a pesos', () => {
    expect(armarPreapproval({ ...base, monto: 24674.6 }).auto_recurring.transaction_amount).toBe(24675)
  })

  it('motivo sin nombre', () => {
    expect(motivo('   ')).toBe('Troppero')
  })

  it('mails', () => {
    expect(emailValido('a@b.co')).toBe(true)
    expect(emailValido('sin arroba')).toBe(false)
    expect(emailValido('a@b')).toBe(false)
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
