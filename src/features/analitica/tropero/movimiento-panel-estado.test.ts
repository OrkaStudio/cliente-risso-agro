import { describe, expect, it } from 'vitest'
import { apertura, ofreceAnular, pieDelPanel, type Apertura } from './movimiento-panel-estado'

describe('apertura del panel (PLA-07)', () => {
  const cerrado: Apertura = { abierto: null, vez: 0 }

  it('abrir suma una vuelta', () => {
    expect(apertura(cerrado, 'a')).toEqual({ abierto: 'a', vez: 1 })
  })

  it('cerrar no cambia la vuelta (el panel sale con lo que tenía)', () => {
    const a = apertura(cerrado, 'a')
    expect(apertura(a, null)).toEqual({ abierto: null, vez: 1 })
  })

  it('volver a abrir el mismo movimiento después de cerrarlo es otra vuelta: arranca de cero', () => {
    const corregido = apertura(apertura(cerrado, 'a'), null)
    expect(apertura(corregido, 'a').vez).toBe(2)
  })

  it('pasar de un movimiento a otro es otra vuelta', () => {
    expect(apertura(apertura(cerrado, 'a'), 'b')).toEqual({ abierto: 'b', vez: 2 })
  })

  it('el mismo movimiento abierto (se refrescó) no cuenta como otra vuelta', () => {
    const a = apertura(cerrado, 'a')
    expect(apertura(a, 'a')).toBe(a)
  })
})

describe('pie del panel (PLA-06)', () => {
  const base = { carga: true, anulado: false, editando: false, seguro: false }

  it('en el detalle: las acciones, con Anular a la vista', () => {
    const pie = pieDelPanel(base)
    expect(pie).toBe('acciones')
    expect(ofreceAnular(pie)).toBe(true)
  })

  it('corrigiendo: Guardar y también Anular', () => {
    const pie = pieDelPanel({ ...base, editando: true })
    expect(pie).toBe('guardar')
    expect(ofreceAnular(pie)).toBe(true)
  })

  it('tocó Anular, en el detalle o corrigiendo: pide el sí', () => {
    expect(pieDelPanel({ ...base, seguro: true })).toBe('confirmar')
    expect(pieDelPanel({ ...base, editando: true, seguro: true })).toBe('confirmar')
    expect(ofreceAnular('confirmar')).toBe(false)
  })

  it('sin permiso para cargar plata, o ya anulado: nada abajo', () => {
    expect(pieDelPanel({ ...base, carga: false })).toBe('nada')
    expect(pieDelPanel({ ...base, anulado: true, editando: true })).toBe('nada')
  })
})
