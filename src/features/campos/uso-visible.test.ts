import { describe, expect, it, vi } from 'vitest'
vi.mock('@/features/campos/api', () => ({}))
import { usoVisible } from './use-campo-mapa'

// TASK-077, 03/12: la tarjeta decía «Descansa» con animales adentro (el mapa mostraba las cabezas).
describe('usoVisible', () => {
  it('con cabezas, un potrero en descanso se muestra con hacienda', () => {
    expect(usoVisible({ estadoCiclo: 'descanso', cabezas: 1 })).toBe('ganadero')
    expect(usoVisible({ estadoCiclo: 'rastrojo', cabezas: 12 })).toBe('ganadero')
  })
  it('sin cabezas respeta el estado', () => {
    expect(usoVisible({ estadoCiclo: 'descanso', cabezas: 0 })).toBe('vacio')
    expect(usoVisible({ estadoCiclo: 'descanso' })).toBe('vacio')
    expect(usoVisible({ estadoCiclo: 'cultivo', cabezas: 5 })).toBe('agricola')
  })
})
