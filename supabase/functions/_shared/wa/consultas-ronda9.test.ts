// Ronda 9: las cuentas y las respuestas que arma el servidor, con los datos reales de Orka Pruebas del 22/12.
import { describe, expect, it } from 'vitest'
import { claveDup, duplicados, listaPague, nombreMov, pagoNombrado, separar, textoCobrar, textoDuplicado, textoGasto, textoPagar, textoPagos, textoSinPrecio, type MovPlata } from './consulta-plata'
import { avisosAbiertos, botonesAviso, listaMarcar, textoNovedades, textoPotrero, textoTodosLosAvisos, type Observacion } from './consulta-avisos'
import { pluralAnimal, textoPotreros, textoSembrado, textoTotal, type FilaAnimales } from './consulta-hacienda'
import { textoLluviaDias, textoLluviaPaso, textoLluviaViene, type LluviaCampo } from './respuesta-lluvia'
import { enderezar, leerConsulta, type CampoRef } from './consulta-pedida'
import { pedidoSemana } from './semana-pedida'
import type { Mensaje } from './tipos'

const hoy = '2026-12-22'
let n = 0
const uid = () => `${(++n).toString(16).padStart(8, '0')}-0000-4000-8000-000000000000`
const mov = (campo: string, descripcion: string, monto: number, vence: string, x: Partial<MovPlata> = {}): MovPlata => ({ id: uid(), tipo: 'gasto', estado: 'pendiente', monto, descripcion, contraparte: null, categoria: null,
  campo, campo_id: campo, vence, fecha: vence, pagado: null, serie: null, ...x })
const LP = 'La Porteña', PAM = 'Los Pampas', DG = 'Don Gilberto', TOI = 'Toimil'
const camioneta = ['2026-09-19', '2026-10-19', '2026-11-18', '2026-12-18'].map((f, i) => mov(LP, `Camioneta — cuota ${i + 3} de 6`, 3_250_000, f, { serie: '5e21' }))
const vacunas = [mov(LP, 'Factura B 0004-00002217, vacuna antiaftosa', 275_400, '2026-12-27', { contraparte: 'Veterinaria El Ombu', fecha: '2026-12-20' }),
  mov(LP, 'Factura B 0004-00002217: vacuna antiaftosa 138 dosis', 275_400, '2026-12-27', { contraparte: 'Veterinaria El Ombu', fecha: '2026-12-20' })]
const vete = [['2026-12-01', '2026-12-11'], ['2026-12-03', '2027-01-02'], ['2026-12-04', '2026-12-31']].map(([f, v]) => mov(PAM, 'Visita del veterinario', 80_000, v, { categoria: 'Veterinaria', fecha: f }))
const alquiler = mov(TOI, 'Alquiler Toimil · 144 kg de novillo', 0, '2026-12-15', { categoria: 'Alquiler de campo', serie: '38c1' })
const movs: MovPlata[] = [
  mov(LP, '110 terneros', 22_000_000, '2026-11-20'), ...camioneta, mov(LP, 'Pulverización', 6_700_000, '2026-12-01'), mov(LP, 'Inmobiliario', 2_600_000, '2026-12-05'),
  mov(LP, 'Gasoil', 1_900_000, '2026-12-08'), mov(LP, 'Sanidad', 1_350_000, '2026-12-10'), ...vacunas,
  mov(PAM, 'Urea', 8_900_000, '2026-12-01'), mov(PAM, 'Semilla', 7_800_000, '2026-12-02'), ...vete,
  mov(DG, 'Alquiler, trimestre', 5_400_000, '2026-12-01'), mov(DG, 'Dron', 2_000_000, '2026-12-03'), mov(DG, 'Siembra', 180_000, '2026-12-04'),
  mov(TOI, 'Reparación', 2_400_000, '2026-12-01'), alquiler,
  mov(TOI, 'Alquiler Toimil · 144 kg de novillo', 0, '2027-01-15', { categoria: 'Alquiler de campo', serie: '38c1' }),
]
const op = { hoy, variosCampos: true, puedeCargar: true }
const titulos = (m: Mensaje) => (m.botones ?? []).map((b) => b.titulo)
/** Lo que WhatsApp exige y lo que pidió Lau, en cualquier respuesta. */
function valido(m: Mensaje) {
  expect(m.texto.trim()).not.toBe('')
  expect([...m.texto].length).toBeLessThanOrEqual(1024)
  expect(m.texto).not.toMatch(/undefined|null|NaN|<br|^> |pago:\d|\n{3,}/m)
  expect(m.botones?.length ?? 0).toBeLessThanOrEqual(3)
  for (const b of m.botones ?? []) { expect([...b.titulo].length, b.titulo).toBeLessThanOrEqual(20); expect(b.id.length).toBeLessThanOrEqual(256) }
  if (m.lista) {
    expect(m.lista.filas.length).toBeGreaterThan(0); expect(m.lista.filas.length).toBeLessThanOrEqual(10)
    for (const f of m.lista.filas) { expect([...f.titulo].length, f.titulo).toBeLessThanOrEqual(24); expect([...(f.detalle ?? '')].length).toBeLessThanOrEqual(72); expect(f.id.length).toBeLessThanOrEqual(200) }
  }
  return m
}

