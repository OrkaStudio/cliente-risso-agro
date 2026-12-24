import { describe, it, expect } from 'vitest'
import { botonesSemana, botonSemana, elegirSemana, pedidoDeBoton, pedidoSemana, semanaActual } from './semana-pedida'
import { armarResumen, leyendaResumen, semanaVacia, textoResumen } from './semanal-resumen'
import { climaSemana, leerClima } from './clima-semana'
import { semanaOrkaPruebas } from './__fixtures__/semana-orka-pruebas'
import { payloadDocumentoBotones } from '../../wa-webhook/meta'
import { sumarDias } from './texto'

const SAB = '2026-12-19', LUN = '2026-12-21', CUENTA = '11111111-1111-4111-8111-111111111111'
const dias = (t: string, hoy = SAB) => { const p = pedidoSemana(t, hoy); return p && 'periodo' in p ? [p.periodo.desde, p.periodo.hasta, p.periodo.modo] : p }

describe('qué semana pide', () => {
  for (const t of ['resumen semanal', '«resumen semanal»', 'Mandame mi resumen semanal', 'Mostrame el resumen de esta semana', 'Quiero el resumen semanal del campo',
    'hola, me podés mandar el resumen de la semana por favor?', 'Pasame el resumen semanal.', 'resumen de la semana'])
    it(`${t} → del lunes a hoy`, () => expect(dias(t)).toEqual(['2026-12-14', SAB, 'en_curso']))
  for (const t of ['resumen de la semana pasada', 'Mandame el resumen semanal de la semana pasada', 'resumen semana anterior', 'resumen anterior', 'resumen de hace una semana',
    'resumen del 7 al 13 de diciembre', 'resumen del 7/12 al 13/12', 'resumen de la semana del 10 de diciembre', 'resumen de la semana del 10', 'resumen del 2026-12-07'])
    it(`${t} → lunes a domingo pasados`, () => expect(dias(t)).toEqual(['2026-12-07', '2026-12-13', 'pasada']))
  it('más atrás', () => {
    expect(dias('resumen de la semana antepasada')).toEqual(['2026-11-30', '2026-12-06', 'pasada'])
    expect(dias('resumen de hace 3 semanas')).toEqual(['2026-11-23', '2026-11-29', 'pasada'])
    expect(dias('resumen de la semana del 5 de marzo')).toEqual(['2026-03-02', '2026-03-08', 'pasada'])
    expect(dias('resumen del 30 al 6 de diciembre')).toEqual(['2026-11-30', '2026-12-06', 'pasada'])
  })
  it('sin año, la última que pasó', () => {
    expect(dias('resumen de la semana del 29 de diciembre', '2027-01-06')).toEqual(['2026-12-28', '2027-01-03', 'pasada'])
    expect(dias('resumen del 28 de diciembre al 3 de enero', '2027-01-06')).toEqual(['2026-12-28', '2027-01-03', 'pasada'])
  })
  it('días sueltos, hasta 7; los que siguen, hasta hoy', () => {
    expect(dias('resumen del 9 al 12 de diciembre')).toEqual(['2026-12-09', '2026-12-12', 'pasada'])
    expect(dias('resumen del 16 al 20 de diciembre')).toEqual(['2026-12-16', SAB, 'en_curso'])
    expect(dias('resumen del 1 al 15 de diciembre')).toEqual({ elegir: 'larga' })
  })
  it('un lunes, la que cerró ayer, con lo pendiente de hoy', () => {
    expect(dias('resumen semanal', LUN)).toEqual(['2026-12-14', '2026-12-20', 'cerrada'])
    expect(dias('resumen de la semana pasada', LUN)).toEqual(['2026-12-14', '2026-12-20', 'cerrada'])
    expect(semanaActual('2026-12-22')).toMatchObject({ desde: LUN, hasta: '2026-12-22', modo: 'en_curso' })
  })
  it('una que no empezó, o ver cuáles hay', () => {
    expect(dias('resumen de la semana que viene')).toEqual({ elegir: 'futura' })
    expect(dias('resumen de la semana del 28/12/2026')).toEqual({ elegir: 'futura' })
    expect(dias('resumenes anteriores')).toEqual({ elegir: 'lista' })
  })
  for (const t of ['resumen', 'resumen del campo', 'En el resumen semanal me falta el potrero 5', 'resumen del 7', 'resumen del mes', 'resumen de gastos', 'cancelar', 'llovieron 20 mm la semana pasada', 'activar resumen semanal'])
    it(`no toma «${t}»`, () => expect(pedidoSemana(t, SAB)).toBeNull())
})

