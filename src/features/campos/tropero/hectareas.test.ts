import { describe, expect, it } from 'vitest'

import { cruceHectareas, leerHectareas, textoHectareas } from './hectareas'

describe('leerHectareas', () => {
  it('vacía es sin dato', () => {
    expect(leerHectareas('')).toBeNull()
    expect(leerHectareas('   ')).toBeNull()
  })
  it('coma decimal y punto de miles', () => {
    expect(leerHectareas('1250')).toBe(1250)
    expect(leerHectareas('1250,5')).toBe(1250.5)
    expect(leerHectareas('1.250,5')).toBe(1250.5)
    expect(leerHectareas('1.250')).toBe(1250)
    expect(leerHectareas('12.5')).toBe(12.5)
    expect(leerHectareas(' 830 ')).toBe(830)
  })
  it('lo que no es un número', () => {
    expect(leerHectareas('mucho')).toBeNaN()
    expect(leerHectareas('-3')).toBeNaN()
    expect(leerHectareas('1,2,3')).toBeNaN()
  })
})

describe('textoHectareas', () => {
  it('con coma y vacía sin dato', () => {
    expect(textoHectareas(null)).toBe('')
    expect(textoHectareas(1250.5)).toBe('1250,5')
    expect(textoHectareas('830')).toBe('830')
  })
})

describe('cruceHectareas', () => {
  it('coincide, con la cuenta a la vista', () => {
    expect(cruceHectareas(27, [16, 10, 1])).toEqual({ tipo: 'coincide', texto: 'Coincide con los potreros: 16 + 10 + 1 = 27 ha.' })
    expect(cruceHectareas(27.3, [16, 10, 1])?.tipo).toBe('coincide')
  })
  it('quedan hectáreas sin potrero', () => {
    expect(cruceHectareas(72, [2, 1, 1, 60, 7])?.texto).toBe('Los potreros suman 71 ha: queda 1 ha sin potrero.')
    expect(cruceHectareas(30, [16, 10, 1])?.texto).toBe('Los potreros suman 27 ha: quedan 3 ha sin potrero.')
  })
  it('los potreros suman más que el campo', () => {
    const c = cruceHectareas(20, [16, 10])
    expect(c?.tipo).toBe('sobra')
    expect(c?.texto).toContain('6 más que el campo')
  })
  it('sin total o sin potreros con hectáreas no hay cruce', () => {
    expect(cruceHectareas(null, [16])).toBeNull()
    expect(cruceHectareas(30, [null, 0])).toBeNull()
  })
  it('con muchos potreros no escribe la cuenta entera', () => {
    expect(cruceHectareas(8, [1, 1, 1, 1, 1, 1, 1, 1])?.texto).toBe('Coincide con lo que suman los potreros: 8 ha.')
  })
})
