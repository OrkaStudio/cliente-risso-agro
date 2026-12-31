import { describe, expect, it } from 'vitest'
import { conQuePaga } from './tarjeta'

const de = (x: Partial<Parameters<typeof conQuePaga>[0]>) => conQuePaga({ mp_estado: 'authorized', tarjeta_marca: null, tarjeta_tipo: null, tarjeta_final: null, ...x })
describe('conQuePaga', () => {
  it('dice la marca, si es débito y los últimos números', () => {
    expect(de({ tarjeta_marca: 'debvisa', tarjeta_tipo: 'debit_card', tarjeta_final: '4521' })).toEqual({ nombre: 'Visa débito', final: '4521', sale: 'cuenta' })
    expect(de({ tarjeta_marca: 'master', tarjeta_tipo: 'credit_card', tarjeta_final: '0007' })).toEqual({ nombre: 'Mastercard', final: '0007', sale: 'tarjeta' })
  })
  it('antes del primer cobro, sólo la marca', () => expect(de({ tarjeta_marca: 'visa' })).toEqual({ nombre: 'Visa', final: null, sale: 'tarjeta' }))
  it('si paga con su saldo, lo dice', () => expect(de({ tarjeta_marca: 'account_money' })?.sale).toBe('saldo'))
  it('sin datos, con una marca que no se conoce o ya cancelada, no inventa', () => {
    expect(de({})).toBeNull()
    expect(de({ tarjeta_marca: 'otra' })).toBeNull()
    expect(de({ tarjeta_marca: 'visa', mp_estado: 'cancelled' })).toBeNull()
  })
})