describe('lo que hay que pagar', () => {
  it('un campo: un número, los tres más grandes y la lista', () => {
    const m = valido(textoPagar(movs, { ...op, campo: { id: LP, nombre: LP } }))
    expect(m.texto).toBe('📅 *En La Porteña hay $47.550.000 vencidos*\nSon 9 pagos. Los más grandes:\n\n• 110 terneros: $22.000.000\n• Camioneta, 4 cuotas: $13.000.000\n• Pulverización: $6.700.000\n\nEn los próximos 7 días vencen $550.800 más.\n\nSi ya pagaste alguno, tocalo en la lista y lo marco.')
    expect(m.botones).toBeUndefined(); expect(m.lista!.boton).toBe('Ver los pagos')
  })
  it('toda la cuenta: cada pago con su campo, y el alquiler sin precio no se estima', () => {
    const m = valido(textoPagar(movs, op))
    expect(m.texto).toContain('📅 *Tenés $74.310.000 vencidos*\nSon 16 pagos. Los más grandes:\n\n• 110 terneros: $22.000.000 (La Porteña)')
    expect(m.texto).toContain('Aparte, el alquiler de Toimil está sin precio.')
    expect([...m.texto].length).toBeLessThan(420)
    // El alquiler sin precio pregunta el monto antes de marcarlo.
    const todas = [0, 9, 18].flatMap((d) => listaPague(movs, op, d).lista!.filas)
    expect(todas.find((f) => f.id === `wac|alqsi|${alquiler.id}`)?.detalle).toMatch(/^144 kg de novillo/)
  })
  it('un solo pago, sin nombrar el campo si hay uno solo', () => {
    const m = valido(textoPagar([mov('El Uno', 'Gasoil', 100, '2026-12-01')], { ...op, variosCampos: false }))
    expect(m.texto).toBe('📅 *Tenés $100 vencidos*\nEs Gasoil, que venció el 01/12.\n\nSi ya pagaste alguno, tocalo en la lista y lo marco.')
  })
  it('nada vencido, nada para pagar y sólo cosas sin precio', () => {
    expect(valido(textoPagar([mov(LP, 'Gasoil', 500, '2027-02-01')], op)).texto).toContain('📅 *No hay nada vencido*\nLo próximo es Gasoil, $500 (La Porteña): vence el 01/02.')
    expect(valido(textoPagar([mov(LP, 'Gasoil', 500, '2026-12-23')], op)).texto).toContain('📅 *Vencen $500 en los próximos 7 días*\nEs Gasoil (La Porteña), que vence mañana.')
    expect(valido(textoPagar([], op)).texto).toContain('No hay nada para pagar')
    const m = valido(textoPagar([alquiler], op))
    expect(m.texto).toContain('*El alquiler de Toimil está sin precio*\nVenció el 15/12. Son 144 kg de novillo.'); expect(m.texto).not.toMatch(/\$\d/)
    const t = mov(LP, 'Fumigar', 0, hoy)
    expect(valido(textoPagar([t], op)).texto).toContain('*«Fumigar» está sin precio*\nVence hoy.')
    expect(textoSinPrecio(t, hoy).texto).toContain('Todavía no tiene precio')
    expect(valido(textoPagar([t, alquiler], op)).texto).toContain('*2 pagos están sin precio*')
  })
  it('quien no carga plata ve los pagos, sin marcarlos', () => {
    const m = textoPagar(movs, { ...op, puedeCargar: false })
    expect(m.lista).toBeUndefined(); expect(titulos(m)).toEqual(['Ver los pagos']); expect(m.texto).not.toContain('tocalo')
  })
  it('listas largas: se ven todos, de a tramos', () => {
    const cien = Array.from({ length: 30 }, (_, i) => mov(LP, `Pago largo de prueba número ${i} con detalle`, 1000, '2026-12-01'))
    const a = valido(listaPague(cien, op)), b = valido(listaPague(cien, op, 9))
    expect(a.lista!.filas).toHaveLength(10); expect(a.lista!.filas.at(-1)!.id).toBe('wac|pague|todos|9'); expect(b.lista!.filas[0].id).toBe(`wavence|ya|${cien[9].id}`)
    expect(valido(textoPagos(cien, op)).texto).toContain('Quedan 18 más.')
    expect(separar(cien, 'gasto', hoy).vencidos).toHaveLength(30)
  })
  it('cuotas: cuál pagaste', () => {
    const m = valido(pagoNombrado(movs, ['camioneta'], hoy)!)
    expect(m.texto).toBe('🧾 *Camioneta: hay 4 cuotas de $3.250.000 sin pagar*\nVencieron en septiembre, octubre, noviembre y diciembre.\n\n¿Cuál pagaste?')
    expect(titulos(m)).toEqual(['La de septiembre', 'Las 4', 'Elegir otra'])
    expect(m.botones![0].id).toBe(`wavence|ya|${camioneta[0].id}`)
    expect(pagoNombrado(movs, ['tractor'], hoy)).toBeNull()
    expect(pagoNombrado(movs, ['alquiler', 'toimil'], hoy)!.texto).toContain('¿Cuánto pagaste por el alquiler de Toimil?')
  })
  it('gastado: lo pagado, y aparte lo que falta', () => {
    const xs = [mov(LP, 'Gasoil', 850_000, '2026-12-10', { estado: 'liquidado', pagado: '2026-12-10' }), mov(LP, 'Urea', 25_490_000, '2026-12-30'), mov(LP, 'Viejo', 999, '2026-11-10', { estado: 'liquidado', pagado: '2026-11-10' })]
    const m = valido(textoGasto(xs, op))
    expect(m.texto).toBe('💵 *Pagaste $850.000 este mes*\n\nAparte, quedan $25.490.000 de este mes sin pagar.')
    expect(titulos(m)).toEqual(['Ver lo pagado', 'Ver lo que falta'])
    expect(valido(textoGasto([], op)).texto).toBe('💵 *No hay pagos anotados este mes*')
  })
  it('me deben: el vencido con nombre', () => {
    const xs = [mov(TOI, 'Venta de maíz', 21_400_000, '2026-11-03', { tipo: 'ingreso', contraparte: 'Cargill' }), mov(PAM, 'Venta de soja', 58_000_000, '2027-01-27', { tipo: 'ingreso', contraparte: 'Bunge' })]
    const m = valido(textoCobrar(xs, op))
    expect(m.texto).toBe('💵 *Te deben $79.400.000*\n\n⚠️ Cargill tenía que pagarte el 03/11: $21.400.000 (Venta de maíz, Toimil).\n\nEl resto todavía no venció.')
    expect(titulos(m)).toEqual(['Ya me pagó Cargill', 'Ver todo'])
    expect(valido(textoCobrar(xs, op, true)).texto).toContain('Bunge: $58.000.000')
  })
  it('alquiler sin precio: primero si se pagó', () => {
    expect(valido(textoSinPrecio(alquiler, hoy)).texto).toBe('📅 *El alquiler de Toimil venció el 15/12*\nSon 144 kg de novillo. ¿Ya lo pagaste?')
  })
  it('el nombre no repite la factura ni la cuota', () => {
    expect(nombreMov(vacunas[1])).toBe('Vacuna antiaftosa 138 dosis'); expect(nombreMov(camioneta[0])).toBe('Camioneta')
    expect(nombreMov(mov(LP, '', 1, hoy, { contraparte: 'YPF' }))).toBe('YPF')
  })
})

