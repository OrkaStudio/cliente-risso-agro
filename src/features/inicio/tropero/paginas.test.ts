import { describe, expect, it } from 'vitest'
import { numerosDePagina } from './paginas'

describe('numerosDePagina', () => {
  it('pocas: todas', () => expect(numerosDePagina(0, 3)).toEqual([0, 1, 2]))
  it('muchas: puntos donde se saltea', () => {
    expect(numerosDePagina(0, 15)).toEqual([0, 1, '…', 14])
    expect(numerosDePagina(7, 15)).toEqual([0, '…', 6, 7, 8, '…', 14])
    expect(numerosDePagina(14, 15)).toEqual([0, '…', 13, 14])
  })
})
