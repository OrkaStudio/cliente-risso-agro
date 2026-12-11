import { describe, expect, it } from 'vitest'
import type { CategoriaConteo } from '../api'
import { lineaDeOtrasEspecies, rotuloDeLaPiramide, totalesDelRodeo } from './rodeo-totales'

// El caso del informe (INI-01): la tarjeta decía 209 y la pirámide 197.
const delInforme: CategoriaConteo[] = [
  { categoria: 'vaca', cabezas: 120 },
  { categoria: 'ternero', cabezas: 30 },
  { categoria: 'ternera', cabezas: 28 },
  { categoria: 'vaquillona', cabezas: 12 },
  { categoria: 'toro', cabezas: 7 },
  { categoria: 'oveja', cabezas: 8 },
  { categoria: 'cordero', cabezas: 4 },
]

describe('totalesDelRodeo (INI-01)', () => {
  it('separa los vacunos del total, que es el de la tarjeta', () => {
    const t = totalesDelRodeo(delInforme)
    expect(t.total).toBe(209)
    expect(t.vacunos).toBe(197)
    expect(t.otras.map((c) => c.categoria)).toEqual(['oveja', 'cordero'])
  })

  it('el capón es ovino: no entra en los vacunos', () => {
    const t = totalesDelRodeo([{ categoria: 'vaca', cabezas: 10 }, { categoria: 'capon', cabezas: 3 }])
    expect(t.vacunos).toBe(10)
    expect(t.total).toBe(13)
  })

  it('no nombra especies sin cabezas', () => {
    expect(totalesDelRodeo([{ categoria: 'vaca', cabezas: 5 }, { categoria: 'yegua', cabezas: 0 }]).otras).toEqual([])
  })
})

describe('rótulo y línea de la pirámide', () => {
  it('con otras especies, el número de la pirámide dice que son vacunos y la línea cierra con el total', () => {
    const t = totalesDelRodeo(delInforme)
    expect(rotuloDeLaPiramide(t)).toBe('197 vacunos')
    expect(lineaDeOtrasEspecies(t)).toBe('Además: 8 ovejas y 4 corderos. En total, 209 cabezas.')
  })

  it('sólo vacunos: el número de la pirámide es el total y no hay línea', () => {
    const t = totalesDelRodeo(delInforme.filter((c) => !['oveja', 'cordero'].includes(c.categoria)))
    expect(rotuloDeLaPiramide(t)).toBe('197 cabezas')
    expect(lineaDeOtrasEspecies(t)).toBeNull()
  })

  it('tres especies y miles con punto', () => {
    const t = totalesDelRodeo([
      { categoria: 'vaca', cabezas: 1200 },
      { categoria: 'oveja', cabezas: 30 },
      { categoria: 'yegua', cabezas: 1 },
      { categoria: 'padrillo', cabezas: 1 },
    ])
    expect(rotuloDeLaPiramide(t)).toBe('1.200 vacunos')
    expect(lineaDeOtrasEspecies(t)).toBe('Además: 30 ovejas, 1 yegua y 1 padrillo. En total, 1.232 cabezas.')
  })
})