describe('pagos cargados dos veces', () => {
  it('la misma factura y los parecidos; nunca las cuotas', () => {
    const d = duplicados(movs)
    expect(d.map((x) => [x.tipo, x.movs.length])).toEqual([['misma', 2], ['parecido', 3]])
    const m = valido(textoDuplicado(d[0], op))
    expect(m.texto).toContain('*Es la misma factura, cargada dos veces*'); expect(m.texto).toContain('Factura B 0004-00002217')
    expect(m.botones![0].id).toBe(`wac|sacar|${vacunas[1].id}|${vacunas[0].id}`)
    const p = valido(textoDuplicado(d[1], op))
    expect(p.texto).toContain('del 01/12, 03/12 y 04/12'); expect(titulos(p)).toEqual(['Sí, fueron 3', 'Fue uno solo', 'Fueron 2'])
  })
  it('una ya pagada: se conserva la pagada', () => {
    const pagada = { ...vacunas[0], estado: 'liquidado' as const, pagado: '2026-12-10' }
    const m = valido(textoDuplicado(duplicados([pagada, vacunas[1]])[0], op))
    expect(m.texto).toContain('*Esta factura ya figura pagada*'); expect(m.botones![0].id).toBe(`wac|sacar|${pagada.id}|${vacunas[1].id}`)
  })
  it('«Son distintas» no se vuelve a avisar; otro proveedor, otra factura u otro monto no es repetido', () => {
    expect(duplicados(vacunas, new Set([claveDup(vacunas.map((v) => v.id))]))).toEqual([])
    expect(duplicados([vacunas[0], { ...vacunas[1], contraparte: 'Otra' }])).toEqual([])
    expect(duplicados([vacunas[0], { ...vacunas[1], monto: 1 }])).toEqual([])
    expect(duplicados([mov(LP, 'Factura A 0001-00000100', 50, hoy, { categoria: 'x' }), mov(LP, 'Factura A 0001-00000101', 50, hoy, { categoria: 'x' })])).toEqual([])
    expect(duplicados(vacunas.map((v) => ({ ...v, estado: 'liquidado' as const })))).toEqual([])
  })
  it('sin permiso para cargar, se ve pero no se toca', () => {
    expect(textoDuplicado(duplicados(vacunas)[0], { ...op, puedeCargar: false }).botones).toBeUndefined()
  })
})

