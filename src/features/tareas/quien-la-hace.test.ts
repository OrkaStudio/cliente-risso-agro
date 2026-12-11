import { describe, expect, it } from 'vitest'
import { etiquetaResponsable, opcionesResponsable } from './quien-la-hace'

const YO = 'yo'

describe('¿Quién la hace? (AGE-01)', () => {
  it('vos, con tu nombre y «(vos)»', () => {
    expect(etiquetaResponsable({ id: YO, nombre: 'Fran Lerra', rol: 'dueno' }, YO)).toBe('Fran Lerra (vos)')
  })
  it('vos, sin nombre en la base: el de tu cuenta, y si no hay, «Vos»', () => {
    expect(etiquetaResponsable({ id: YO, nombre: 'Alguien', rol: 'dueno' }, YO, 'Fran Lerra')).toBe('Fran Lerra (vos)')
    expect(etiquetaResponsable({ id: YO, nombre: 'Alguien', rol: 'dueno' }, YO, null)).toBe('Vos')
    expect(etiquetaResponsable({ id: YO, nombre: '  ', rol: 'dueno' }, YO, '  ')).toBe('Vos')
  })
  it('un dueño sin nombre ya no figura «Alguien»: dice que no tiene nombre y que es dueño', () => {
    expect(etiquetaResponsable({ id: 'd2', nombre: 'Alguien', rol: 'dueno' }, YO)).toBe('Sin nombre (dueño)')
  })
  it('alguien del equipo sin nombre, con su rol', () => {
    expect(etiquetaResponsable({ id: 'e1', nombre: 'Alguien', rol: 'encargado' }, YO)).toBe('Sin nombre (encargado)')
  })
  it('los demás con nombre: el dueño sin rol, el resto con rol', () => {
    expect(etiquetaResponsable({ id: 'd2', nombre: 'Daniel Risso', rol: 'dueno' }, YO)).toBe('Daniel Risso')
    expect(etiquetaResponsable({ id: 'e1', nombre: 'Juan Pérez', rol: 'encargado' }, YO)).toBe('Juan Pérez (encargado)')
  })
  it('vos primero, después por nombre y al final los que no tienen nombre', () => {
    const opciones = opcionesResponsable(
      [
        { id: 'd2', nombre: 'Alguien', rol: 'dueno' },
        { id: 'e2', nombre: 'Pedro Gómez', rol: 'encargado' },
        { id: YO, nombre: 'Alguien', rol: 'dueno' },
        { id: 'e1', nombre: 'Ana Díaz', rol: 'encargado' },
      ],
      YO,
      null,
    )
    expect(opciones).toEqual([
      { id: YO, etiqueta: 'Vos' },
      { id: 'e1', etiqueta: 'Ana Díaz (encargado)' },
      { id: 'e2', etiqueta: 'Pedro Gómez (encargado)' },
      { id: 'd2', etiqueta: 'Sin nombre (dueño)' },
    ])
  })
})
