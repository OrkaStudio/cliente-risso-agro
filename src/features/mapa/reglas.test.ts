import { describe, expect, it } from 'vitest'
import {
  restar,
  bordeDesdePotreros,
  lejosDelAlta,
  campoPendiente,
  candidatos,
  compararBorde,
  estadoDe,
  fueraDelBorde,
  recortarAlBorde,
  unirAParte,
  franjasNuevas,
  haRedondo,
  hectareasDe,
  nadaUbicado,
  pisaA,
  pisaParte,
  partesSinPotreros,
  sinParte,
  hectareasDelBorde,
  partesDe,
  preseleccion,
  type CampoMapa,
  type LatLng,
  type PotreroMapa,
} from './reglas'

// Un cuadrado de lado `km` kilómetros con la esquina en (lat, lng), cerca de Chascomús.
function cuadrado(km: number, lat = -35.5, lng = -58.0): LatLng[] {
  const dLat = km / 111.32
  const dLng = km / (111.32 * Math.cos((lat * Math.PI) / 180))
  return [
    [lat, lng],
    [lat, lng + dLng],
    [lat + dLat, lng + dLng],
    [lat + dLat, lng],
  ]
}

const potrero = (id: string, hectareas: number, extra: Partial<PotreroMapa> = {}): PotreroMapa => ({
  id,
  nombre: id,
  hectareas,
  poligono: null,
  cabezas: 0,
  que: '',
  ...extra,
})

const campo = (extra: Partial<CampoMapa> = {}): CampoMapa => ({
  id: 'c1',
  nombre: 'La Porteña',
  provincia: 'Buenos Aires',
  lat: -35.5,
  lon: -58,
  hectareas: 353,
  contorno: null,
  potreros: [],
  ...extra,
})

describe('medir', () => {
  it('un cuadrado de 1 km mide 100 ha', () => {
    expect(hectareasDe(cuadrado(1))).toBeCloseTo(100, 0)
    expect(hectareasDe(cuadrado(1).slice(0, 2))).toBe(0)
  })
  it('se redondea como se dice', () => {
    expect(haRedondo(312.4)).toBe(312)
    expect(haRedondo(4.26)).toBe(4.3)
  })
})

describe('el borde contra el alta', () => {
  it('dice si coincide, quedó adentro o afuera, o es muy distinto', () => {
    expect(compararBorde(351, 353)).toBe('coincide')
    expect(compararBorde(312, 353)).toBe('adentro')
    expect(compararBorde(380, 353)).toBe('afuera')
    expect(compararBorde(1015, 100)).toBe('muy-distinto')
    expect(compararBorde(50, null)).toBe('sin-alta')
  })
})

describe('dibujos que se pisan o se salen', () => {
  it('detecta un potrero encima de otro', () => {
    const a = potrero('1A', 100, { poligono: cuadrado(1) })
    expect(pisaA(cuadrado(1, -35.5, -57.995), [a])?.id).toBe('1A')
    expect(pisaA(cuadrado(1, -35.52, -57.95), [a])).toBeNull()
  })
  it('mide cuánto queda afuera del borde', () => {
    const borde = cuadrado(2)
    expect(fueraDelBorde(cuadrado(1), [borde])).toBeCloseTo(0, 2)
    expect(fueraDelBorde(cuadrado(1, -35.6, -58.2), [borde])).toBeCloseTo(1, 2)
  })
})

describe('qué potrero es', () => {
  const faltan = [potrero('11B', 115), potrero('8B', 45), potrero('9B', 40), potrero('10B', 33)]
  it('ordena por tamaño parecido y preselecciona si hay uno solo', () => {
    const cs = candidatos(faltan, 116)
    expect(cs.map((c) => c.id)).toEqual(['11B', '8B', '9B', '10B'])
    expect(cs[0]!.parecido).toBe(true)
    expect(preseleccion(cs)).toBe('11B')
  })
  it('con dos de tamaño parecido, que elija', () => {
    const cs = candidatos(faltan, 41)
    expect(cs.filter((c) => c.parecido).map((c) => c.id)).toEqual(['9B', '8B'])
    expect(preseleccion(cs)).toBeNull()
  })
  it('ninguno parecido: no elige por el productor', () => {
    expect(preseleccion(candidatos(faltan, 400))).toBeNull()
  })
  it('si queda uno solo, es ése', () => {
    expect(preseleccion(candidatos([potrero('2A', 40)], 233))).toBe('2A')
  })
})