const obs = (campo: string, potrero: string, fecha: string, cabezas: number | null, x: Partial<Observacion> = {}): Observacion => ({ id: uid(), potrero_id: uid(), potrero, campo_id: campo, campo, fecha, agua: null, pasto: null, electrico: null, cultivo: null, en_tratamiento: false, conteo: null, conteo_de: null, conteo_categoria: null, novedad: null, cabezas, marcas: [], ...x })
describe('avisos del campo', () => {
  const o = { hoy, variosCampos: true, puedeCargar: true, puedeTarea: true }
  const b7 = obs(LP, '7B', '2026-12-04', 15, { agua: 'baja', novedad: 'Bebedero bajo' }), d3 = obs(PAM, '3D', '2026-12-01', 14, { electrico: 'cortado' }), b9 = obs(LP, '9B', '2026-12-04', 9, { novedad: 'El molino hacía ruido' })
  const c1 = obs(TOI, '1C', '2026-11-30', 0, { agua: 'seca' }), viejo = obs(LP, '2B', '2026-11-01', 50, { agua: 'seca' }), todos = [c1, b9, b7, d3, viejo]
  it('primero lo que afecta animales; vacíos al final; más de 30 días, afuera', () => {
    const as = avisosAbiertos(todos, hoy)
    expect(as.map((a) => a.obs.potrero)).toEqual(['3D', '7B', '9B', '1C'])
    const m = valido(textoNovedades(as, o, null))
    expect(m.texto).toBe('⚠️ *Lo primero: el 3D de Los Pampas*\nEléctrico cortado. Se anotó hace 21 días y hay 14 animales.\n\n*También se anotó*\n• 7B de La Porteña: bebedero bajo, 15 animales\n• 9B de La Porteña: el molino hacía ruido, 9 animales\n\nHay 1 aviso más, en un potrero sin animales. ¿Algo ya se arregló?')
    expect(titulos(m)).toEqual(['Marcar lo arreglado', 'Ver todos los avisos'])
    valido(textoTodosLosAvisos(as, o)); valido(listaMarcar(as, o))
  })
  it('resuelto en la app no aparece; «sigue igual» sí', () => {
    const r = { ...b7, marcas: [{ tipo: 'agua' as const, estado: 'resuelto' as const, fecha: '2026-12-21', quien: 'Juan' }, { tipo: 'novedad' as const, estado: 'resuelto' as const, fecha: '2026-12-21', quien: 'Juan' }] }
    expect(avisosAbiertos([r], hoy)).toEqual([])
    const f = valido(textoPotrero({ id: b7.potrero_id, nombre: '7B', campo_id: LP, campo: LP, estado: 'ganadero', cultivo: null, descanso: null, categorias: [{ categoria: 'vaca', n: 15 }], obs: r }, o, pluralAnimal))
    expect(f.texto).toContain('✅ Juan lo marcó arreglado ayer'); expect(titulos(f)).toEqual(['Mapa del 7B'])
    expect(avisosAbiertos([{ ...b7, marcas: [{ tipo: 'agua', estado: 'sigue', fecha: '2026-12-21', quien: null }] }], hoy)).toHaveLength(1)
  })
  it('un potrero: con animales, vacío, y a quien sólo mira no se le ofrece cambiar nada', () => {
    const ficha = (x: Observacion, categorias: { categoria: string; n: number }[] | null) => ({ id: x.potrero_id, nombre: x.potrero, campo_id: x.campo_id, campo: x.campo, estado: 'ganadero', cultivo: null, descanso: null, categorias, obs: x })
    const a = valido(textoPotrero(ficha(b9, [{ categoria: 'vaca', n: 9 }]), o, pluralAnimal))
    expect(a.texto).toBe('📍 *9B de La Porteña: 9 animales*\n9 vacas.\n\nHace 18 días se anotó: el molino hacía ruido. ¿Cómo quedó?'); expect(titulos(a)).toEqual(['Ya se arregló', 'Sigue igual', 'Hacer una tarea'])
    const v = valido(textoPotrero(ficha(c1, []), o, pluralAnimal))
    expect(v.texto).toContain('*El 1C de Toimil no tiene animales*'); expect(v.texto).toContain('antes de meter hacienda'); expect(titulos(v)[0]).toBe('Ya tiene agua')
    expect(botonesAviso(avisosAbiertos([b9], hoy)[0], { ...o, puedeCargar: false }).map((b) => b.titulo)).toEqual(['Mapa del 9B'])
    expect(textoPotrero(ficha({ ...b9, cabezas: null }, null), o, pluralAnimal).texto).not.toMatch(/animales/)
  })
  it('sin avisos, y un solo campo no se nombra', () => {
    expect(valido(textoNovedades([], o, { campo: LP, fecha: '2026-12-18' })).texto).toBe('✅ *No quedó ningún aviso abierto*\nLa última recorrida fue en La Porteña, el viernes.')
    expect(textoNovedades(avisosAbiertos([b7], hoy), { ...o, variosCampos: false }, null).texto).not.toContain(LP)
  })
  it('lo que se cargó después de contar no falta (30/12)', () => {
    expect(avisosAbiertos([obs(LP, '2C', hoy, 308, { conteo: 150, conteo_de: 150, conteo_categoria: 'vaca' })], hoy)).toEqual([])
    expect(avisosAbiertos([obs(LP, '2C', hoy, 308, { conteo: 147, conteo_de: 150, conteo_categoria: 'vaca' })], hoy)[0].senales[0].texto).toBe('faltan 3, se contaron 147 de 150 vacas')
  })
  it('«vacas abortadas» va primero, aunque el potrero figure vacío (30/12)', () => {
    const as = avisosAbiertos([b7, obs(LP, '7B', hoy, 0, { novedad: 'Vacas abortadas' })], hoy)
    expect(as[0].senales[0].texto).toBe('vacas abortadas')
  })
  it('el conteo cuenta tres días y no los demás', () => {
    expect(avisosAbiertos([obs(LP, '4B', '2026-12-20', 20, { conteo: 18, conteo_de: 20 })], hoy)[0].senales[0].texto).toBe('faltan 2, se contaron 18 de 20')
    expect(avisosAbiertos([obs(LP, '4B', '2026-12-10', 20, { conteo: 18, conteo_de: 20 })], hoy)).toEqual([])
  })
})

