import { describe, expect, it } from 'vitest'

import { bordeDistinto, cruceHectareas, haCorta, leerHectareas, textoHectareas } from './hectareas'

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
  it('coincide: corto, sin la cuenta entera (Lau, 14/12)', () => {
    expect(cruceHectareas(27, [16, 10, 1])).toEqual({ tipo: 'coincide', fuerte: 'Los 3 potreros suman lo mismo', detalle: '27 ha' })
    expect(cruceHectareas(60, [2, 1, 1, 46, 10.4])).toEqual({ tipo: 'coincide', fuerte: 'Los 5 potreros suman lo mismo', detalle: '60 ha' })
    expect(cruceHectareas(16, [16])?.fuerte).toBe('El potrero suma lo mismo')
  })
  it('quedan hectáreas sin potrero', () => {
    expect(cruceHectareas(72, [2, 1, 1, 60, 7])).toEqual({ tipo: 'falta', fuerte: '1 ha sin potrero', detalle: 'los potreros suman 71' })
    expect(cruceHectareas(30, [16, 10, 1])?.fuerte).toBe('3 ha sin potrero')
  })
  it('los potreros suman más que el campo', () => {
    expect(cruceHectareas(20, [16, 10])).toEqual({ tipo: 'sobra', fuerte: 'Los potreros suman 6 ha de más', detalle: '26 ha' })
  })
  it('sin total o sin potreros con hectáreas no hay cruce', () => {
    expect(cruceHectareas(null, [16])).toBeNull()
    expect(cruceHectareas(30, [null, 0])).toBeNull()
  })
})

describe('haCorta', () => {
  it('sin decimales desde 10 ha, con uno por debajo', () => {
    expect(haCorta(60.4)).toBe('60')
    expect(haCorta(1250.6)).toBe('1.251')
    expect(haCorta(2.66)).toBe('2,7')
  })
})

describe('bordeDistinto', () => {
  it('avisa cuando el borde dibujado mide otra cosa que el total', () => {
    expect(bordeDistinto(60, 72.36)).toBe(72.4)
    expect(bordeDistinto(72, 60)).toBe(60)
  })
  it('no avisa por diferencias chicas de dibujar a mano', () => {
    expect(bordeDistinto(60, 60.6)).toBeNull()
    expect(bordeDistinto(1000, 1015)).toBeNull()
    expect(bordeDistinto(null, 60)).toBeNull()
  })
})
