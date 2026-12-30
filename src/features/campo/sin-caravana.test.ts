import { describe, expect, it } from 'vitest'
import type { FilaRodeo } from '@/features/hacienda/tropero/rodeo'
import { lineasSinCaravana, loUltimoDeCadaUno, otroIgual, type DatosAnimal } from './sin-caravana'

const hoy = new Date(2026, 11, 24)
const fila = (id: string) => ({ id }) as FilaRodeo
const animal = (x: Partial<DatosAnimal> = {}): DatosAnimal => ({ raza: null, pelaje: null, fecha_nacimiento: null, created_at: '2026-09-12T15:00:00Z', ...x })
const lineas = (datos: Record<string, DatosAnimal>, ultimo = new Map<string, string[]>()) => lineasSinCaravana(Object.keys(datos).map(fila), new Map(Object.entries(datos)), ultimo, hoy)

describe('los sin caravana de un grupo', () => {
  it('cada uno dice lo que lo distingue', () => {
    const [a, b] = lineas({ a: animal({ raza: 'Angus', pelaje: 'Negro', fecha_nacimiento: '2026-08-31' }), b: animal({ pelaje: 'colorado' }) }, new Map([['b', ['186 kg el 12/11']]]))
    expect(a).toEqual({ key: 'a', titulo: 'Angus negro, 3 meses', detalle: 'Nació el 31/08 · Se cargó el 12/09', ids: ['a'] })
    expect(b).toMatchObject({ titulo: 'Colorado', detalle: '186 kg el 12/11 · Se cargó el 12/09' })
  })

  it('los que no tienen nada que los distinga van en un solo renglón, al final y sin número propio', () => {
    const r = lineas({ a: animal(), b: animal(), c: animal({ raza: 'Hereford' }), d: animal() })
    expect(r.map((l) => l.ids)).toEqual([['c'], ['a', 'b', 'd']])
    expect(r[1]).toMatchObject({ titulo: null, detalle: 'Se cargaron el 12/09' })
  })

  it('no se pierde ninguno, aunque sean cientos', () => {
    const muchos = Object.fromEntries(Array.from({ length: 600 }, (_, i) => [`x${i}`, animal(i % 3 ? {} : { fecha_nacimiento: `20${10 + (i % 15)}-01-0${1 + (i % 9)}` })]))
    expect(lineas(muchos).flatMap((l) => l.ids).sort()).toEqual(Object.keys(muchos).sort())
  })

  it('el año se dice sólo si no es éste', () => {
    expect(lineas({ a: animal({ fecha_nacimiento: '2020-08-31' }) })[0]!.detalle).toBe('Nació el 31/08/20 · Se cargó el 12/09')
  })

  it('la fecha de carga es la del campo, no la de Londres', () => {
    expect(lineas({ a: animal({ created_at: '2026-09-13T01:30:00Z' }) })[0]!.detalle).toBe('Se cargó el 12/09')
  })
})

describe('lo último de cada uno', () => {
  it('el último peso y lo último de otra cosa, aunque vengan desordenados', () => {
    const e = (tipo: string, fecha: string, datos: unknown = {}) => ({ animal_id: 'a', tipo, fecha, datos })
    const m = loUltimoDeCadaUno([e('pesaje', '2026-10-01', { kg: 150 }), e('pesaje', '2026-11-12', { kg: 1186 }), e('sanidad', '2026-10-03', { tratamiento: 'Aftosa' }), e('tacto', '2026-09-01', { resultado: 'vacia' })], hoy)
    expect(m.get('a')).toEqual(['1.186 kg el 12/11', 'Aftosa el 03/10'])
  })
})

describe('otro igual', () => {
  it('pasa por todos y da la vuelta', () => {
    expect(otroIgual(['a', 'b', 'c'], 'a')).toBe('b')
    expect(otroIgual(['a', 'b', 'c'], 'c')).toBe('a')
    expect(otroIgual(['a'], 'a')).toBeNull()
    expect(otroIgual(['a', 'b'], 'z')).toBeNull()
  })
})