describe('animales y sembrado', () => {
  const campos = [LP, TOI, 'La Cubana'].map((c) => ({ id: c, nombre: c })), o = { variosCampos: true, campos, puedeCargar: true }
  const f = (campo: string, potrero: string, categoria: string, k: number): FilaAnimales => ({ campo_id: campo, campo, potrero_id: campo + potrero, potrero, categoria, n: k })
  const fs = [f(LP, '1B', 'vaca', 44), f(TOI, '4C', 'ternero', 7), f(TOI, '4C', 'novillo', 31), f(LP, '3B', 'vaca', 17), f(LP, '10B', 'oveja', 12), f(LP, '10B', 'vaca', 4), f(LP, '11B', 'vaca', 16)]
  it('por potrero, con los empates juntos', () => {
    const m = valido(textoPotreros(fs, o))
    expect(m.texto).toBe('🐄 *El 1B de La Porteña tiene 44*\n\n• 4C de Toimil: 38\n• 3B de La Porteña: 17\n• 10B y 11B de La Porteña: 16 cada uno'); expect(titulos(m)).toEqual(['Mapa del 1B'])
  })
  it('el total, por especie y por campo', () => {
    const m = valido(textoTotal(fs, o))
    expect(m.texto).toBe('🐄 *Tenés 131 animales*\nSon 119 vacunos y 12 ovinos.\n\n• La Porteña: 93\n• Toimil: 38\n\nEn La Cubana no hay.')
    expect(valido(textoTotal([], o)).texto).toContain('Todavía no hay animales cargados')
  })
  it('una categoría: dónde y cuántos', () => {
    expect(textoPotreros(fs, o, { categoria: 'ternero' }).texto).toBe('🐄 *El 4C de Toimil tiene 7 terneros*')
    expect(textoPotreros(fs, o, { categoria: 'vaca', total: true }).texto).toMatch(/^🐄 \*Tenés 81 vacas\*\n\n• 1B de La Porteña: 44\n/)
    expect(textoPotreros(fs, o, { categoria: 'toro' }).texto).toBe('🐄 *No hay toros cargados*')
  })
  it('muchos potreros: lo que queda suma bien', () => {
    const xs = Array.from({ length: 40 }, (_, i) => f(LP, `${i}Z`, 'vaca', 40 - i)), m = valido(textoPotreros(xs, o))
    expect(m.texto).toContain(`Hay ${820 - 40 - 39 - 38 - 37 - 36} más en otros 35 potreros.`)
    valido(textoPotreros(xs, o, { todos: true }))
  })
  it('sembrado: lo cargado y sólo lo que falta', () => {
    const c = (campo: string, potrero: string, cultivo: string | null, estado: string, hectareas: number | null = null) => ({ id: uid(), potrero, campo, campo_id: campo, cultivo, estado, hectareas })
    const m = valido(textoSembrado([c(DG, '1A', 'Raigrás', 'siembra', 16), c(LP, '4B', 'Raigrás', 'cultivo'), c('Prueba', '1E', null, 'cultivo', 33)], o))
    expect(m.texto).toBe('🌱 *Raigrás en 2 potreros*\n\n• 1A de Don Gilberto: 16 ha, en siembra\n• 4B de La Porteña\n\nEl 1E de Prueba figura en cultivo, sin decir cuál. ¿También es raigrás?')
    expect(titulos(m)).toEqual(['Sí, raigrás', 'Es otro', 'No hay cultivo'])
    expect(textoSembrado([], { ...o, campo: { id: TOI, nombre: TOI } }).texto).toContain('En Toimil no hay nada sembrado')
  })
})

