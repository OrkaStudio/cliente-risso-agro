import { describe, expect, it } from 'vitest'
import { pasoUrl } from './campo-en-url'

const base = { enUrl: null, escrito: null, guardado: null, quiero: null, cargados: true }

describe('pasoUrl (TRA-02: el campo elegido en la dirección)', () => {
  it('al recargar con ?campo= vuelve ese campo, aunque los campos no hayan llegado', () => {
    expect(pasoUrl({ ...base, enUrl: 'a', cargados: false })).toEqual({ tipo: 'adoptar', id: 'a' })
    expect(pasoUrl({ ...base, enUrl: 'a' })).toEqual({ tipo: 'adoptar', id: 'a' })
  })

  it('entrar de cero, sin ?campo=, sigue en «Todos»', () => {
    expect(pasoUrl(base)).toBeNull()
  })

  it('elegir en la barra escribe la dirección; «Todos» la limpia', () => {
    expect(pasoUrl({ ...base, guardado: 'b', quiero: 'b' })).toEqual({ tipo: 'escribir', id: 'b' })
    // Lo que estaba en la dirección lo puso la barra: elegir otro no lo trae de vuelta.
    expect(pasoUrl({ ...base, enUrl: 'a', escrito: 'a', guardado: 'b', quiero: 'b' })).toEqual({ tipo: 'escribir', id: 'b' })
    expect(pasoUrl({ ...base, enUrl: 'a', escrito: 'a' })).toEqual({ tipo: 'escribir', id: null })
  })

  it('cambiar de sección suma el campo a la dirección nueva', () => {
    expect(pasoUrl({ ...base, escrito: 'a', guardado: 'a', quiero: 'a' })).toEqual({ tipo: 'escribir', id: 'a' })
  })

  it('un link o «atrás» con otro campo manda sobre lo elegido', () => {
    expect(pasoUrl({ ...base, enUrl: 'c', escrito: 'a', guardado: 'a', quiero: 'a' })).toEqual({ tipo: 'adoptar', id: 'c' })
    // «Atrás» después de elegir «Todos».
    expect(pasoUrl({ ...base, enUrl: 'a', escrito: null })).toEqual({ tipo: 'adoptar', id: 'a' })
  })

  it('un campo que no es de la cuenta, o con un solo campo, sale de la dirección', () => {
    expect(pasoUrl({ ...base, enUrl: 'x', escrito: 'x', guardado: 'x', quiero: null })).toEqual({ tipo: 'escribir', id: null })
  })

  it('mientras no llegan los campos no se toca la dirección', () => {
    expect(pasoUrl({ ...base, enUrl: 'a', escrito: 'a', guardado: 'a', cargados: false })).toBeNull()
    expect(pasoUrl({ ...base, guardado: 'a', cargados: false })).toBeNull()
  })

  it('con todo en orden no hace nada', () => {
    expect(pasoUrl({ ...base, enUrl: 'a', escrito: 'a', guardado: 'a', quiero: 'a' })).toBeNull()
  })
})
