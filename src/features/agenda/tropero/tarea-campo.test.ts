import { describe, expect, it } from 'vitest'
import { cuantosAnimales, notaDeNovedad, queConNota, textoTarea } from './tarea-campo'

const p = { potrero: '8B', campo: 'La Porteña', cabezas: 1, hace: 0 }

describe('textoTarea (AGE-05)', () => {
  it('la novedad dice qué pasó y el plural va bien con un animal', () => {
    expect(textoTarea(p, { tipo: 'novedad', titulo: 'Novedad', detalle: '  eléctrico cortado ' })).toEqual({
      titulo: 'Novedad en el 8B: eléctrico cortado',
      detalle: 'La Porteña · 1 animal adentro · lo vio la recorrida hoy',
    })
  })

  it('con varios animales dice «animales»', () => {
    expect(textoTarea({ ...p, cabezas: 60, hace: 3 }, { tipo: 'agua', titulo: 'Sin agua' }).detalle).toBe(
      'La Porteña · 60 animales adentro · lo vio la recorrida hace 3 días',
    )
  })

  it('sin animales no los nombra', () => {
    expect(textoTarea({ ...p, cabezas: 0, hace: 1 }, { tipo: 'electrico', titulo: 'Eléctrico cortado' })).toEqual({
      titulo: 'Eléctrico cortado en el 8B',
      detalle: 'La Porteña · lo vio la recorrida ayer',
    })
  })

  it('el detalle de otras señales (el conteo) no se cuelga del título', () => {
    expect(textoTarea(p, { tipo: 'conteo', titulo: 'Faltan 3', detalle: 'contó 57 de 60' }).titulo).toBe('Faltan 3 en el 8B')
  })

  it('una novedad vacía no deja los dos puntos colgando', () => {
    expect(textoTarea(p, { tipo: 'novedad', titulo: 'Novedad', detalle: '   ' }).titulo).toBe('Novedad en el 8B')
  })
})

describe('las piezas que comparten la Agenda, el Inicio y el Hoy (AGE-05)', () => {
  it('cuantosAnimales: uno en singular, los demás en plural', () => {
    expect(cuantosAnimales(1)).toBe('1 animal')
    expect(cuantosAnimales(2)).toBe('2 animales')
    expect(cuantosAnimales(60)).toBe('60 animales')
  })

  it('notaDeNovedad: sólo las novedades con texto', () => {
    expect(notaDeNovedad({ tipo: 'novedad', detalle: '  eléctrico cortado ' })).toBe('eléctrico cortado')
    expect(notaDeNovedad({ tipo: 'novedad', detalle: '   ' })).toBeUndefined()
    expect(notaDeNovedad({ tipo: 'novedad' })).toBeUndefined()
    expect(notaDeNovedad({ tipo: 'conteo', detalle: 'contó 57 de 60' })).toBeUndefined()
  })

  it('queConNota: suma la nota sólo si la hay', () => {
    expect(queConNota('Novedad', 'eléctrico cortado')).toBe('Novedad: eléctrico cortado')
    expect(queConNota('Agua baja')).toBe('Agua baja')
  })
})
