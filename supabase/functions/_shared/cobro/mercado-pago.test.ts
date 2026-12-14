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