describe('lluvia: siempre dice dónde', () => {
  const o = { hoy, variosCampos: true, puedeCargar: true }, seco = [0, 0, 0, 0, 0, 0, 0]
  const real: LluviaCampo[] = ([['La Cubana', 91], [PAM, 26], ['Prueba2', 26], ['Prueba', 21], [DG, 20], [LP, 16], [TOI, 16]] as const).map(([campo, semana]) => ({ campo, semana, proximos: seco }))
  it('los datos del 22/12', () => {
    expect(valido(textoLluviaPaso(real, o)).texto).toBe('🌧️ *Donde más llovió fue en La Cubana: 91 mm*\nEn los últimos 7 días.\n\n• Los Pampas y Prueba2: 26 mm\n• Prueba: 21 mm\n• Don Gilberto: 20 mm\n• La Porteña y Toimil: 16 mm')
    expect(textoLluviaPaso(real, o).texto).not.toMatch(/entre \d/)
  })
  it('un campo preguntado y uno solo en la cuenta', () => {
    const t = [{ campo: TOI, semana: 16, proximos: [5, 0, 0, 0, 0, 0, 0] }]
    expect(textoLluviaPaso(t, { ...o, campo: { id: 't', nombre: TOI } }).texto).toBe('🌧️ *En Toimil llovieron 16 mm*\nEn los últimos 7 días. Para hoy se calculan 5 mm en total.')
    expect(textoLluviaPaso(t, { ...o, variosCampos: false }).texto).toMatch(/^🌧️ \*Llovieron 16 mm\*/)
    expect(textoLluviaViene([{ campo: TOI, semana: 0, proximos: [0, 0, 12, 0, 0, 0, 0] }], { ...o, variosCampos: false }).texto).toBe('🌧️ *El jueves se esperan 12 mm*\nEl resto de la semana, seco.')
  })
  it('pronóstico: dónde sí, dónde no, y parecidos', () => {
    const p = (campo: string, jue: number): LluviaCampo => ({ campo, semana: 0, proximos: [0, 0, jue, 0, 0, 0, 0] })
    const m = valido(textoLluviaViene([p('La Cubana', 35), p(PAM, 22), p('Prueba2', 22), p(LP, 12), p(TOI, 12), p('Prueba', 0), p(DG, 0)], o))
    expect(m.texto).toBe('🌧️ *El jueves llueve en 5 de tus 7 campos*\n\n• La Cubana: 35 mm\n• Los Pampas y Prueba2: 22 mm\n• La Porteña y Toimil: 12 mm\n\nEn Prueba y Don Gilberto no se espera lluvia esta semana.')
    expect(textoLluviaViene([p(LP, 20), p(TOI, 24)], o).texto).toBe('🌧️ *El jueves llueve en todos tus campos, unos 22 mm*\nDonde más, en Toimil: 24 mm.')
    expect(textoLluviaViene(real, o).texto).toContain('No se espera lluvia en ninguno de tus campos')
    valido(textoLluviaDias([p(LP, 20), p(TOI, 24)], o))
  })
  it('sin ubicación, sin respuesta del clima y con pluviómetro', () => {
    expect(textoLluviaPaso(real.slice(0, 2), { ...o, sinUbicar: ['Nuevo'] }).texto).toContain('Falta Nuevo, que no tiene ubicación en la app.')
    const m = valido(textoLluviaViene([], { ...o, sinDatos: [TOI], cargadas: [{ campo: TOI, fecha: hoy, mm: 6 }] }))
    expect(m.texto).toContain('No me llegó el pronóstico'); expect(m.texto).toContain('Tu pluviómetro: 6 mm en Toimil.'); expect(titulos(m)).toEqual(['Probar de nuevo'])
  })
  it('quince campos: entra y no promedia', () => {
    const m = valido(textoLluviaPaso(Array.from({ length: 15 }, (_, i) => ({ campo: `Campo ${i}`, semana: i * 3, proximos: seco })), o))
    expect(m.texto).toContain('En otros 7 llovió menos')
  })
})