describe('botones y lista', () => {
  it('cada botón lleva su cuenta y vuelve a la misma semana', () => {
    const b = botonesSemana(semanaActual(SAB), CUENTA)
    expect(b.map((x) => x.titulo)).toEqual(['Semana pasada', 'Elegir semana'])
    const x = botonSemana(b[0].id)!
    expect(x).toEqual({ que: '2026-12-07', cuenta: CUENTA })
    const p = pedidoDeBoton(x.que, SAB)
    expect('periodo' in p && botonesSemana(p.periodo, CUENTA).map((y) => y.titulo)).toEqual(['Semana anterior', 'Esta semana', 'Elegir semana'])
    expect(botonSemana('wasem|x|y')).toBeNull(); expect(botonSemana(undefined)).toBeNull()
  })
  it('la lista entra en los límites de WhatsApp', () => {
    const l = elegirSemana('lista', CUENTA, SAB)
    expect(l.lista.filas).toHaveLength(9)
    expect(l.lista.filas[1]).toMatchObject({ titulo: '7 al 13 dic', detalle: 'La semana pasada' })
    expect(l.lista.filas[2].titulo).toBe('30 nov al 6 dic')
    for (const f of l.lista.filas) expect(f.titulo.length).toBeLessThanOrEqual(24)
    // El ejemplo que se le da tiene que andar.
    expect(dias(/«(.+?)»/.exec(l.texto)![1])).toEqual(['2026-10-05', '2026-10-11', 'pasada'])
  })
  it('el PDF va de encabezado, con los botones debajo', () => {
    const p = payloadDocumentoBotones('549', 'media', 'r.pdf', 'texto', botonesSemana(semanaActual(SAB), CUENTA)) as { type: string; interactive: { type: string; header: unknown; action: { buttons: unknown[] } } }
    expect(p.type).toBe('interactive'); expect(p.interactive.type).toBe('button'); expect(p.interactive.action.buttons).toHaveLength(2)
    expect(p.interactive.header).toEqual({ type: 'document', document: { id: 'media', filename: 'r.pdf' } })
  })
})

