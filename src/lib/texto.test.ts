import { describe, expect, it } from 'vitest'
import { minusculaInicial, nombrePropio, primeraMayuscula } from './texto'

describe('nombres mientras se escriben', () => {
  it('mayúscula al principio de cada palabra', () => {
    expect(nombrePropio('francisco lerra')).toBe('Francisco Lerra')
    expect(nombrePropio('maría josé o\'brien')).toBe('María José O\'Brien')
  })
  it('las partículas van en minúscula, salvo al principio', () => {
    expect(nombrePropio('juan de la torre')).toBe('Juan de la Torre')
    expect(nombrePropio('de la fuente')).toBe('De la Fuente')
  })
  it('escribiendo de a una tecla, las partículas quedan en minúscula', () => {
    let v = ''
    for (const c of 'maria de la torre') v = nombrePropio(v + c)
    expect(v).toBe('Maria de la Torre')
  })
  it('no toca lo demás ni los espacios al escribir', () => {
    expect(nombrePropio('ana ')).toBe('Ana ')
    expect(nombrePropio('MacDonald')).toBe('MacDonald')
  })
  it('un puesto: sólo la primera letra', () => {
    expect(primeraMayuscula('contador de la empresa')).toBe('Contador de la empresa')
  })
})

describe('un título en medio de una frase (PLA-11)', () => {
  it('baja sólo la primera letra', () => {
    expect(minusculaInicial('Alquiler La Esperanza')).toBe('alquiler La Esperanza')
    expect(minusculaInicial('Gasoil')).toBe('gasoil')
    expect(minusculaInicial('A cuenta')).toBe('a cuenta')
  })
  it('respeta las siglas y lo que va todo en mayúscula', () => {
    expect(minusculaInicial('QA futuro')).toBe('QA futuro')
    expect(minusculaInicial('GASOIL - 1 unidad')).toBe('GASOIL - 1 unidad')
    expect(minusculaInicial('YPF')).toBe('YPF')
  })
  it('no toca lo que ya empieza en minúscula', () => {
    expect(minusculaInicial('eCheq Banco Nación')).toBe('eCheq Banco Nación')
    expect(minusculaInicial('')).toBe('')
  })
})
