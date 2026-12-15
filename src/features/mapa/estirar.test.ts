import { describe, expect, it } from 'vitest'
import { estirarHastaElBorde } from './estirar'
import { franjasNuevas, hectareasDe, type LatLng } from './reglas'

const caja = (o: number, e: number, n: number, s: number): LatLng[] => [[n, o], [n, e], [s, e], [s, o]]

describe('estirar los potreros hasta el borde nuevo (Lau, 15/12)', () => {
  // Dos potreros uno al lado del otro (oeste y este); el borde se corre al sur: la franja toca a los dos.
  const viejo = caja(-60.02, -60, -35, -35.01)
  const potreros = [
    { id: 'a', nombre: '4C', poligono: caja(-60.02, -60.01, -35, -35.01) },
    { id: 'b', nombre: '5C', poligono: caja(-60.01, -60, -35, -35.01) },
  ]
  const nuevo = caja(-60.02, -60, -35, -35.012)
  it('cada potrero se estira por su lado', () => {
    const [f] = franjasNuevas([nuevo], [viejo], potreros)
    expect(f!.tocan.map((x) => x.nombre).sort()).toEqual(['4C', '5C'])
    const { estirados, sobra } = estirarHastaElBorde(f!.poligono, potreros, [viejo])
    expect(sobra).toEqual([])
    const franjaMitad = hectareasDe(caja(-60.02, -60.01, -35.01, -35.012))
    expect(hectareasDe(estirados.get('a')!)).toBeCloseTo(hectareasDe(potreros[0]!.poligono) + franjaMitad, 0)
    expect(hectareasDe(estirados.get('b')!)).toBeCloseTo(hectareasDe(potreros[1]!.poligono) + franjaMitad, 0)
  })
  it('con un solo potrero al lado, va entera a ese', () => {
    const [f] = franjasNuevas([caja(-60.02, -59.995, -35, -35.01)], [viejo], potreros)
    const { estirados } = estirarHastaElBorde(f!.poligono, potreros, [viejo])
    expect([...estirados.keys()]).toEqual(['b'])
  })
})

describe('corregir el borde de un potrero mueve el alambrado con los vecinos (Lau, 15/12)', () => {
  const a = { id: 'a', nombre: '1C', poligono: caja(-60.02, -60.01, -35, -35.01) }
  const b = { id: 'b', nombre: '4C', poligono: caja(-60.01, -60, -35, -35.01) }
  it('achicarlo le devuelve lo libre al de al lado', async () => {
    const { cambioDePotrero } = await import('./estirar')
    const c = cambioDePotrero(caja(-60.02, -60.012, -35, -35.01), a.poligono, [b])
    expect(c.libres).toHaveLength(1)
    expect(hectareasDe(c.devueltos.get('b')!)).toBeCloseTo(hectareasDe(caja(-60.012, -60, -35, -35.01)), 0)
    expect(c.tomados).toEqual([])
  })
  it('agrandarlo le descuenta al vecino', async () => {
    const { cambioDePotrero } = await import('./estirar')
    const c = cambioDePotrero(caja(-60.02, -60.008, -35, -35.01), a.poligono, [b])
    expect(c.libres).toEqual([])
    expect(c.tomados.map((t) => t.nombre)).toEqual(['4C'])
    expect(hectareasDe(c.tomados[0]!.queda!)).toBeCloseTo(hectareasDe(caja(-60.008, -60, -35, -35.01)), 0)
  })
})
