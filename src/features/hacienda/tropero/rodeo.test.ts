import { describe, expect, it } from 'vitest'
import { resumirEventos } from '../senales'
import { bajadaDelRodeo, edadTexto, faltaDe, filasDeSalidas, filasDelRodeo, juntarSinCaravana, potrerosDelRodeo, queCuenta, resumirRodeo, resumirSalidos, contarPestanas, pestanasVisibles, type AnimalRodeo } from './rodeo'

const hoy = new Date('2026-10-12T12:00:00')
const HOY = '2026-10-12'
const animal = (id: string, extra: Partial<AnimalRodeo> = {}): AnimalRodeo => ({
  id, categoria: 'vaca', fecha_nacimiento: '2021-05-01', potrero_id: 'p1', caravana_visual: id, caravana_rfid: `032 ${id}`, ...extra,
})
const potreros = [{ id: 'p1', nombre: '11B', campo_id: 'c1' }, { id: 'p2', nombre: '2D', campo_id: 'c2' }]
const campos = [{ id: 'c1', nombre: 'La Porteña' }, { id: 'c2', nombre: 'Los Pampas' }]

describe('el rodeo', () => {
  const eventos = resumirEventos([
    { animal_id: '1040', tipo: 'tacto', fecha: '2026-03-10', datos: { resultado: 'prenada' } },
    { animal_id: '1033', tipo: 'tacto', fecha: HOY, datos: { resultado: 'vacia' } },
    { animal_id: '0877', tipo: 'pesaje', fecha: '2026-10-01', datos: { kg: 412 } },
    { animal_id: '1161', tipo: 'pesaje', fecha: '2026-10-01', datos: { kg: 186 } },
  ])
  const filas = filasDelRodeo(
    [
      animal('1040'),
      animal('1033'),
      animal('0877', { categoria: 'novillo', fecha_nacimiento: '2025-02-01', potrero_id: 'p2' }),
      animal('1161', { categoria: 'ternero', fecha_nacimiento: '2026-03-01' }),
      animal('1172', { caravana_rfid: null }),
      animal('x', { caravana_visual: null, caravana_rfid: null, fecha_nacimiento: null }),
      animal('y1', { categoria: 'oveja' }),
    ],
    potreros, campos, eventos, HOY, hoy,
  )

  it('ordena por lo que hay que hacer', () => {
    expect(filas.map((f) => [f.id, f.estado])).toEqual([
      ['1161', 'destetar'], ['0877', 'vender'], ['1033', 'vacia'], ['x', 'sinCaravana'], ['1172', 'sinElectronica'], ['1040', 'prenada'], ['y1', 'nada'],
    ])
  })
  it('dice qué es, dónde está y lo último que se sabe', () => {
    const f = Object.fromEntries(filas.map((x) => [x.id, x]))
    expect(f['1161']).toMatchObject({ queEs: 'Ternero, 7 meses', donde: '11B, La Porteña', ultimoDato: '186 kg' })
    expect(f['0877']).toMatchObject({ queEs: 'Novillo, 20 meses', donde: '2D, Los Pampas', ultimoDato: '412 kg' })
    expect(f['1040']!.ultimoDato).toBe('Preñada en marzo')
    expect(f['1033']!.ultimoDato).toBe('Vacía hoy')
    expect(f['x']).toMatchObject({ queEs: 'Vaca', ultimoDato: null })
  })
  it('resume por especie, campo y estado, y lo dice en una frase', () => {
    const r = resumirRodeo(filas, campos)
    expect(r.porEspecie).toEqual({ bovino: 6, ovino: 1, equino: 0 })
    expect(r.porCampo).toEqual([{ id: 'c1', nombre: 'La Porteña', cabezas: 6 }, { id: 'c2', nombre: 'Los Pampas', cabezas: 1 }])
    expect(r.porEstado.destetar).toBe(1)
    const vacunos = resumirRodeo(filas.filter((f) => f.especie === 'bovino'), campos)
    expect(bajadaDelRodeo(vacunos, r, 'bovino', false)).toBe('5 en La Porteña y 1 en Los Pampas. Más 1 ovino.')
    expect(bajadaDelRodeo(vacunos, r, 'bovino', true)).toBe('Más 1 ovino.')
    expect(bajadaDelRodeo(r, r, 'todas', false)).toBe('6 en La Porteña y 1 en Los Pampas. Son 6 vacunos y 1 ovino.')
  })
  it('una salida sin identificar resta del número pero no saca a nadie de la lista', () => {
    const salidas = filasDeSalidas([{ salidaId: 's1', potreroId: 'p1', categoria: 'vaca', motivo: 'venta', fecha: '2026-10-14', pendientes: 1, posibles: 3 }], potreros, campos)
    expect(salidas[0]).toMatchObject({ donde: '11B, La Porteña', especie: 'bovino', campoId: 'c1' })
    const r = resumirRodeo(filas, campos, salidas)
    expect(r.total).toBe(filas.length - 1)
    expect(r.porEspecie.bovino).toBe(5)
    expect(r.porCampo).toEqual([{ id: 'c1', nombre: 'La Porteña', cabezas: 5 }, { id: 'c2', nombre: 'Los Pampas', cabezas: 1 }])
    expect(r.porCategoria.find((c) => c.categoria === 'vaca')!.cabezas).toBe(3)
  })
  it('la edad en meses hasta los dos años, después en años', () => {
    expect(edadTexto('2026-09-01', hoy)).toBe('1 mes')
    expect(edadTexto('2023-01-01', hoy)).toBe('3 años')
    expect(edadTexto(null, hoy)).toBeNull()
  })
})

