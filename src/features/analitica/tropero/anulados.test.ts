import { describe, expect, it } from 'vitest'
import { ordenarAnulados, rastroDeAnulado } from './anulados'

const nombres: Record<string, string> = { u1: 'Lau', u2: 'Fran' }
const nombreDe = (id: string) => nombres[id] ?? 'Alguien'

const mov = (x: { id: string; fecha?: string; anulado_at?: string | null; anulado_por?: string | null }) => ({
  id: x.id,
  fecha_devengo: x.fecha ?? '2026-12-01',
  fecha_cobro_pago: null,
  anulado_at: x.anulado_at,
  anulado_por: x.anulado_por,
})

describe('rastroDeAnulado (PLA-05)', () => {
  it('dice quién lo anuló y cuándo, en hora argentina', () => {
    // 00:15 UTC del 11/12 son las 21:15 del 10/12 en Argentina.
    const r = rastroDeAnulado(mov({ id: 'a', anulado_at: '2026-12-11T00:15:00Z', anulado_por: 'u1' }), nombreDe)
    expect(r).toEqual({ quien: 'Lau', cuando: 'el 10/12 a las 21:15', texto: 'Lo anuló Lau el 10/12 a las 21:15' })
  })

  it('sin usuario (una corrección a mano), dice sólo cuándo', () => {
    expect(rastroDeAnulado(mov({ id: 'a', anulado_at: '2026-12-10T15:00:00Z', anulado_por: null }), nombreDe).texto).toBe('Anulado el 10/12 a las 12:00')
  })

  it('lo anulado antes de guardar el rastro (o antes de la migración) no inventa quién ni cuándo', () => {
    expect(rastroDeAnulado(mov({ id: 'a' }), nombreDe)).toEqual({ quien: null, cuando: null, texto: 'Anulado' })
    expect(rastroDeAnulado(mov({ id: 'a', anulado_at: null, anulado_por: null }), nombreDe).texto).toBe('Anulado')
  })
})

describe('ordenarAnulados', () => {
  it('lo último anulado primero; lo que no tiene fecha de anulación, al final por su fecha', () => {
    const xs = [
      mov({ id: 'viejo-sin-rastro', fecha: '2026-11-01' }),
      mov({ id: 'ayer', anulado_at: '2026-12-09T12:00:00Z' }),
      mov({ id: 'nuevo-sin-rastro', fecha: '2026-11-20' }),
      mov({ id: 'hoy', anulado_at: '2026-12-10T12:00:00Z' }),
    ]
    expect(ordenarAnulados(xs).map((m) => m.id)).toEqual(['hoy', 'ayer', 'nuevo-sin-rastro', 'viejo-sin-rastro'])
  })

  it('no toca la lista que recibe', () => {
    const xs = [mov({ id: 'a', fecha: '2026-01-01' }), mov({ id: 'b', fecha: '2026-02-01' })]
    ordenarAnulados(xs)
    expect(xs.map((m) => m.id)).toEqual(['a', 'b'])
  })
})