describe('qué está preguntando', () => {
  const campos: CampoRef[] = [{ id: 'lp', nombre: LP, potreros: [{ id: '9b', nombre: '9B' }, { id: '1b', nombre: '1B' }] }, { id: 'p', nombre: 'Prueba', potreros: [{ id: '1e', nombre: '1E' }] }, { id: 'p2', nombre: 'Prueba2', potreros: [{ id: '1b2', nombre: '1B' }] }, { id: 't', nombre: TOI, potreros: [{ id: '1c', nombre: '1C' }] }]
  const si: [string, object][] = [
    ['¿Cuánto llovió?', { k: 'lluvia', que: 'paso' }], ['kuanto yovio esta semana', { k: 'lluvia', que: 'paso' }], ['¿Llovió en Toimil?', { k: 'lluvia', que: 'paso', campoId: 't' }], ['¿Va a llover?', { k: 'lluvia', que: 'viene' }], ['va a llover en prueba2', { k: 'lluvia', que: 'viene', campoId: 'p2' }],
    ['¿Qué hay de nuevo?', { k: 'novedades' }], ['novedaes', { k: 'novedades' }], ['¿Cómo está el 9B?', { k: 'potrero', potreroId: '9b', campoId: 'lp' }], ['qué hay en el 1c de toimil?', { k: 'potrero', potreroId: '1c', campoId: 't' }],
    ['¿Qué tengo que pagar en La Porteña?', { k: 'pagar', campoId: 'lp' }], ['ke devo', { k: 'pagar' }], ['vensimientos', { k: 'pagar' }], ['¿Cuánto gasté este mes?', { k: 'gasto' }], ['¿Quién me debe?', { k: 'cobrar' }], ['cuanto me deben', { k: 'cobrar' }],
    ['¿Cuántos animales tengo?', { k: 'animales', que: 'total' }], ['cuantos animales hay en Prueba', { k: 'animales', que: 'total', campoId: 'p' }], ['¿En qué potreros tengo más animales?', { k: 'animales', que: 'potreros' }], ['¿Dónde están los terneros?', { k: 'animales', que: 'potreros', categoria: 'ternero' }], ['cuántas vacas tengo en toimil', { k: 'animales', que: 'total', categoria: 'vaca', campoId: 't' }],
    ['¿Qué tengo sembrado?', { k: 'sembrado' }], ['¿Qué sembré en Toimil?', { k: 'sembrado', campoId: 't' }], ['pagué la camioneta', { k: 'pague', palabras: ['camioneta'] }], ['hay pagos duplicados?', { k: 'duplicados' }],
  ]
  it.each(si)('%s', (t, q) => expect(leerConsulta(t, campos)).toEqual(q))
  it('el mismo potrero en dos campos: se elige', () => expect(leerConsulta('cómo está el 1B', campos)).toMatchObject({ k: 'elegir_potrero', nombre: '1B', opciones: [{ campo: LP }, { campo: 'Prueba2' }] }))
  // Cargas, pedidos con más de una cosa y lo que no se entiende entero: los sigue el asistente.
  it.each(['llovieron 12 mm en Toimil', 'llovió 12 en los pampas', 'pagué la camioneta, 900 mil', 'pagué 3250000 de la camioneta', 'se cortó el eléctrico del 9B', 'cuánto llovió ayer', 'cuánto llovió en noviembre', 'cuántas vacas hay en el 9B y en el 1C', 'vendí 20 terneros', 'moví las vacas del 9B al 1C', '¿cuánto gasté en gasoil?', 'qué vende Cargill', 'hola', 'sembré soja en el 9B', '¿Cuánto llovió en Toimil y en La Porteña?', 'cuántos terneros vendí', 'cuánto pagué de alquiler'])('%s → asistente', (t) => expect(leerConsulta(t, campos)).toBeNull())
  it('endereza sin romper palabras de verdad', () => { expect(enderezar('resumen semanalllllll')).toBe('resumen semanal'); expect(enderezar('hace 3 semanas')).toBe('hace 3 semanas') })
  it('el resumen semanal mal escrito es el mismo', () => {
    for (const t of ['resumen semanalllllll', 'resumne semanal', 'Resumen semnal', 'me pasas el resumen semanal']) expect(pedidoSemana(t, hoy), t).toEqual(pedidoSemana('resumen semanal', hoy))
    expect(pedidoSemana('resumen semanal', hoy)).not.toBeNull()
  })
})