describe('la lista agrupada (16/11)', () => {
  const sin = { caravana_visual: null, caravana_rfid: null }
  const filas = filasDelRodeo(
    [
      animal('a', sin), animal('b', sin), animal('c', sin),
      animal('d', { ...sin, categoria: 'ternero', fecha_nacimiento: '2026-03-01' }),
      animal('e', { ...sin, categoria: 'ternero', fecha_nacimiento: '2026-03-01' }),
      animal('1040'),
      animal('f', { ...sin, potrero_id: 'p2', categoria: 'novillo' }),
      animal('g', { ...sin, potrero_id: null }),
    ],
    potreros, campos, resumirEventos([]), HOY, hoy,
  )

  it('cada potrero con lo que tiene, primero el que pide hacer algo', () => {
    const g = potrerosDelRodeo(filas)
    expect(g.map((x) => x.donde)).toEqual(['11B, La Porteña', '2D, Los Pampas', null])
    expect(g[0]).toMatchObject({ total: 6, conCaravana: 1, atender: 2 })
    expect(g[0]!.porCategoria).toEqual([{ categoria: 'vaca', n: 4 }, { categoria: 'ternero', n: 2 }])
    expect(g[2]).toMatchObject({ potreroId: null, total: 1 })
  })

  it('con caravana de a uno; sin caravana juntos por potrero, categoría y estado', () => {
    const items = juntarSinCaravana(filas)
    const animales = items.filter((i) => i.tipo === 'animal')
    const grupos = items.flatMap((i) => (i.tipo === 'grupo' ? [i.g] : []))
    expect(animales).toHaveLength(1)
    expect(grupos.map((g) => [g.donde, g.categoria, g.estado, g.n])).toEqual(
      expect.arrayContaining([
        ['11B, La Porteña', 'vaca', 'sinCaravana', 3],
        ['11B, La Porteña', 'ternero', 'destetar', 2],
        ['2D, Los Pampas', 'novillo', 'sinCaravana', 1],
        [null, 'vaca', 'sinCaravana', 1],
      ]),
    )
    expect(grupos.reduce((t, g) => t + g.n, 0) + animales.length).toBe(filas.length)
  })
})

describe('los sin caravana se distinguen (HAC-06)', () => {
  const sin = { caravana_visual: null, caravana_rfid: null, fecha_nacimiento: null }
  const vaquillona = (id: string, extra: Partial<AnimalRodeo>) => animal(id, { ...sin, categoria: 'vaquillona', ...extra })

  it('cada uno con lo que el dato ya tiene: pelaje, raza y cuándo se cargó', () => {
    const filas = filasDelRodeo(
      [
        vaquillona('a', { created_at: '2026-12-03T10:00:00', pelaje: 'Colorada' }),
        vaquillona('b', { created_at: '2026-12-05T10:00:00', raza: 'Angus' }),
        animal('t', { ...sin, categoria: 'ternero', created_at: '2025-11-20T10:00:00' }),
        animal('1040'),
      ],
      potreros, campos, resumirEventos([]), HOY, hoy,
    )
    const f = Object.fromEntries(filas.map((x) => [x.id, x]))
    expect(f['a']!.distingue).toBe('colorada, cargada el 03/12')
    expect(f['b']!.distingue).toBe('Angus, cargada el 05/12')
    expect(f['t']!.distingue).toBe('cargado el 20/11/25')
    expect(f['1040']!.distingue).toBeNull()
  })

  it('si quedan iguales, la hora; si se cargaron juntas, cuál es de cuántas', () => {
    const filas = filasDelRodeo(
      [
        vaquillona('a', { created_at: '2026-12-03T10:00:00' }),
        vaquillona('b', { created_at: '2026-12-03T14:05:00' }),
        vaquillona('d', { created_at: '2026-12-04T09:00:00' }),
        vaquillona('c', { created_at: '2026-12-04T09:00:00' }),
        vaquillona('e', { created_at: '2026-12-04T09:00:00', potrero_id: 'p2' }),
        vaquillona('x', {}),
        vaquillona('y', {}),
      ],
      potreros, campos, resumirEventos([]), HOY, hoy,
    )
    const f = Object.fromEntries(filas.map((x) => [x.id, x.distingue]))
    expect(f['a']).toBe('cargada el 03/12, a las 10:00')
    expect(f['b']).toBe('cargada el 03/12, a las 14:05')
    // Misma hora: por orden de carga y, a igual carga, por id (no cambia de una vez a otra).
    expect(f['c']).toBe('cargada el 04/12, 1 de 2 cargadas juntas')
    expect(f['d']).toBe('cargada el 04/12, 2 de 2 cargadas juntas')
    // En otro potrero ya se distingue por dónde está.
    expect(f['e']).toBe('cargada el 04/12')
    expect([f['x'], f['y']].sort()).toEqual(['1 de 2 iguales', '2 de 2 iguales'])
  })

  it('las pestañas de caravana cuentan por el dato, no por el estado', () => {
    const filas = filasDelRodeo(
      [
        animal('t', { ...sin, categoria: 'ternero', fecha_nacimiento: '2026-03-01' }), // para destetar y sin caravana
        animal('v', sin),
        animal('1172', { caravana_rfid: null }),
        animal('1040'),
      ],
      potreros, campos, resumirEventos([]), HOY, hoy,
    )
    const r = resumirRodeo(filas, campos)
    expect(r.porEstado.sinCaravana).toBe(1)
    expect(r.faltan).toEqual({ sinCaravana: 2, sinElectronica: 1 })
    expect(filas.filter((f) => faltaDe(f) === 'sinCaravana').map((f) => f.id).sort()).toEqual(['t', 'v'])
  })

  it('dice qué cuenta cada número', () => {
    expect(queCuenta(209, { sinCaravana: 208, sinElectronica: 1 }, 0)).toBe(
      'Todos (209): todas las cabezas que hay hoy en lo que mirás. Sin caravana (208): no tienen ninguna caravana, ni visible ni electrónica. Sin electrónica (1): tienen la visible pero les falta la electrónica.',
    )
  })
})

