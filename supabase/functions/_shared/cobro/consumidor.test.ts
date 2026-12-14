import { describe, expect, it } from 'vitest'
import { leerPedido, origenesPermitidos } from './consumidor'

describe('leerPedido', () => {
  it('acepta un pedido completo y limpia los textos', () => {
    expect(leerPedido({ tipo: 'baja', celular: '+5492241558820', nombre: '  Ana\n', detalle: '' })).toEqual({
      tipo: 'baja',
      celular: '+5492241558820',
      nombre: 'Ana',
      detalle: null,
    })
  })
  it('rechaza tipos y celulares que no son', () => {
    expect(leerPedido({ tipo: 'otro', celular: '+5492241558820' })).toBeNull()
    expect(leerPedido({ tipo: 'baja', celular: '2241558820' })).toBeNull()
    expect(leerPedido({ tipo: 'baja', celular: '+54922415588201' })).toBeNull()
    expect(leerPedido(null)).toBeNull()
    expect(leerPedido('baja')).toBeNull()
  })
  it('corta los textos largos', () => {
    const p = leerPedido({ tipo: 'arrepentimiento', celular: '+5491155554444', detalle: 'x'.repeat(900) })
    expect(p?.detalle).toHaveLength(500)
  })
})

describe('origenesPermitidos', () => {
  it('suma los extra válidos y descarta lo raro', () => {
    const o = origenesPermitidos('http://localhost:5173, https://x.vercel.app/ruta, nada')
    expect(o.has('https://app.troppero.com')).toBe(true)
    expect(o.has('http://localhost:5173')).toBe(true)
    expect(o.has('https://x.vercel.app/ruta')).toBe(false)
    expect(o.has('nada')).toBe(false)
  })
})
