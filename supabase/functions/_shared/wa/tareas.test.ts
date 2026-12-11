import { describe, expect, it } from 'vitest'
import { partesTarea, resolverResponsable, resolverVencimiento, resumenTarea } from './tareas.ts'

// 2026-12-09 es miércoles.
const HOY = '2026-12-09'

describe('resolverVencimiento', () => {
  it('fechas dichas de cualquier forma', () => {
    expect(resolverVencimiento('2026-12-20', HOY)).toBe('2026-12-20')
    expect(resolverVencimiento('hoy', HOY)).toBe(HOY)
    expect(resolverVencimiento('mañana', HOY)).toBe('2026-12-10')
    expect(resolverVencimiento('para mañana', HOY)).toBe('2026-12-10')
    expect(resolverVencimiento('pasado mañana', HOY)).toBe('2026-12-11')
    expect(resolverVencimiento('en 3 días', HOY)).toBe('2026-12-12')
    expect(resolverVencimiento('la semana que viene', HOY)).toBe('2026-12-16')
  })
  it('el día de la semana es el próximo; el mismo día, el de la semana que viene', () => {
    expect(resolverVencimiento('el jueves', HOY)).toBe('2026-12-10')
    expect(resolverVencimiento('Lunes', HOY)).toBe('2026-12-14')
    expect(resolverVencimiento('el lunes que viene', HOY)).toBe('2026-12-14')
    expect(resolverVencimiento('el sábado', HOY)).toBe('2026-12-12')
    expect(resolverVencimiento('miércoles', HOY)).toBe('2026-12-16')
    expect(resolverVencimiento('vie', HOY)).toBe('2026-12-11')
  })
  it('dd/mm: si ya pasó, el año que viene; lo que no se entiende es null', () => {
    expect(resolverVencimiento('20/12', HOY)).toBe('2026-12-20')
    expect(resolverVencimiento('el 5/1', HOY)).toBe('2027-01-05')
    expect(resolverVencimiento('31/02', HOY)).toBeNull()
    expect(resolverVencimiento('cuando pueda', HOY)).toBeNull()
    expect(resolverVencimiento(null, HOY)).toBeNull()
  })
})

describe('resolverResponsable', () => {
  const yo = 'u-lau'
  const gente = [{ id: yo, nombre: 'Lautaro Risso' }, { id: 'u-juan', nombre: 'Juan Pérez' }, { id: 'u-fran', nombre: 'Francisco Gómez' }]
  it('«para mí» es quien escribe', () => {
    for (const d of ['yo', 'para mí', 'a mi', 'Yo mismo']) expect(resolverResponsable(d, gente, yo)).toEqual({ ok: { id: yo, nombre: 'Lautaro Risso', propio: true } })
  })
  it('el nombre de pila, sin tildes, o el comienzo del nombre', () => {
    expect(resolverResponsable('Juan', gente, yo)).toEqual({ ok: { id: 'u-juan', nombre: 'Juan Pérez', propio: false } })
    expect(resolverResponsable('juan perez', gente, yo)).toMatchObject({ ok: { id: 'u-juan' } })
    expect(resolverResponsable('a Fran', gente, yo)).toMatchObject({ ok: { id: 'u-fran' } })
    expect(resolverResponsable('u-juan', gente, yo)).toMatchObject({ ok: { id: 'u-juan' } })
  })
  it('varios con el mismo nombre o ninguno: pregunta con opciones, nunca elige', () => {
    const dos = [...gente, { id: 'u-juan2', nombre: 'Juan Gómez' }]
    const r = resolverResponsable('Juan', dos, yo)
    expect(r).toMatchObject({ motivo: 'ambiguo' })
    expect('opciones' in r && r.opciones.map((o) => o.id)).toEqual(['u-juan', 'u-juan2'])
    expect(resolverResponsable('Pedro', gente, yo)).toMatchObject({ motivo: 'no_encontrado' })
    const falta = resolverResponsable(null, gente, yo)
    expect(falta).toMatchObject({ motivo: 'falta' })
    expect('opciones' in falta && falta.opciones[0]).toMatchObject({ id: yo, propio: true })
  })
})

describe('tarjeta de la tarea', () => {
  it('qué, para quién, cuándo vence y dónde; lo que falta no se nombra', () => {
    const r = resumenTarea({ descripcion: 'vacunar la recría · urgente.', para: 'Juan', vence: '2026-12-10', lugar: '7B de La Porteña' })
    expect(r).toBe('Tarea · Vacunar la recría, urgente · para Juan · vence Jue 10/12 · 7B de La Porteña')
    expect(partesTarea(r)).toEqual({ que: 'Tarea · Vacunar la recría, urgente · para Juan · vence Jue 10/12', donde: '7B de La Porteña', cuando: '' })
    expect(resumenTarea({ descripcion: 'revisar el eléctrico', vence: null, lugar: 'Los Pampas' })).toBe('Tarea · Revisar el eléctrico · Los Pampas')
    expect(partesTarea('Tarea hecha · Revisar el eléctrico · para vos')).toEqual({ que: 'Tarea hecha · Revisar el eléctrico · para vos', donde: '', cuando: '' })
    expect(partesTarea('Lluvia de 7 mm · Los Pampas · 09/12')).toBeNull()
  })
})