describe('dónde se retoma', () => {
  it('el estado de cada campo', () => {
    expect(estadoDe(campo()).tipo).toBe('sin-borde')
    expect(estadoDe(campo({ contorno: cuadrado(2) })).tipo).toBe('sin-potreros')
    const conUno = campo({ contorno: cuadrado(2), potreros: [potrero('1A', 50), potrero('2A', 50, { poligono: cuadrado(0.5) })] })
    const e = estadoDe(conUno)
    expect(e.tipo === 'faltan' && e.faltan.map((p) => p.id)).toEqual(['1A'])
    expect(estadoDe(campo({ contorno: cuadrado(2), potreros: [potrero('1A', 50, { poligono: cuadrado(0.5) })] })).tipo).toBe('listo')
  })
  it('sigue por el primer campo que no está listo', () => {
    const listo = campo({ id: 'a', contorno: cuadrado(1), potreros: [potrero('1A', 100, { poligono: cuadrado(1) })] })
    const falta = campo({ id: 'b' })
    expect(campoPendiente([listo, falta])?.id).toBe('b')
    expect(campoPendiente([listo])).toBeNull()
    expect(nadaUbicado([falta])).toBe(true)
    expect(nadaUbicado([listo, falta])).toBe(false)
  })
})

describe('primero el mapa: borde y potreros adentro', () => {
  const campo = (extra: Partial<CampoMapa>): CampoMapa => ({ id: 'c', nombre: 'El Bajo', provincia: 'Buenos Aires', lat: null, lon: null, hectareas: 100, contorno: cuadrado(1), potreros: [], ...extra })

  it('un dibujo que quedó lejos del campo cuenta como sin dibujar', () => {
    const lejos = potrero('1C', 50, { poligono: cuadrado(0.5, -35.4, -57.9) })
    const adentro = potrero('2C', 25, { poligono: cuadrado(0.5) })
    const e = estadoDe(campo({ potreros: [lejos, adentro] }))
    expect(e.tipo).toBe('faltan')
    expect(e.tipo === 'faltan' && e.faltan.map((p) => p.id)).toEqual(['1C'])
  })

  it('el borde sale de la unión de los potreros, y los contiene a todos', () => {
    // Dos cuadrados de 1 km pegados: un rectángulo de 2 × 1 km (≈ 200 ha).
    const a = cuadrado(1)
    const dLng = 1 / (111.32 * Math.cos((-35.5 * Math.PI) / 180))
    const b = cuadrado(1, -35.5, -58.0 + dLng)
    const borde = bordeDesdePotreros([potrero('1A', 100, { poligono: a }), potrero('2A', 100, { poligono: b })])!
    expect(hectareasDe(borde)).toBeGreaterThan(195)
    expect(hectareasDe(borde)).toBeLessThan(205)
    expect(fueraDelBorde(a, [borde])).toBeLessThan(0.01)
    expect(fueraDelBorde(b, [borde])).toBeLessThan(0.01)
    expect(estadoDe(campo({ contorno: borde, potreros: [potrero('1A', 100, { poligono: a }), potrero('2A', 100, { poligono: b })] })).tipo).toBe('listo')
  })

  it('si falta dibujar algún potrero no se inventa el borde', () => {
    expect(bordeDesdePotreros([potrero('1A', 100, { poligono: cuadrado(1) }), potrero('2A', 100)])).toBeNull()
    expect(bordeDesdePotreros([])).toBeNull()
  })
})

describe('lejos del alta: primero ajustar el dibujo', () => {
  it('el doble o más, o la mitad o menos', () => {
    expect(lejosDelAlta(1686, 300)).toBe(true)
    expect(lejosDelAlta(102, 9)).toBe(true)
    expect(lejosDelAlta(40, 100)).toBe(true)
    expect(lejosDelAlta(150, 100)).toBe(false)
    expect(lejosDelAlta(70, 100)).toBe(false)
    expect(lejosDelAlta(500, null)).toBe(false)
  })
})

