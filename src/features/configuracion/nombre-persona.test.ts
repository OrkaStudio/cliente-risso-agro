import { describe, expect, it } from 'vitest'
import { SIN_NOMBRE, nombrePersona } from './nombre-persona'

describe('nombrePersona (CFG-06)', () => {
  it('usa el nombre que trae la base', () => {
    expect(nombrePersona('  Juan Pérez ')).toEqual({ nombre: 'Juan Pérez', sinNombre: false })
  })
  it('para vos, sin nombre en la base: tu nombre y apellido del registro', () => {
    expect(nombrePersona(null, { user_metadata: { nombre: 'Fran', apellido: 'Lerra' } })).toEqual({ nombre: 'Fran Lerra', sinNombre: false })
  })
  it('para vos, sin nombre cargado: tu mail', () => {
    expect(nombrePersona(null, { user_metadata: {}, email: 'dueno@ejemplo.com' })).toEqual({ nombre: 'dueno@ejemplo.com', sinNombre: false })
    expect(nombrePersona('', { user_metadata: { mail: 'otro@ejemplo.com' }, email: '' })).toEqual({ nombre: 'otro@ejemplo.com', sinNombre: false })
  })
  it('nunca muestra el celular', () => {
    const r = nombrePersona(null, { user_metadata: { celular: '5492215551234' }, email: null })
    expect(r).toEqual({ nombre: SIN_NOMBRE, sinNombre: true })
  })
  it('para otro sin nombre, lo dice claro', () => {
    expect(nombrePersona(null)).toEqual({ nombre: SIN_NOMBRE, sinNombre: true })
  })
})
