import { describe, expect, it } from 'vitest'
import { fechaDeRecorrida, loQueSeVio, ordenarObservaciones, type ObservacionVista } from './ultima-recorrida'

const obs = (potrero: string, extra: Partial<ObservacionVista> = {}): ObservacionVista => ({
  id: `o-${potrero}`,
  potreroId: potrero,
  potrero,
  agua: null,
  pasto: null,
  electrico: null,
  cultivo: null,
  conteo: null,
  enTratamiento: false,
  novedad: null,
  ...extra,
})

describe('la última recorrida (INI-03)', () => {
  it('dice lo que se vio en palabras cortas, con su tono', () => {
    expect(loQueSeVio(obs('11B', { agua: 'seca', pasto: 'normal', electrico: 'ok', conteo: 1, enTratamiento: true }))).toEqual([
      { texto: 'Sin agua', tono: 'problema' },
      { texto: 'Pasto normal', tono: 'bien' },
      { texto: 'Eléctrico bien', tono: 'bien' },
      { texto: 'Contó 1 animal', tono: 'bien' },
      { texto: 'Animales en tratamiento', tono: 'atencion' },
    ])
    expect(loQueSeVio(obs('3A', { cultivo: 'regular', conteo: 0 }))).toEqual([{ texto: 'Cultivo regular', tono: 'atencion' }])
    expect(loQueSeVio(obs('3A'))).toEqual([])
  })
  it('primero lo que tiene problemas y después por nombre, con los números en orden', () => {
    const o = ordenarObservaciones([obs('2A', { pasto: 'normal' }), obs('11B', { pasto: 'normal' }), obs('1A', { agua: 'baja' }), obs('5C', { electrico: 'cortado' })])
    expect(o.map((x) => x.potrero)).toEqual(['5C', '1A', '2A', '11B'])
  })
  it('la fecha, como se dice', () => {
    expect(fechaDeRecorrida('2026-12-09')).toBe('Miércoles 9 de diciembre')
  })
})