describe('el contenido según la semana', () => {
  const con = (t: string, hoy: string) => { const s = semanaOrkaPruebas(), p = pedidoSemana(t, hoy)!; if ('periodo' in p) s.periodo = p.periodo; return s }
  it('en curso: hasta hoy, letras de los días que son y sin «lunes pasado»', () => {
    const s = con('resumen semanal', '2026-12-16'); s.clima = { semana: [0, 20, 5], antes: 10, pronostico: [8, 1, 0, 0, 0, 0, 0] }
    const r = armarResumen(s)
    expect(r.rangoDias).toBe('Del lunes 14 a hoy, miércoles 16 de diciembre')
    expect(r.lluvia!.dias!.map((d) => d.letra).join('')).toBe('LMM')
    expect(r.lluvia!.nota).toBe('Para los próximos 7 días se esperan **9 mm**, sobre todo hoy.')
    expect(r.hacienda!.campos!.contra).toBe('el lunes'); expect(r.proximo).toBe('lunes 21 de diciembre')
    expect(textoResumen(r)).not.toContain('Esta semana')
  })
  it('días sueltos: la letra es la del día', () => {
    const s = con('resumen del 10 al 12 de diciembre', SAB); s.clima = { semana: [3, 0, 2], antes: 0, pronostico: [] }
    expect(armarResumen(s).lluvia!.dias!.map((d) => d.letra).join('')).toBe('JVS')
  })
  it('pasada: lo que pasó, en pasado, sin lo pendiente ni lo que viene de hoy', () => {
    const s = con('resumen de la semana pasada', SAB); s.clima = { ...s.clima!, pronostico: [] }
    const r = armarResumen(s)
    expect([r.pendientes, r.viene, r.atrasado, r.panel.pendientes, r.lluvia!.nota]).toEqual([null, null, null, null, null])
    expect(r.hacienda!.titulo).toBe('Tenías 207 vacunos.'); expect(r.hacienda!.campos!.contra).toBe('el lunes 7/12')
    expect(r.proximo).toBe('lunes 21 de diciembre')
    expect(leyendaResumen(r)).toBe('📊 *Tu semana, del 7 al 13 de diciembre*\n\n🐄 Tenías 219 animales: 207 vacunos y 12 ovinos\n💵 Cobraste $9,8 M y pagaste $440 mil\n\nAdentro del PDF está el detalle.')
  })
  it('sin nada pendiente lo dice; sin lluvia ni plata no inventa renglones', () => {
    const s = con('resumen semanal', SAB); s.pendientes = []; s.tareas = []; s.eventos = []; s.plata = []; s.clima = { semana: [0, 0, 0, 0, 0, 0], antes: 0, pronostico: [0, 0, 0, 0, 0, 0, 0] }
    expect(leyendaResumen(armarResumen(s))).toBe('📊 *Tu semana, del lunes a hoy*\n\n🐄 219 animales: 207 vacunos y 12 ovinos\n\n✅ No quedó nada para revisar\n\nAdentro del PDF está el detalle.')
  })
  it('miles con punto', () => {
    const s = semanaOrkaPruebas(); s.hacienda = s.hacienda.map((h) => ({ ...h, cabezas: h.cabezas * 10 }))
    expect(leyendaResumen(armarResumen(s))).toContain('🐄 2.190 animales: 2.070 vacunos y 120 ovinos')
  })
  it('una semana sin nada cargado se reconoce', () => {
    const s = semanaOrkaPruebas(); expect(semanaVacia(s)).toBe(false)
    expect(semanaVacia({ ...s, hacienda: [], eventos: [], plata: [], cargas: [], lluviaManual: [] })).toBe(true)
  })
})

describe('la lluvia de la semana pedida', () => {
  const time = Array.from({ length: 30 }, (_, i) => sumarDias('2026-11-30', i)), mm = time.map((_, i) => i)
  const t = { desde: '2026-12-14', hasta: SAB, hoy: SAB, hora: 16 }
  const horas = { time: Array.from({ length: 24 }, (_, h) => `${SAB}T${String(h).padStart(2, '0')}:00`), mm: Array.from({ length: 24 }, (_, h) => (h === 0 ? 99 : h <= 4 ? 2 : 0)) }
  it('hoy cuenta lo caído hasta la hora del pedido; el resto es pronóstico', () => {
    const c = leerClima({ time, mm }, SAB, t, horas)!
    expect(c.semana).toEqual([14, 15, 16, 17, 18, 8]); expect(c.antes).toBe(7 + 8 + 9 + 10 + 11 + 12 + 13)
    expect(c.pronostico).toEqual([11, 20, 21, 22, 23, 24, 25])
  })
  it('sin las horas de hoy, no hay dato (no se pasa pronóstico por lluvia caída)', () => expect(leerClima({ time, mm }, SAB, t)).toBeNull())
  it('pasada: sin pronóstico', () => expect(leerClima({ time, mm }, '2026-12-14', { desde: '2026-12-07', hasta: '2026-12-13', hoy: SAB, hora: 9 })).toEqual({ semana: [7, 8, 9, 10, 11, 12, 13], antes: 21, pronostico: [] }))
  it('más de 92 días atrás no consulta', async () => {
    let n = 0
    expect(await climaSemana({ lat: -35, lon: -58 }, '2026-03-09', (async () => { n++; return new Response('{}') }) as typeof fetch, { desde: '2026-03-02', hasta: '2026-03-08', hoy: SAB, hora: 9 })).toBeNull()
    expect(n).toBe(0)
  })
})
