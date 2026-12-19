import { describe, expect, it } from 'vitest'
import { cambioDePotrero, cerrarRendijas, estirarHastaElBorde, paraCortar, pegarAlAlambrado, rendijas } from './estirar'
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

describe('un potrero dibujado encima de otros', () => {
  // Dos potreros de 0,01° × 0,01° lado a lado, como en las otras pruebas.
  const izq: LatLng[] = [[0, 0], [0.01, 0], [0.01, 0.01], [0, 0.01]]
  const der: LatLng[] = [[0, 0.01], [0.01, 0.01], [0.01, 0.02], [0, 0.02]]
  const otros = [
    { id: 'a', nombre: '1', poligono: izq },
    { id: 'b', nombre: '2', poligono: der },
  ]
  it('le saca a cada uno lo que pisa', () => {
    // Una franja de norte a sur que toma el borde este del 1 y el oeste del 2.
    const nuevo: LatLng[] = [[0, 0.008], [0.01, 0.008], [0.01, 0.012], [0, 0.012]]
    const { tomados } = cambioDePotrero(nuevo, nuevo, otros)
    expect(tomados.map((t) => t.id).sort()).toEqual(['a', 'b'])
    for (const t of tomados) expect(t.queda).not.toBeNull()
  })
  it('entero adentro de uno no va: sería un agujero', () => {
    const nuevo: LatLng[] = [[0.003, 0.003], [0.007, 0.003], [0.007, 0.007], [0.003, 0.007]]
    const { tomados } = cambioDePotrero(nuevo, nuevo, otros)
    expect(tomados).toHaveLength(1)
    expect(tomados[0]!.queda).toBeNull()
  })
})

describe('un potrero dibujado cerca del alambrado', () => {
  const grande: LatLng[] = [[0, 0], [0.01, 0], [0.01, 0.01], [0, 0.01]]
  const otros = [{ id: 'g', nombre: '4', poligono: grande }]
  it('a 10 m del alambrado se pega y le saca ese lugar (no queda en el medio)', () => {
    // Un cuadrado en la esquina noroeste, con los puntos a ~10 m (0,00009°) de los alambrados.
    const d = 0.00009
    const dibujo: LatLng[] = [[0.01 - d, d], [0.01 - d, 0.004], [0.006, 0.004], [0.006, d]]
    expect(cambioDePotrero(dibujo, dibujo, otros).tomados[0]!.queda).toBeNull()
    const q = pegarAlAlambrado(dibujo, [grande])
    const t = cambioDePotrero(q, q, otros).tomados[0]!
    expect(t.queda).not.toBeNull()
    expect(hectareasDe(t.queda!)).toBeLessThan(hectareasDe(grande) - 1)
  })
  it('una franja de lado a lado lo parte: el pedazo más grande primero', () => {
    const franja: LatLng[] = [[0.006, 0], [0.006, 0.01], [0.004, 0.01], [0.004, 0]]
    const t = cambioDePotrero(franja, franja, otros).tomados[0]!
    expect(t.queda).toBeNull()
    expect(t.partes).toHaveLength(2)
  })
})

describe('pegado justo sobre un alambrado torcido', () => {
  // Como Toimil: un potrero en diagonal (el redondeo deja los puntos pegados milímetros adentro).
  const grande: LatLng[] = [[-35.900213, -59.340964], [-35.903481, -59.336638], [-35.912117, -59.346678], [-35.908925, -59.351047]]
  const otros = [{ id: 'g', nombre: '4', poligono: grande }]
  it('una esquina dibujada contra los dos alambrados siempre le saca ese lugar', () => {
    let semilla = 7
    const azar = () => ((semilla = (semilla * 16807) % 2147483647) / 2147483647 - 0.5) * 0.0003
    for (let k = 0; k < 300; k++) {
      const dibujo: LatLng[] = [
        [-35.90228 + azar(), -59.34336 + azar()],
        [-35.900213, -59.340964],
        [-35.90150 + azar(), -59.33922 + azar()],
        [-35.90352 + azar(), -59.34143 + azar()],
      ]
      const q = pegarAlAlambrado(dibujo, [grande])
      const t = cambioDePotrero(paraCortar(q, [grande]), paraCortar(q, [grande]), otros).tomados[0]!
      expect(t.queda, `vuelta ${k}`).not.toBeNull()
      expect(hectareasDe(t.queda!)).toBeLessThan(hectareasDe(grande) - 1)
    }
  })
})

describe('rendijas entre potreros', () => {
  // Un campo de ~1 km de lado partido al medio, con una tira de ~3 m sin potrero entre los dos (Lau, 15/12).
  const [N, S, O, E] = [-35.9, -35.909, -59.34, -59.329]
  const M = (O + E) / 2
  const g = 3 / 90_000 // ~3 m de longitud a esta latitud
  const borde: LatLng[] = [[N, O], [N, E], [S, E], [S, O]]
  const uno = { id: '1', nombre: '1', poligono: [[N, O], [N, M], [S, M], [S, O]] as LatLng[] }
  const dos = { id: '2', nombre: '2', poligono: [[N, M + g], [N, E], [S, E], [S, M + g]] as LatLng[] }

  it('encuentra la tira finita y no la tierra sin potrero de verdad', () => {
    expect(rendijas([borde], [uno, dos])).toHaveLength(1)
    // Sin el 2, lo que queda es medio campo: no es una rendija.
    expect(rendijas([borde], [uno])).toHaveLength(0)
  })

  it('la tira va al potrero de al lado y no queda nada sin potrero', () => {
    const c = cerrarRendijas([borde], [uno, dos])
    expect(c.size).toBe(1)
    const despues = [uno, dos].map((p) => ({ ...p, poligono: c.get(p.id) ?? p.poligono }))
    expect(rendijas([borde], despues)).toHaveLength(0)
    const total = despues.reduce((t, p) => t + hectareasDe(p.poligono), 0)
    expect(total).toBeCloseTo(hectareasDe(borde), 1)
  })
})
