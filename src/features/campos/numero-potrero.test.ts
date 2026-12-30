import { describe, expect, it } from 'vitest'
import { escribirNumero, numeroMal, partirNombre } from './numero-potrero'

describe('el número del potrero', () => {
  it('sólo cifras, hasta 3 y sin ceros adelante', () => {
    expect(escribirNumero('12')).toBe('12')
    expect(escribirNumero('7B')).toBe('7')
    expect(escribirNumero('Bajo')).toBe('')
    expect(escribirNumero('01')).toBe('1')
    expect(escribirNumero('0')).toBe('')
    expect(escribirNumero('1234')).toBe('123')
  })
  it('separa el número de la letra, también con dos letras', () => {
    expect(partirNombre('12B')).toEqual({ numero: '12', letra: 'B' })
    expect(partirNombre('3AA')).toEqual({ numero: '3', letra: 'AA' })
  })
  it('no deja uno vacío ni uno repetido', () => {
    expect(numeroMal('', 'B', [])).toMatch(/Escribí/)
    expect(numeroMal('2', 'B', ['1B', '2B'])).toMatch(/Ya hay un 2B/)
    expect(numeroMal('5', 'B', ['1B', '2B'])).toBeNull()
  })
})
