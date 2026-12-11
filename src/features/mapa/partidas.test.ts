import { describe, expect, it } from 'vitest'
import { estadoDe, fueraDelBorde, hectareasDe, totalesDelMapa, type CampoMapa, type LatLng } from './reglas'
import { unirPartidas, haDePartidas, type Partida } from './partidas'
import arba from './partidas.arba.json'

// Parcelas reales del WFS de GeoARBA (Las Flores, partido 058), bajadas el 07/12.
const P = (n: string) => (arba as unknown as Record<string, Partida>)[n]!
const ha = (n: string) => hectareasDe(P(n).anillo)

describe('un campo con varias partidas (07/12)', () => {
  it('una sola partida: su borde, como siempre', () => {
    expect(unirPartidas([P('058-001401')])).toEqual({ partes: [P('058-001401').anillo], lejos: [], lejanas: [] })
  })

  it('dos que se tocan: una sola parte con las dos superficies', () => {
    const r = unirPartidas([P('058-001401'), P('058-002226')])!
    expect(r.partes).toHaveLength(1)
    expect(hectareasDe(r.partes[0]!)).toBeCloseTo(ha('058-001401') + ha('058-002226'), 0)
  })

  it('con un camino en el medio (15 m): una sola parte que cubre el camino', () => {
    for (const [a, b] of [
      ['058-000449', '058-006580'],
      ['058-002179', '058-001191'],
    ] as const) {
      const r = unirPartidas([P(a), P(b)])!
      expect(r.partes, `${a} + ${b}`).toHaveLength(1)
      const unido = hectareasDe(r.partes[0]!)
      expect(unido).toBeGreaterThan(ha(a) + ha(b))
      // El camino suma poco: nunca un 15 % más que las partidas.
      expect(unido).toBeLessThan((ha(a) + ha(b)) * 1.15)
    }
  })

  it('tres en cadena, cada una a un camino de la otra: una sola parte', () => {
    // 000449 —15 m— 006580 —26 m— 005326, aunque 000449 y 005326 estén a 165 m.
    expect(unirPartidas([P('058-000449'), P('058-006580'), P('058-005326')])!.partes).toHaveLength(1)
  })

  it('una lejos (165 m): el mismo campo en dos partes, la más grande primero', () => {
    const r = unirPartidas([P('058-005326'), P('058-000449')])!
    expect(r.partes).toEqual([P('058-000449').anillo, P('058-005326').anillo])
    expect(r.lejos).toHaveLength(1)
    expect(r.lejos[0]).toBeGreaterThan(150)
    expect(r.lejos[0]).toBeLessThan(200)
  })

  it('una a cientos de km (otro partido mal escrito): se marca como lejana', () => {
    // La misma parcela corrida 2,5° al oeste (~225 km): como escribir 059 en vez de 058.
    const lejos = { ...P('058-005326'), partida: '059-005326', anillo: P('058-005326').anillo.map(([la, lo]) => [la, lo - 2.5] as LatLng) }
    const r = unirPartidas([P('058-000449'), lejos])!
    expect(r.lejanas).toHaveLength(1)
    expect(r.lejanas[0]!.partida).toBe('059-005326')
    expect(r.lejanas[0]!.metros).toBeGreaterThan(200_000)
    // A 165 m es un pedazo separado del mismo campo, no lejana.
    expect(unirPartidas([P('058-000449'), P('058-005326')])!.lejanas).toEqual([])
  })

  it('dos grupos separados, cada uno unido por dentro', () => {
    const r = unirPartidas([P('058-000449'), P('058-006580'), P('058-001401'), P('058-002226')])!
    expect(r.partes).toHaveLength(2)
    expect(hectareasDe(r.partes[0]!)).toBeGreaterThan(hectareasDe(r.partes[1]!))
  })

  it('el orden no cambia las partes', () => {
    const a = unirPartidas([P('058-001401'), P('058-002226')])!
    const b = unirPartidas([P('058-002226'), P('058-001401')])!
    expect(hectareasDe(a.partes[0]!)).toBeCloseTo(hectareasDe(b.partes[0]!), 3)
  })

  it('la misma partida dos veces no duplica la superficie', () => {
    const r = unirPartidas([P('058-001401'), P('058-001401')])!
    expect(r.partes).toHaveLength(1)
    expect(hectareasDe(r.partes[0]!)).toBeCloseTo(ha('058-001401'), 1)
  })

  it('sin partidas con borde no inventa nada', () => {
    expect(unirPartidas([])).toBeNull()
    expect(unirPartidas([{ partida: 'x', ha: 0, anillo: [[0, 0]] as LatLng[] }])).toBeNull()
  })

  it('la suma de la boleta', () => {
    expect(haDePartidas([P('058-001401'), P('058-002226')])).toBe(10.32)
  })
})

describe('un campo en partes separadas', () => {
  const lejos = unirPartidas([P('058-000449'), P('058-005326')])!
  const [principal, otra] = lejos.partes as [LatLng[], LatLng[]]
  const campo = (potreros: CampoMapa['potreros']): CampoMapa => ({
    id: 'c', nombre: 'Malujaje', provincia: 'Buenos Aires', lat: null, lon: null, hectareas: 18,
    contorno: principal, otrasPartes: [otra], potreros,
  })
  const pot = (nombre: string, poligono: LatLng[] | null) => ({ id: nombre, nombre, hectareas: null, poligono, cabezas: 0, que: 'Vacío' })

  it('un potrero en la parte separada está adentro del campo', () => {
    expect(fueraDelBorde(otra, [principal, otra])).toBeLessThan(0.01)
    expect(fueraDelBorde(otra, [principal])).toBeGreaterThan(0.99)
  })

  it('con un potrero en cada parte, el campo queda listo; numerados como siempre', () => {
    expect(estadoDe(campo([pot('1', principal), pot('2', otra)])).tipo).toBe('listo')
    expect(estadoDe(campo([pot('1', principal), pot('2', null)])).tipo).toBe('faltan')
  })

  it('las hectáreas del campo suman todas sus partes', () => {
    expect(totalesDelMapa([campo([])]).hectareas).toBe(Math.round(ha('058-000449') + ha('058-005326')))
  })
})
