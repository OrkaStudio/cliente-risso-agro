import { describe, expect, it } from 'vitest'
import { campoEliminado, resolverCampo } from './resolver'

const campos = [{ id: '1', nombre: 'La Loma Chica', potreros: [] }, { id: '2', nombre: 'Toimil', potreros: [] }]
const eliminados = [{ nombre: 'La Loma' }]

describe('un campo eliminado no se toma por otro', () => {
  it('antes de eliminarlo, un nombre parecido alcanza', () => expect(resolverCampo('la loma', campos)).toEqual({ ok: campos[0] }))
  it('eliminado, su nombre exacto no es el parecido', () => expect(resolverCampo('La Loma', campos, eliminados)).toEqual({ ninguno: true }))
  it('el parecido se sigue encontrando por el suyo', () => expect(resolverCampo('loma chica', campos, eliminados)).toEqual({ ok: campos[0] }))
  it('si se volvió a cargar con ese nombre, gana el que existe', () => {
    const nuevo = { id: '3', nombre: 'La Loma', potreros: [] }
    expect(resolverCampo('La Loma', [...campos, nuevo], eliminados)).toEqual({ ok: nuevo })
  })
  it('sin artículo ni mayúsculas también es el eliminado', () => expect(campoEliminado('loma', eliminados)?.nombre).toBe('La Loma'))
})
