import { describe, expect, it } from 'vitest'
import { detalleDeUso } from './colores-uso'

describe('detalleDeUso (CAM-06)', () => {
  it('un potrero sin animales descansa, no dice «Vacío»', () => {
    expect(detalleDeUso({ cabezas: 0, cultivo: null }, 'vacio')).toBe('Descansa')
  })
  it('con animales, las cabezas', () => {
    expect(detalleDeUso({ cabezas: 60 }, 'ganadero')).toBe('60 cabezas')
    expect(detalleDeUso({ cabezas: 1 }, 'ganadero')).toBe('1 cabeza')
  })
  it('ganadero sin cabezas que se puedan contar: «Con hacienda»', () => {
    expect(detalleDeUso({ cabezas: 0 }, 'ganadero')).toBe('Con hacienda')
  })
  it('sembrado: el cultivo, o «Sembrado» si no se cargó', () => {
    expect(detalleDeUso({ cultivo: 'trigo' }, 'agricola')).toBe('Trigo')
    expect(detalleDeUso({ cultivo: null }, 'agricola')).toBe('Sembrado')
  })
})
