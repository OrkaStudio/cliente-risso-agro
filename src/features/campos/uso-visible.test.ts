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
  // CAM-02 (auditoría del 07/12): «Con hacienda» con 0 cabezas en la compu y en el celular.
  it('con las cabezas ciertas, un potrero ganadero sin animales descansa', () => {
    expect(usoVisible({ estadoCiclo: 'ganadero', cabezas: 0 }, true)).toBe('vacio')
    expect(usoVisible({ estadoCiclo: 'ganadero', cabezas: 3 }, true)).toBe('ganadero')
    expect(usoVisible({ estadoCiclo: 'descanso', cabezas: 2 }, true)).toBe('ganadero')
    expect(usoVisible({ estadoCiclo: 'cultivo', cabezas: 0 }, true)).toBe('agricola')
  })
  it('sin cabezas ciertas (no ve Hacienda o no cargó animales) respeta el estado elegido', () => {
    expect(usoVisible({ estadoCiclo: 'ganadero', cabezas: 0 })).toBe('ganadero')
    expect(usoVisible({ estadoCiclo: 'ganadero', cabezas: 0 }, false)).toBe('ganadero')
    expect(usoVisible({ estadoCiclo: 'ganadero' }, true)).toBe('ganadero')
  })
})
