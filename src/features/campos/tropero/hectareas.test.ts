import { describe, expect, it } from 'vitest'

import { leerHectareas, textoHectareas } from './hectareas'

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