describe('ronda 9: por potrero, dicho de varias formas', () => {
  const campos = [{ id: 'a', nombre: 'La Porteña', potreros: [{ id: '1', nombre: '7B' }] }, { id: 'b', nombre: 'Toimil', potreros: [{ id: '2', nombre: '7B' }] }]
  it.each(['cuántos hay por potrero?', 'cuantos animales por potrero', 'cuántos hay en cada potrero', 'cuantos animales hay por potrero', 'animales por potrero'])('%s', (t) => {
    expect(leerConsulta(t, campos)).toMatchObject({ k: 'animales', que: 'potreros' })
  })
  it.each(['pasé 10 terneros por el potrero', 'cuánto gasté por potrero', 'por potrero no sé'])('no: %s', (t) => { expect(leerConsulta(t, campos)).toBeNull() })
})

// 30/12: un paréntesis sin cerrar en el nombre de un campo hacía fallar cualquier consulta de esa cuenta, aunque no lo nombrara.
describe('nombres con símbolos: se leen como texto, nunca rompen la consulta', () => {
  const simbolos = ['(', ')', '[', ']', '{', '}', '*', '+', '?', '.', '^', '$', '|', '\\', '-', '/']
  const con = (campo: string, potrero = '9B'): CampoRef[] => [{ id: 'x', nombre: campo, potreros: [{ id: 'px', nombre: potrero }] }, { id: 't', nombre: TOI, potreros: [{ id: '1c', nombre: '1C' }] }]
  it.each(simbolos)('un campo o un potrero con «%s»', (c) => {
    for (const nombre of [`La Porteña ${c}chico`, `${c}La Porteña`, `La Porteña${c}`]) {
      for (const campos of [con(nombre), con(LP, nombre)]) {
        expect(leerConsulta('cuánto llovió esta semana?', campos), nombre).toEqual({ k: 'lluvia', que: 'paso' })
        expect(leerConsulta('¿Llovió en Toimil?', campos), nombre).toEqual({ k: 'lluvia', que: 'paso', campoId: 't' })
        expect(leerConsulta('qué hay en el 1c de toimil?', campos), nombre).toEqual({ k: 'potrero', potreroId: '1c', campoId: 't' })
      }
    }
  })
  it('un símbolo no hace de comodín: «San.a» no es «Santa»', () => expect(leerConsulta('cuánto llovió en Santa', con('San.a'))).toBeNull())
})
