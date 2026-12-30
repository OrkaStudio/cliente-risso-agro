import { afterEach, describe, expect, it } from 'vitest'
import { fijarCuentaDelPedido } from '@/features/empresa/cuenta-activa'
import { MAXIMO, recordado, recordar } from './memoria-de-pantalla'

afterEach(() => fijarCuentaDelPedido(null))

describe('memoria de pantalla', () => {
  it('cada entrada del historial recuerda lo suyo; una nueva arranca de cero', () => {
    recordar('hacienda', 'a', { buscar: '12' })
    recordar('hacienda', 'b', { buscar: '' })
    expect(recordado('hacienda', 'a')).toEqual({ buscar: '12' })
    expect(recordado('hacienda', 'nueva')).toBeUndefined()
  })
  it('no cruza cuentas', () => {
    fijarCuentaDelPedido('empresa-1')
    recordar('hacienda', 'c', { potrero: 'p1' })
    fijarCuentaDelPedido('empresa-2')
    expect(recordado('hacienda', 'c')).toBeUndefined()
  })
  it('se queda con las últimas', () => {
    recordar('hacienda', 'vieja', 1)
    for (let i = 0; i < MAXIMO; i++) recordar('hacienda', `n${i}`, i)
    expect(recordado('hacienda', 'vieja')).toBeUndefined()
    expect(recordado('hacienda', `n${MAXIMO - 1}`)).toBe(MAXIMO - 1)
  })
})
