import { describe, expect, it } from 'vitest'
import { lista } from './falta-alquiler-texto'

describe('los campos a los que les falta el alquiler', () => {
  it('uno, dos, tres y más', () => {
    expect(lista(['Malujaje'])).toBe('Malujaje')
    expect(lista(['Malujaje', 'Ferretti'])).toBe('Malujaje y Ferretti')
    expect(lista(['A', 'B', 'C'])).toBe('A, B y C')
    expect(lista(['A', 'B', 'C', 'D', 'E'])).toBe('A, B y 3 más')
  })
})
