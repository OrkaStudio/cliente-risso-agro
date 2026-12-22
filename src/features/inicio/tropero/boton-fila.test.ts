import { describe, expect, it } from 'vitest'
import { botonFila } from './boton-fila'

// «Ya lo pagué», «Se solucionó» y «Ver el potrero» usan botonFila en el celular:
// tienen que medir 44 px de alto como mínimo para tocarlos con el dedo (auditoría 7/12, MOV-11).
describe('botonFila', () => {
  it('mide 44 px de alto como mínimo, lleno o con borde', () => {
    expect(botonFila(true).split(' ')).toContain('min-h-11')
    expect(botonFila(false).split(' ')).toContain('min-h-11')
  })
})
