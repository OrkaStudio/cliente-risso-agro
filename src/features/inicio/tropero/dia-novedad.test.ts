import { describe, expect, it } from 'vitest'
import type { PotreroAtencion } from '../para-atender-api'
import { cosasParaHoy } from './dia'

// AGE-05 (auditoría 07/12): el Inicio de la compu y el Hoy del celular decían «1 animales»
// y no mostraban qué anotó la recorrida en la novedad. Va aparte de dia.test.ts para no
// pisarse con otros arreglos de ese archivo.

const potrero = (extra: Partial<PotreroAtencion> = {}): PotreroAtencion => ({
  key: '8B',
  observacionId: 'o-8B',
  potrero: '8B',
  campo: 'La Porteña',
  campoId: 'c1',
  cabezas: 1,
  avisos: [{ key: 'a', tipo: 'novedad', nivel: 'atender', urgencia: 9, icon: (() => null) as never, titulo: 'Novedad', detalle: ' eléctrico cortado ' }],
  nivel: 'atender',
  urgencia: 9,
  hace: 0,
  to: '/potrero/8B',
  ...extra,
})

describe('cosasParaHoy con una novedad (AGE-05)', () => {
  it('la tarjeta trae el texto de la novedad y dice «1 animal»', () => {
    const [c] = cosasParaHoy([potrero()], [], [])
    expect(c).toMatchObject({
      titulo: 'Novedad en el 8B: eléctrico cortado',
      lugar: '8B',
      que: 'Novedad',
      nota: 'eléctrico cortado',
      datos: ['hoy', '1 animal'],
      detalle: 'Desde hoy. Hay 1 animal adentro.',
    })
  })

  it('con más animales va en plural, y otras señales no traen nota', () => {
    const [c] = cosasParaHoy(
      [potrero({ cabezas: 60, hace: 2, avisos: [{ key: 'a', tipo: 'agua', nivel: 'atender', urgencia: 1, icon: (() => null) as never, titulo: 'Sin agua' }] })],
      [],
      [],
    )
    expect(c).toMatchObject({ titulo: 'Sin agua en el 8B', que: 'Sin agua', datos: ['hace 2 días', '60 animales'] })
    expect(c!.nota).toBeUndefined()
  })

  it('el campo sin recorrer con una sola cabeza la dice en singular', () => {
    const [c] = cosasParaHoy([], [], [{ key: 'c1', campo: 'La Porteña', campoId: 'c1', cabezas: 1, hace: 20, to: '/' }])
    expect(c!.datos).toEqual(['hace 20 días', '1 cabeza adentro'])
  })
})
