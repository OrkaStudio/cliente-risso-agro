import { describe, expect, it } from 'vitest'
import { cuandoFue, mismoHecho } from './repetidos'
import { fechasParaElegir } from './fechas-elegir'
import { afirmaEjecucion, sinAfirmaciones } from './asistente'

// Ronda 7 (B1, B2): lo mismo dicho de otra forma, con errores o con otro detalle, se reconoce como lo mismo;
// cosas distintas en el mismo potrero, no.
describe('mismoHecho', () => {
  const iguales: [string, string][] = [
    ['el molino hace ruido', 'Molino con ruido, posiblemente roto'],
    ['el molino hace ruido', 'molin ruidoso'],
    ['bebedero bajo', 'el vebedero estaba con poca agua'],
    ['se cortó el eléctrico', 'boyero sin corriente'],
    ['eletrico cortado', 'Se cortó el eléctrico'],
    ['vaca caída', 'hay una vaca tirada'],
    ['vaquillona rengueando', 'vaquillona renga'],
    ['alambre roto', 'se cayó un poste del alambrado'],
  ]
  for (const [a, b] of iguales) it(`«${a}» = «${b}»`, () => expect(mismoHecho({ texto: a }, { texto: b })).toBe(true))
  const distintos: [string, string][] = [
    ['pasto abundante', 'bebedero bajo'],
    ['vaca caída', 'vaca muerta'],
    ['vaca rengueando', 'ternero rengueando'],
    ['molino con ruido', 'eléctrico cortado'],
    ['hay mucho pasto', 'se murió un ternero'],
  ]
  for (const [a, b] of distintos) it(`«${a}» ≠ «${b}»`, () => expect(mismoHecho({ texto: a }, { texto: b })).toBe(false))
  it('el agua marcada cuenta aunque el texto no diga «agua»', () => expect(mismoHecho({ texto: 'falta', agua: 'seca' }, { texto: 'bebedero vacío' })).toBe(true))
})

describe('cuandoFue', () => {
  it('hoy, ayer o la fecha, en hora argentina', () => {
    expect(cuandoFue('2026-12-04T20:15:29Z', '2026-12-04')).toBe('hoy a las 17:15')
    expect(cuandoFue('2026-12-03T13:02:00Z', '2026-12-04')).toBe('ayer a las 10:02')
    expect(cuandoFue('2026-12-01T13:02:00Z', '2026-12-04')).toBe('el 01/12')
    // 01:30 del 5 en UTC es 22:30 del 4 en Argentina.
    expect(cuandoFue('2026-12-05T01:30:00Z', '2026-12-04')).toBe('hoy a las 22:30')
  })
})

// Ronda 7 (B3): días concretos, no «fin de mes».
describe('fechasParaElegir', () => {
  const f = fechasParaElegir('2026-12-04')
  it('arranca mañana, sin repetidos, en orden y con el día de la semana', () => {
    expect(f[0]).toMatchObject({ fecha: '2026-12-05', titulo: 'Sáb 05/12 · mañana', detalle: 'en 1 día' })
    expect(new Set(f.map((x) => x.fecha)).size).toBe(f.length)
    expect([...f.map((x) => x.fecha)].sort()).toEqual(f.map((x) => x.fecha))
    expect(f.every((x) => /^(Dom|Lun|Mar|Mié|Jue|Vie|Sáb) \d\d\/\d\d/.test(x.titulo) && [...x.titulo].length <= 24)).toBe(true)
  })
  it('incluye fin de mes con su fecha y el mes siguiente', () => {
    expect(f.find((x) => x.fecha === '2026-12-31')?.titulo).toBe('Jue 31/12 · fin de mes')
    expect(f.some((x) => x.fecha.startsWith('2027-01'))).toBe(true)
    expect(f.length).toBeLessThanOrEqual(9)
  })
  it('a fin de mes no ofrece días pasados', () => {
    const g = fechasParaElegir('2026-12-30')
    expect(g.every((x) => x.fecha > '2026-12-30')).toBe(true)
    expect(g[0].fecha).toBe('2026-12-31')
  })
})

// Ronda 7 (A4): «me confundí, perdón» terminaba en «No pude terminar esta respuesta».
describe('afirmaciones de haber hecho algo', () => {
  it('lo que hizo la persona, las negaciones y el subjuntivo no cuentan', () => {
    for (const t of ['Lo guardaste a las 17:15.', 'No pasa nada, no cargué nada nuevo.', 'Ya los tenés cargados desde las 17:15.', 'Pedile al dueño que lo cargue.', 'No volví a cargar los terneros.'])
      expect(afirmaEjecucion(t), t).toBe(false)
  })
  it('lo que el bot dice que hizo, sí', () => {
    for (const t of ['Registré la lluvia.', 'Ya lo guardé.', 'Anotado: 15 mm.', 'Di de baja el ternero.'])
      expect(afirmaEjecucion(t), t).toBe(true)
  })
  it('se saca sólo la frase falsa y queda el resto', () => {
    expect(sinAfirmaciones('Dale, no pasa nada. Los guardé a las 17:15.\n\n¿Querés cargar algo más?')).toBe('Dale, no pasa nada.\n\n¿Querés cargar algo más?')
    expect(sinAfirmaciones('Registré la lluvia.')).toBe('')
  })
})