describe('partes dibujadas a mano (fuera de Buenos Aires, 10/12)', () => {
  const principal = cuadrado(1, -26.568, -54.758)
  const lejos = cuadrado(0.5, -26.6, -54.758)
  it('una parte separada no pisa a ninguna', () => {
    expect(pisaParte(lejos, [principal])).toBe(-1)
  })
  it('una dibujada encima de otra es la misma: se dice cuál', () => {
    expect(pisaParte(cuadrado(0.5, -26.568, -54.758), [lejos, principal])).toBe(1)
  })
  it('las hectáreas suman todas las partes, y sacar una las resta', () => {
    const partes = [principal, lejos]
    expect(hectareasDelBorde(partes)).toBeCloseTo(125, 0)
    expect(hectareasDelBorde(sinParte(partes, 1))).toBeCloseTo(100, 0)
  })
  it('sacar la principal deja a la siguiente como principal', () => {
    const quedan = sinParte([principal, lejos], 0)
    expect(partesDe({ contorno: quedan[0]!, otrasPartes: quedan.slice(1) })).toEqual([lejos])
  })
})

describe('una parte sumada sin potreros (Lau, 10/12)', () => {
  const principal = cuadrado(1, -26.568, -54.758)
  const nueva = cuadrado(0.5, -26.6, -54.758)
  const conUno = campo({ contorno: principal, otrasPartes: [nueva], potreros: [potrero('1E', 100, { poligono: principal })] })
  it('el campo no queda terminado: dice qué parte falta', () => {
    expect(partesSinPotreros(conUno)).toEqual([1])
    expect(estadoDe(conUno)).toEqual({ tipo: 'parte-sin-potreros', parte: 1 })
  })
  it('con un potrero adentro de la parte nueva, queda listo', () => {
    const listo = { ...conUno, potreros: [...conUno.potreros, potrero('2E', 25, { poligono: nueva })] }
    expect(partesSinPotreros(listo)).toEqual([])
    expect(estadoDe(listo).tipo).toBe('listo')
  })
  it('con una sola parte no cuenta', () => {
    expect(partesSinPotreros(campo({ contorno: principal, potreros: [potrero('1E', 100, { poligono: principal })] }))).toEqual([])
  })
})

describe('recortarAlBorde', () => {
  const borde: LatLng[] = [[-36, -59.1], [-36, -59.09], [-36.01, -59.09], [-36.01, -59.1]]
  it('lo que sobresale se corta y queda adentro', () => {
    const potrero: LatLng[] = [[-36, -59.095], [-36, -59.085], [-36.01, -59.085], [-36.01, -59.095]]
    const r = recortarAlBorde(potrero, [borde])!
    expect(hectareasDe(r)).toBeCloseTo(hectareasDe(potrero) / 2, 0)
    expect(fueraDelBorde(r, [borde])).toBeLessThan(0.01)
  })
  it('entero afuera no queda nada', () => {
    expect(recortarAlBorde([[-36, -59.08], [-36, -59.07], [-36.01, -59.07], [-36.01, -59.08]], [borde])).toBeNull()
  })
})

describe('unirAParte', () => {
  const cuadro = (o: number, e: number): LatLng[] => [[-35, o], [-35, e], [-35.01, e], [-35.01, o]]
  it('pegada (se pisa) agranda la parte', () => {
    const u = unirAParte(cuadro(-60.005, -59.99), cuadro(-60.02, -60))
    expect(u).not.toBeNull()
    expect(hectareasDe(u!)).toBeGreaterThan(hectareasDe(cuadro(-60.02, -60)))
  })
  it('separada no se une', () => {
    expect(unirAParte(cuadro(-59.98, -59.97), cuadro(-60.02, -60))).toBeNull()
  })
})

describe('franjasNuevas (agrandar el borde, Lau 14/12)', () => {
  // Un campo de dos potreros, oeste (4C) y este (5C); el borde nuevo se corre al este.
  const cuadro = (o: number, e: number): LatLng[] => [[-35, o], [-35, e], [-35.01, e], [-35.01, o]]
  const viejo = cuadro(-60.02, -60)
  const potreros = [
    { id: 'a', nombre: '4C', poligono: cuadro(-60.02, -60.01) },
    { id: 'b', nombre: '5C', poligono: cuadro(-60.01, -60) },
  ]
  it('el borde igual no deja franja', () => {
    expect(franjasNuevas([viejo], [viejo], potreros)).toEqual([])
  })
  it('al agrandarlo, la franja nueva toca al potrero de al lado', () => {
    const f = franjasNuevas([cuadro(-60.02, -59.995)], [viejo], potreros)
    expect(f).toHaveLength(1)
    expect(f[0]!.ha).toBeCloseTo(hectareasDe(cuadro(-60, -59.995)), 0)
    expect(f[0]!.vecinos.map((v) => v.nombre)).toEqual(['5C'])
  })
  it('sumada al vecino queda un solo potrero, más grande', () => {
    const [f] = franjasNuevas([cuadro(-60.02, -59.995)], [viejo], potreros)
    const u = unirAParte(f!.poligono, potreros[1]!.poligono)
    expect(u).not.toBeNull()
    expect(hectareasDe(u!)).toBeCloseTo(hectareasDe(cuadro(-60.01, -59.995)), 0)
  })
  it('un hilo de menos de 0,3 ha no cuenta', () => {
    expect(franjasNuevas([cuadro(-60.02, -59.99999)], [viejo], potreros)).toEqual([])
  })
})