describe('el resumen de «Salieron» (HAC-10)', () => {
  it('una ternera que murió: 1 salida, «1 ternera, murió»', () => {
    const r = resumirSalidos([{ categoria: 'ternera', estado: 'muerto' }])
    expect(r).toEqual({ total: 1, porCategoria: [{ categoria: 'ternera', cabezas: 1 }], frase: '1 ternera, murió' })
  })
  it('una categoría vendida, con su género', () => {
    expect(resumirSalidos([{ categoria: 'novillo', estado: 'vendido' }, { categoria: 'novillo', estado: 'vendido' }]).frase).toBe('2 novillos, vendidos')
    expect(resumirSalidos([{ categoria: 'vaca', estado: 'vendido' }]).frase).toBe('1 vaca, vendida')
  })
  it('mezclado: cuántos se vendieron y cuántos murieron', () => {
    const r = resumirSalidos([
      { categoria: 'novillo', estado: 'vendido' },
      { categoria: 'vaca', estado: 'vendido' },
      { categoria: 'vaca', estado: 'vendido' },
      { categoria: 'ternera', estado: 'muerto' },
    ])
    expect(r.total).toBe(4)
    expect(r.porCategoria[0]).toEqual({ categoria: 'vaca', cabezas: 2 })
    expect(r.frase).toBe('Se vendieron 3 y murió 1')
  })
  it('sin salidas, nada', () => {
    expect(resumirSalidos([])).toEqual({ total: 0, porCategoria: [], frase: '' })
  })
})

describe('con un campo elegido, las mismas pestañas (HAC-11)', () => {
  const sin = { caravana_visual: null, caravana_rfid: null }
  const filas = filasDelRodeo(
    [
      animal('a', { ...sin, potrero_id: 'p2' }),
      animal('b', { ...sin, potrero_id: 'p2' }),
      animal('1172', { caravana_rfid: null }), // sin electrónica, en el otro campo
      animal('1040'),
    ],
    potreros, campos, resumirEventos([]), HOY, hoy,
  )
  const todos = contarPestanas(resumirRodeo(filas, campos), 0, 2)
  const enLosPampas = contarPestanas(resumirRodeo(filas.filter((f) => f.campoId === 'c2'), campos), 0, 2)

  it('«Sin electrónica» se ve en el campo aunque ahí sea 0', () => {
    expect(enLosPampas.sinElectronica).toBe(0)
    expect(enLosPampas.sinCaravana).toBe(2)
    const v = pestanasVisibles(enLosPampas, todos)
    expect([...v].sort()).toEqual(['salieron', 'sinCaravana', 'sinElectronica'])
  })
  it('son las mismas que con todos los campos', () => {
    expect([...pestanasVisibles(enLosPampas, todos)].sort()).toEqual([...pestanasVisibles(todos, todos)].sort())
  })
  it('lo que no hay en ningún lado no aparece', () => {
    expect(pestanasVisibles(enLosPampas, todos).has('retiro')).toBe(false)
  })
})