describe('franjasNuevas: el vecino es el que queda cerca del cuerpo de la franja', () => {
  const cuadro = (o: number, e: number, n = -35, s = -35.01): LatLng[] => [[n, o], [n, e], [s, e], [s, o]]
  const potreros = [
    { id: 'a', nombre: '4C', poligono: cuadro(-60.02, -60.01) },
    { id: 'b', nombre: '5C', poligono: cuadro(-60.01, -60) },
  ]
  it('un hilo arriba del 4C no lo vuelve vecino de la franja del este', () => {
    // El borde nuevo se corre al este y, sin querer, unos metros al norte.
    const nuevo: LatLng[] = [[-34.99995, -60.02], [-34.99995, -59.995], [-35.01, -59.995], [-35.01, -60.02]]
    const [f] = franjasNuevas([nuevo], [cuadro(-60.02, -60)], potreros)
    expect(f!.vecinos.map((v) => v.nombre)).toEqual(['5C'])
  })
})

describe('franjasNuevas: una parte separada no es franja', () => {
  const cuadro = (o: number, e: number): LatLng[] => [[-35, o], [-35, e], [-35.01, e], [-35.01, o]]
  it('la parte nueva lejos del campo tiene su propio paso', () => {
    const viejo = cuadro(-60.02, -60)
    const potreros = [{ id: 'a', nombre: '1', poligono: viejo }]
    expect(franjasNuevas([viejo, cuadro(-59.95, -59.94)], [viejo], potreros)).toEqual([])
  })
})

describe('restar con un potrero rodeado', () => {
  // Un campo de 3×3 cuadras partido en nueve: si primero se resta el del medio queda un hueco, y antes ese
  // hueco se perdía y el del medio contaba como libre (15/12, Toimil: 17,7 ha «sin potrero» que no existían).
  const d = 0.003
  const celda = (i: number, j: number): [number, number][] => [
    [-36 - i * d, -59 + j * d],
    [-36 - i * d, -59 + (j + 1) * d],
    [-36 - (i + 1) * d, -59 + (j + 1) * d],
    [-36 - (i + 1) * d, -59 + j * d],
  ]
  const borde: [number, number][] = [[-36, -59], [-36, -59 + 3 * d], [-36 - 3 * d, -59 + 3 * d], [-36 - 3 * d, -59]]
  const orden = [[1, 1], [0, 0], [0, 1], [0, 2], [1, 0], [1, 2], [2, 0], [2, 1], [2, 2]] as const
  it('no queda nada libre cuando los nueve cubren el campo', () => {
    const libre = restar(borde, orden.map(([i, j]) => celda(i, j)))
    expect(libre.reduce((t, r) => t + hectareasDe(r), 0)).toBeLessThan(0.01)
  })
  it('sin el del medio, lo libre es justo ese lugar', () => {
    const libre = restar(borde, orden.slice(1).map(([i, j]) => celda(i, j)))
    expect(libre.reduce((t, r) => t + hectareasDe(r), 0)).toBeCloseTo(hectareasDe(celda(1, 1)), 1)
  })
})

describe('un pedazo sin superficie', () => {
  // Lo deja a veces el recorte entre potreros: una línea que va y vuelve. Rompía la pantalla de Campos.
  it('mide cero, no falla', () => {
    expect(hectareasDe([[-35, -60], [-35.01, -60], [-35, -60]])).toBe(0)
    expect(hectareasDe([[-35, -60], [-35.01, -60]])).toBe(0)
    expect(restar([[-35, -60], [-35.01, -60], [-35, -60]], [])).toEqual([])
  })
})
