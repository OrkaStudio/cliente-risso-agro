// El resumen semanal armado para leer en el celular (Lau, 17/12; muestra aprobada en el artefacto «Resumen semanal: vista
// rápida»). Puro: recibe lo que la base sabe de la semana y devuelve el contenido ya decidido, con sus textos. El PDF sólo
// lo dibuja.
//
// Reglas que vienen de las rondas con Lau:
// - Va siempre lo mismo (tapa, lluvia, hacienda, plata, lo que viene, atrasado, quién anotó); lo demás sólo si pasa.
// - Ningún título ocupa dos renglones: son cortos y el detalle va abajo (`LARGO_TITULO`).
// - Sólo datos de la cuenta y la lluvia de la zona. Nada inventado, ni precios de afuera, ni calificativos («semana tranquila»).
// - Nada depende del tamaño del campo: con 20 o con 1.000 animales se lee igual.
import type { PendientePlata, RepetidoSemana, SemanaCampo } from './semanal.ts'
import { diasEntre, montoTexto, sumarDias, totalTexto } from './texto.ts'

/** Los caracteres que entran en un renglón de título a 25 pt en el ancho del celular. */
export const LARGO_TITULO = 22

const MESES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre']
const DIAS = ['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado']
const aUTC = (f: string) => new Date(`${f}T12:00:00Z`)
const dia = (f: string) => Number(f.slice(8, 10))
const mes = (f: string) => MESES[Number(f.slice(5, 7)) - 1]
const diaSem = (f: string) => DIAS[aUTC(f).getUTCDay()]
const ddmm = (f: string) => `${dia(f)}/${Number(f.slice(5, 7))}`
const fechaLarga = (f: string) => `${dia(f)} de ${mes(f)}`
const mil = (n: number) => Math.round(n).toLocaleString('es-AR')
const mayus = (t: string) => t.charAt(0).toUpperCase() + t.slice(1)

/** $9,8 M · $3,25 M · $71 M · $440 mil · $900 */
export function plata(n: number): string {
  const a = Math.abs(n)
  if (a >= 1e6) {
    const m = a / 1e6
    const t = m >= 10 ? String(Math.round(m)) : m.toFixed(2).replace(/\.?0+$/, '').replace('.', ',')
    return `$${t} M`
  }
  if (a >= 1e3) return `$${mil(a / 1e3)} mil`
  return `$${mil(a)}`
}

const BOVINOS = ['vaca', 'vaquillona', 'ternera', 'toro', 'novillo', 'ternero'] as const
const PLURAL: Record<string, [string, string]> = {
  vaca: ['vaca', 'vacas'], vaquillona: ['vaquillona', 'vaquillonas'], ternera: ['ternera', 'terneras'], toro: ['toro', 'toros'],
  novillo: ['novillo', 'novillos'], ternero: ['ternero', 'terneros'], capon: ['capón', 'capones'], oveja: ['oveja', 'ovejas'],
  carnero: ['carnero', 'carneros'], cordero: ['cordero', 'corderos'], cordera: ['cordera', 'corderas'], yegua: ['yegua', 'yeguas'],
  padrillo: ['padrillo', 'padrillos'], potrillo: ['potrillo', 'potrillos'], potranca: ['potranca', 'potrancas'],
}
const ESPECIE: Record<string, 'ovino' | 'equino'> = {
  capon: 'ovino', oveja: 'ovino', carnero: 'ovino', cordero: 'ovino', cordera: 'ovino',
  yegua: 'equino', padrillo: 'equino', potrillo: 'equino', potranca: 'equino',
}
const MASC = new Set(['toro', 'novillo', 'ternero', 'capon', 'carnero', 'cordero', 'padrillo', 'potrillo'])
const nombre = (cat: string, n: number) => (PLURAL[cat] ?? [cat, cat])[n === 1 ? 0 : 1]
const cuenta = (n: number, cat: string) => `${mil(n)} ${nombre(cat, n)}`
const lista = (xs: string[]) => (xs.length < 2 ? xs.join('') : `${xs.slice(0, -1).join(', ')} y ${xs[xs.length - 1]}`)

/** `titulo` y `detalle` van en el PDF; `corto` y `boton`, en el mensaje que lo acompaña. */
export type ItemPendiente = { titulo: string; detalle: string; corto: string; boton?: { id: string; titulo: string } }

/** Los textos pueden traer un tramo entre `**` que el PDF pone en negrita. */
export type Fila = { nombre: string; n: number }
export type Resumen = {
  cuenta: string
  /** «Del 7 al 13 de diciembre» */
  rango: string
  /** «Del lunes 14 a hoy, sábado 19 de diciembre»: para el mensaje que acompaña al PDF. */
  rangoDias: string
  /** «lunes 21 de diciembre» */
  proximo: string
  panel: { lluvia: number | null; /** Con varios campos, de cuál es. */ lluviaDonde: string | null; vacunos: number | null; pendientes: number | null; anotadas: number }
  lluvia: { titulo: string; bajada: string; dias: { letra: string; mm: number }[] | null; nota: string | null } | null
  hacienda: {
    titulo: string
    lineas: string[]
    mal: string | null
    hembras: number
    machos: number
    /** Tres filas por edad: [hembras, machos]. */
    filas: [Fila, Fila][]
    otras: string | null
    campos: { titulo: string; filas: { nombre: string; n: number; cambio: number }[]; cambios: boolean; contra: string; resto: string | null; sin: string | null } | null
  } | null
  plata: { titulo: string; bajada: string | null; entro: number; entroAntes: number; gasto: number; gastoAntes: number; grandes: string | null } | null
  pendientes: { titulo: string; total: number; items: ItemPendiente[]; mas: string | null } | null
  /** `alDia`: nada vence esta semana ni hay atrasos; va un solo bloque en verde. */
  viene: { titulo: string; alDia?: boolean; hito: { dia: string; num: number; que: string; detalle: string } | null; resto: string | null } | null
  atrasado: { titulo: string; bajada: string; debes: number; teDeben: number } | null
  gente: { titulo: string; bajada: string; personas: { nombre: string; puesto: string | null; detalle: string; n: number }[]; mas: string | null }
  /** Los renglones del mensaje que acompaña al PDF. */
  leyenda: { titulo: string; animales: string | null; vencidos: string | null; plata: string | null; lluvia: string | null }
}

function rango(desde: string, hasta: string): string {
  return mes(desde) === mes(hasta) ? `Del ${dia(desde)} al ${fechaLarga(hasta)}` : `Del ${fechaLarga(desde)} al ${fechaLarga(hasta)}`
}

function rangoDias({ desde, hasta, modo }: SemanaCampo['periodo']): string {
  const a = `${diaSem(desde)} ${mes(desde) === mes(hasta) ? dia(desde) : fechaLarga(desde)}`
  return modo === 'en_curso' ? `Del ${a} a hoy, ${diaSem(hasta)} ${fechaLarga(hasta)}` : `Del ${a} al ${diaSem(hasta)} ${fechaLarga(hasta)}`
}
/** Con qué día se compara la hacienda: «el lunes pasado» (envío del lunes), «el lunes» (en curso) o «el lunes 30/11». */
function inicio(p: SemanaCampo['periodo']): string {
  if (aUTC(p.desde).getUTCDay() !== 1 || p.modo === 'pasada') return `el ${diaSem(p.desde)} ${ddmm(p.desde)}`
  return p.modo === 'en_curso' ? 'el lunes' : 'el lunes pasado'
}
/** Lo que viene se cuenta desde `corte`: es «esta semana» sólo si arranca un lunes. */
const arrancaLunes = (s: SemanaCampo) => aUTC(s.periodo.corte).getUTCDay() === 1

function lluvia(s: SemanaCampo): Resumen['lluvia'] {
  const c = s.clima
  const manual = s.lluviaManual.filter((l) => l.mediciones > 0)
  const pluvio = manual.length ? `En tu pluviómetro: ${lista(manual.map((l) => `${l.campo}, ${mil(l.mm)} mm`))}.` : null
  if (!c) {
    if (!pluvio) return null
    const total = Math.round(manual.reduce((a, l) => a + l.mm, 0))
    return { titulo: `Anotaste ${total} mm.`, bajada: pluvio, dias: null, nota: null }
  }
  const mm = Math.round(c.semana.reduce((a, x) => a + x, 0))
  const antes = Math.round(c.antes)
  const pron = Math.round(c.pronostico.reduce((a, x) => a + x, 0))
  const pico = c.pronostico.indexOf(Math.max(...c.pronostico))
  const donde = s.campos.length > 1 && s.climaCampo ? s.climaCampo : null
  const para = `${arrancaLunes(s) ? 'Para esta semana' : 'Para los próximos 7 días'}${donde ? `, en ${donde},` : ''}`
  const nota = !c.pronostico.length ? null : pron < 1
    ? `${para} no se espera lluvia.`
    : `${para} se esperan **${pron} mm**, sobre todo ${pico === 0 && !arrancaLunes(s) ? 'hoy' : `el ${diaSem(sumarDias(s.periodo.corte, pico))}`}.`
  // Con varios campos: de cuál son los días dibujados y cuánto cayó en los demás.
  const otros = donde ? [...(s.lluviaCampos ?? [])].filter((x) => x.campo !== donde).sort((a, b) => b.mm - a.mm) : []
  const mojados = otros.filter((x) => Math.round(x.mm) > 0), visibles = mojados.slice(0, 4), secos = otros.length - mojados.length
  const demas = !otros.length ? null : !mojados.length ? (otros.length === 1 ? `En ${otros[0].campo} ${mm ? 'no llovió' : 'tampoco'}.` : mm ? 'En los otros campos no llovió.' : 'En los otros campos tampoco.')
    : `En ${lista(visibles.map((x) => `${x.campo}, ${Math.round(x.mm)} mm`))}.${mojados.length > visibles.length ? ` En otros ${mojados.length - visibles.length}, menos.` : ''}${secos === 1 ? ` En ${otros.find((x) => Math.round(x.mm) <= 0)!.campo} no llovió.` : secos ? ` En los otros ${secos} no llovió.` : ''}`
  const bajada = [`${donde ? `En ${donde}` : 'En la zona'}. ${aUTC(s.periodo.desde).getUTCDay() === 1 ? 'La semana anterior' : 'Los 7 días anteriores'}, ${antes ? `${antes} mm` : 'no llovió'}.`, demas, pluvio].filter(Boolean).join(' ')
  return {
    titulo: mm ? `Llovieron ${mm} mm.` : 'No llovió.',
    bajada,
    dias: mm ? c.semana.map((x, i) => ({ letra: 'DLMMJVS'[aUTC(sumarDias(s.periodo.desde, i)).getUTCDay()], mm: x })) : null,
    nota,
  }
}

function hacienda(s: SemanaCampo): Resumen['hacienda'] {
  const por = (cat: string) => s.hacienda.filter((h) => h.categoria === cat).reduce((a, h) => a + h.cabezas, 0)
  const n = Object.fromEntries(BOVINOS.map((c) => [c, por(c)])) as Record<(typeof BOVINOS)[number], number>
  const total = BOVINOS.reduce((a, c) => a + n[c], 0)
  // Lo que no es vacuno va en una línea por especie: «Además: 12 ovinos.»
  const otras = (['ovino', 'equino'] as const)
    .map((esp) => [esp, s.hacienda.filter((h) => ESPECIE[h.categoria] === esp).reduce((a, h) => a + h.cabezas, 0)] as const)
    .filter(([, k]) => k > 0)
    .map(([esp, k]) => `${mil(k)} ${k === 1 ? esp : `${esp}s`}`)
  const antes = s.hacienda.filter((h) => (BOVINOS as readonly string[]).includes(h.categoria)).reduce((a, h) => a + h.antes, 0)

  const ev = s.eventos
  const suma = (f: (e: SemanaCampo['eventos'][number]) => boolean) => ev.filter(f).reduce((a, e) => a + e.n, 0)
  const entraron = suma((e) => e.tipo === 'alta')
  const vendidos = suma((e) => e.tipo === 'baja' && e.motivo === 'venta')
  const muertes = ev.filter((e) => e.tipo === 'baja' && e.motivo === 'muerte')

  const tenes = s.periodo.modo === 'pasada' ? 'Tenías' : 'Tenés'
  const lineas: string[] = []
  if (total && total === antes && ev.length) lineas.push(`Igual que ${inicio(s.periodo)}.`)
  const conCampo = s.campos.length === 1 ? s.campos[0] : null
  if (conCampo && total) lineas.push(`Todos en ${conCampo}.`)
  const partes = [entraron && `entraron ${mil(entraron)}`, vendidos && `vendiste ${mil(vendidos)}`].filter(Boolean) as string[]
  if (partes.length) lineas.push(`${mayus(lista(partes))}.`)
  let mal: string | null = null
  if (muertes.length) {
    // «Murieron 2 toros en Toimil.» Con varias categorías o campos, se nombran juntos.
    const porCat = new Map<string, number>()
    for (const m of muertes) porCat.set(m.categoria, (porCat.get(m.categoria) ?? 0) + m.n)
    const n = [...porCat.values()].reduce((a, x) => a + x, 0)
    const campos = [...new Set(muertes.map((m) => m.campo).filter(Boolean))] as string[]
    const que = lista([...porCat].map(([c, k]) => cuenta(k, c)))
    mal = `${n === 1 ? 'Murió' : 'Murieron'} ${que}${campos.length === 1 && s.campos.length > 1 ? ` en ${campos[0]}` : ''}.`
  }
  if (!lineas.length && !mal && !ev.some((e) => e.tipo === 'baja')) lineas.push('No entró ni salió ningún animal.')

  // Por campo: el total al cierre y cuánto cambió contra el lunes (la base cuenta dónde estaba cada animal al empezar y al terminar).
  let campos: NonNullable<Resumen['hacienda']>['campos'] = null
  if (s.campos.length > 1) {
    const hoy = new Map<string, number>(s.campos.map((c) => [c, 0]))
    const cambio = new Map<string, number>()
    for (const h of s.hacienda) {
      if (!h.campo || !(BOVINOS as readonly string[]).includes(h.categoria)) continue
      hoy.set(h.campo, (hoy.get(h.campo) ?? 0) + h.cabezas)
      cambio.set(h.campo, (cambio.get(h.campo) ?? 0) + h.cabezas - h.antes)
    }
    const con = [...hoy].filter(([, k]) => k > 0).sort((a, b) => b[1] - a[1])
    const sin = [...hoy].filter(([, k]) => k === 0).map(([c]) => c)
    // Hasta 6 filas; si son más, las 5 con más hacienda y el resto en una línea (nunca «1 campo más»).
    const vis = con.length <= 6 ? con : con.slice(0, 5), resto = con.length <= 6 ? [] : con.slice(5)
    campos = {
      titulo: `En tus ${s.campos.length} campos`,
      filas: vis.map(([c, k]) => ({ nombre: c, n: k, cambio: cambio.get(c) ?? 0 })),
      contra: inicio(s.periodo),
      cambios: con.some(([c]) => (cambio.get(c) ?? 0) !== 0),
      resto: resto.length ? `Y ${resto.length} campos más, con ${mil(resto.reduce((a, [, k]) => a + k, 0))} vacunos entre todos.` : null,
      sin: sin.length ? `${lista(sin)}: sin hacienda.` : null,
    }
  }

  return {
    titulo: total ? `${tenes} ${mil(total)} ${total === 1 ? 'vacuno' : 'vacunos'}.` : otras.length ? `${tenes} ${otras[0]}.` : 'No hay hacienda anotada.',
    lineas,
    mal,
    hembras: n.vaca + n.vaquillona + n.ternera,
    machos: n.toro + n.novillo + n.ternero,
    filas: [
      [{ nombre: nombre('vaca', n.vaca), n: n.vaca }, { nombre: nombre('toro', n.toro), n: n.toro }],
      [{ nombre: nombre('vaquillona', n.vaquillona), n: n.vaquillona }, { nombre: nombre('novillo', n.novillo), n: n.novillo }],
      [{ nombre: nombre('ternera', n.ternera), n: n.ternera }, { nombre: nombre('ternero', n.ternero), n: n.ternero }],
    ],
    otras: total && otras.length ? `Además: ${lista(otras)}.` : !total && otras.length > 1 ? `Además: ${lista(otras.slice(1))}.` : null,
    campos,
  }
}

function plataSemana(s: SemanaCampo, conHacienda: boolean): Resumen['plata'] {
  // Lo guardado sin monto (el alquiler en kilos) no es plata hasta que se paga.
  const ing = s.plata.filter((m) => m.tipo === 'ingreso' && m.monto > 0), gas = s.plata.filter((m) => m.tipo === 'gasto' && m.monto > 0)
  const entro = ing.reduce((a, m) => a + m.monto, 0), gasto = gas.reduce((a, m) => a + m.monto, 0)
  // El título cuenta lo que entró con palabras de campo: si el cobro es de una venta anotada, «Cobraste 7 vacas.».
  const { desde, hasta } = s.periodo
  const cobradas = conHacienda ? cruzarVentas(s).cobradas.filter((c) => c.cobrado && c.cobro >= desde && c.cobro <= hasta) : []
  let titulo: string, bajada: string | null = null
  if (cobradas.length === 1) {
    const v = cobradas[0].venta
    titulo = `Cobraste ${v.n === 1 ? `${MASC.has(v.categoria) ? 'el' : 'la'} ${nombre(v.categoria, 1)}` : cuenta(v.n, v.categoria)}.`
    bajada = `Es la venta del ${ddmm(v.fecha)}.`
  } else if (cobradas.length > 1) {
    titulo = `Cobraste ${cobradas.length} ventas.`
    bajada = `${mayus(lista(cobradas.map((c) => `${cuenta(c.venta.n, c.venta.categoria)} del ${ddmm(c.venta.fecha)}`)))}.`
  } else if (entro) {
    titulo = `Entraron ${plata(entro)}.`
    const mayor = [...ing].sort((a, b) => b.monto - a.monto)[0]
    const que = (mayor.descripcion || mayor.categoria || mayor.contraparte || '').trim().replace(/\.$/, '')
    bajada = que ? `${ing.length > 1 ? 'Lo más grande: ' : ''}${mayus(que)}.` : null
  } else titulo = gasto ? 'Sólo hubo gastos.' : 'Sin pagos ni cobros.'
  if (titulo.length > LARGO_TITULO) { bajada = [titulo.replace(/\.$/, '') + '.', bajada].filter(Boolean).join(' '); titulo = entro ? `Entraron ${plata(entro)}.` : titulo }
  const que = (m: (typeof gas)[number]) => (m.descripcion || m.categoria || m.contraparte || 'un gasto').trim().replace(/\.$/, '')
  // Hasta tres, mientras entren en dos renglones: las descripciones son las que anotó cada uno y pueden ser largas.
  const top: typeof gas = []
  for (const m of [...gas].sort((a, b) => b.monto - a.monto).slice(0, 3)) {
    if (top.length && [...top, m].reduce((n, x) => n + que(x).length + 2, 0) > 52) break
    top.push(m)
  }
  const grandes = top.length
    ? `Lo más grande: **${lista(top.map((m, i) => (i === 0 ? `${que(m).toLowerCase()} (${plata(m.monto)})` : que(m).toLowerCase())))}**.`
    : null
  return { titulo, bajada, entro, entroAntes: s.plataAntes.ingresos, gasto, gastoAntes: s.plataAntes.gastos, grandes }
}

type Venta = { fecha: string; campo: string | null; categoria: string; n: number }
/**
 * Cruza las ventas de la semana con los cobros de venta de hacienda: un cobro del mismo campo, entre 3 días antes y 7
 * después, tapa una venta (la más cercana). Las que quedan sin cobro van a «pendientes»; las cobradas dan el título de la plata.
 */
export function cruzarVentas(s: SemanaCampo): { sin: Venta[]; cobradas: { venta: Venta; cobro: string; cobrado: boolean }[] } {
  const ventas = s.eventos.filter((e) => e.tipo === 'baja' && e.motivo === 'venta').sort((a, b) => a.fecha.localeCompare(b.fecha))
  const libres = [...s.cobrosVenta]
  const sin: Venta[] = [], cobradas: { venta: Venta; cobro: string; cobrado: boolean }[] = []
  for (const e of ventas) {
    const v = { fecha: e.fecha, campo: e.campo, categoria: e.categoria, n: e.n }
    const cand = libres
      .map((c, i) => ({ i, d: diasEntre(v.fecha, c.fecha) }))
      .filter(({ i, d }) => d >= -3 && d <= 7 && (libres[i].campo === v.campo || !libres[i].campo || !v.campo))
      .sort((a, b) => Math.abs(a.d) - Math.abs(b.d))[0]
    if (cand) { const [c] = libres.splice(cand.i, 1); cobradas.push({ venta: v, cobro: c.fecha, cobrado: c.cobrado !== false }) }
    else sin.push(v)
  }
  return { sin, cobradas }
}
export const ventasSinCobro = (s: SemanaCampo) => cruzarVentas(s).sin

/**
 * Pagos o cobros pendientes que parecen cargados dos veces: mismo tipo, monto, fecha y contraparte. La descripción no
 * cuenta: la misma factura se anota con palabras distintas (antiaftosa de Orka Pruebas, 27/11).
 */
export function repetidos(p: PendientePlata[]): PendientePlata[][] {
  const g = new Map<string, PendientePlata[]>()
  for (const m of p) {
    if (!(m.monto > 0) || !(m.contraparte ?? '').trim()) continue
    const clave = `${m.tipo}|${m.monto.toFixed(2)}|${m.fecha}|${(m.contraparte ?? '').trim().toLowerCase()}`
    g.set(clave, [...(g.get(clave) ?? []), m])
  }
  return [...g.values()].filter((x) => x.length > 1)
}

function pendientes(s: SemanaCampo, ve: { plata: boolean; hacienda: boolean; campos: boolean }): Resumen['pendientes'] {
  const items: ItemPendiente[] = [], varios = s.campos.length > 1
  const anotar = (que: string) => ({ id: `waop|Quiero anotar el cobro de la venta: ${que}`.slice(0, 200), titulo: 'Anotar el cobro' })
  if (ve.plata && ve.hacienda) {
    const sin = cruzarVentas(s).sin
    if (sin.length === 1) {
      const v = sin[0], masc = MASC.has(v.categoria), uno = v.n === 1
      const art = masc ? (uno ? 'el' : 'los') : uno ? 'la' : 'las'
      const pron = masc ? (uno ? 'Lo' : 'Los') : uno ? 'La' : 'Las'
      items.push({ titulo: `¿Cobraste ${art} ${uno ? nombre(v.categoria, 1) : cuenta(v.n, v.categoria)}?`, detalle: `${pron} vendiste el ${ddmm(v.fecha)} y el cobro no está anotado.`,
        corto: `La venta de ${cuenta(v.n, v.categoria)} del ${ddmm(v.fecha)}, sin el cobro anotado`, boton: anotar(`${cuenta(v.n, v.categoria)}${v.campo ? ` de ${v.campo}` : ''} del ${ddmm(v.fecha)}`) })
    } else if (sin.length > 1) {
      // Agrupadas por día y categoría: «3 vaquillonas el 7/12 y 14 vacas el 9/12».
      const g = new Map<string, Venta>()
      for (const v of sin) { const k = `${v.fecha}|${v.categoria}`; const x = g.get(k); g.set(k, x ? { ...x, n: x.n + v.n } : { ...v }) }
      const xs = [...g.values()]
      items.push({ titulo: xs.length === 1 ? `¿Cobraste ${MASC.has(xs[0].categoria) ? 'los' : 'las'} ${cuenta(xs[0].n, xs[0].categoria)}?` : `¿Cobraste estas ${xs.length} ventas?`, detalle: `${mayus(lista(xs.map((v) => `${cuenta(v.n, v.categoria)} el ${ddmm(v.fecha)}`)))}. No tienen cobro anotado.`,
        corto: xs.length === 1 ? `La venta de ${cuenta(xs[0].n, xs[0].categoria)} del ${ddmm(xs[0].fecha)}, sin el cobro anotado` : `${xs.length} ventas sin el cobro anotado`,
        boton: anotar(lista(xs.map((v) => `${cuenta(v.n, v.categoria)} del ${ddmm(v.fecha)}`))) })
    }
  }
  if (ve.plata) {
    const rs: RepetidoSemana[] = s.repetidos ?? repetidos(s.pendientes).map((r) => ({ id: r[0].id, misma: true, veces: r.length, gasto: r[0].tipo === 'gasto', quien: r[0].contraparte, monto: r[0].monto, fecha: r[0].fecha, pagada: false }))
    for (const r of rs.slice(0, 2)) {
      const veces = r.veces === 2 ? 'dos' : String(r.veces), quien = (r.quien ?? '').trim(), que = r.gasto ? 'Pago' : 'Cobro'
      const cual = `${quien ? `${quien}, ` : ''}${plata(r.monto)} del ${ddmm(r.fecha)}.`
      items.push({
        titulo: r.pagada ? `${que} ya hecho, y pendiente` : r.misma ? `${que} cargado ${veces} veces` : `¿${que} cargado ${veces} veces?`,
        detalle: r.pagada ? `${cual} Ya figura ${r.gasto ? 'pagado' : 'cobrado'}, y quedó otro igual pendiente.` : `${cual} Si es un error, ${r.gasto ? 'pagás' : 'cobrás'} ${plata(r.monto * (r.veces - 1))} menos.`,
        corto: `${r.pagada ? `Un ${que.toLowerCase()} ya hecho que también quedó pendiente` : r.misma ? `${r.gasto ? 'Una factura cargada' : 'Un cobro cargado'} ${veces} veces` : `${r.veces} ${r.gasto ? 'pagos' : 'cobros'} que parecen el mismo`}: ${quien ? `${quien}, ` : ''}${plata(r.monto)}`,
        boton: { id: `wac|dup|${r.id}`, titulo: r.misma && r.gasto ? 'Ver la factura' : 'Ver si se repite' },
      })
    }
  }
  if (ve.campos && s.avisos?.length) {
    const [a] = s.avisos, mas = s.avisos.length - 1, d = varios ? `${a.potrero} de ${a.campo}` : a.potrero
    const resto = mas ? `${mas} ${mas === 1 ? 'aviso' : 'avisos'} más` : ''
    items.push({
      titulo: mas ? `${s.avisos.length} avisos sin cerrar.` : 'Un aviso sin cerrar.',
      detalle: `${d}: ${a.texto}. Se anotó ${a.hace <= 0 ? 'hoy' : a.hace === 1 ? 'ayer' : `hace ${a.hace} días`}.${mas ? ` Y hay ${resto}.` : ''}`,
      corto: `${d}: ${a.texto}${mas ? `, y ${resto}` : ''}`,
      boton: { id: `wac|potrero|${a.potreroId}`, titulo: [...`Ver el ${a.potrero}`].length <= 20 ? `Ver el ${a.potrero}` : 'Ver el potrero' },
    })
  }
  if (ve.campos) {
    for (const t of s.tareas) {
      const d = t.descripcion.trim().replace(/\.$/, '')
      const corto = d.length <= 16
      items.push({
        titulo: corto ? `${mayus(d)} quedó sin hacer.` : 'Una tarea quedó sin hacer.',
        detalle: [corto ? null : (d.length > 90 ? mayus(d.slice(0, 89).trimEnd()) + '…' : mayus(d) + '.'), t.campo ? `${t.campo}.` : null, `Vencía el ${diaSem(t.vence)} ${ddmm(t.vence)}.`].filter(Boolean).join(' '),
        corto: `${d.length > 60 ? `${mayus(d.slice(0, 59).trimEnd())}…` : mayus(d)}${t.campo && varios ? ` en ${t.campo}` : ''}, vencida el ${ddmm(t.vence)}`,
        ...(t.id ? { boton: { id: `watarea|ver|${t.id}`, titulo: 'Ver la tarea' } } : {}),
      })
    }
  }
  if (!items.length) return null
  const vis = items.slice(0, 3)
  return {
    titulo: items.length === 1 ? 'Una cosa pendiente.' : `${items.length} cosas pendientes.`,
    total: items.length,
    items: vis,
    mas: items.length > 3 ? `Y ${items.length - 3} más: las ves en la app.` : null,
  }
}

function viene(s: SemanaCampo): { viene: Resumen['viene']; atrasado: Resumen['atrasado'] } {
  const corte = s.periodo.corte, fin = sumarDias(corte, 6), mes30 = sumarDias(corte, 30)
  const semana = s.pendientes.filter((p) => p.vence >= corte && p.vence <= fin)
  const despues = s.pendientes.filter((p) => p.vence > fin && p.vence <= mes30)
  const vencidos = s.pendientes.filter((p) => p.vence < corte)
  const debes = vencidos.filter((p) => p.tipo === 'gasto').reduce((a, p) => a + p.monto, 0)
  const teDeben = vencidos.filter((p) => p.tipo === 'ingreso').reduce((a, p) => a + p.monto, 0)

  const pagos = despues.filter((p) => p.tipo === 'gasto'), cobros = despues.filter((p) => p.tipo === 'ingreso')
  /** « por $120.000 y 70 kg de novillo»: lo que no está en pesos va al lado, no convertido. */
  const por = (xs: PendientePlata[]) => ` por ${totalTexto(xs, plata)}`
  const resto = pagos.length || cobros.length
    ? `Hasta el ${fechaLarga(mes30)} hay ${[
      pagos.length && `**${pagos.length} ${pagos.length === 1 ? 'pago' : 'pagos'} más${por(pagos)}**`,
      cobros.length ? `**${cobros.length} ${cobros.length === 1 ? 'cobro' : 'cobros'}${por(cobros)}**` : 'ningún cobro anotado',
    ].filter(Boolean).join(' y ')}.`
    : null

  let v: Resumen['viene'] = null
  if (semana.length) {
    // El más grande de la semana es el que se muestra con su fecha; el resto, en una línea.
    const h = [...semana].sort((a, b) => b.monto - a.monto)[0]
    const otros = semana.filter((p) => p !== h)
    const verbo = h.tipo === 'gasto' ? 'pagás' : 'cobrás'
    const cuando = diasEntre(corte, h.vence) === 0 ? 'Hoy' : `El ${diaSem(h.vence)}`
    // «Camioneta — cuota 6 de 6» → «Camioneta» y abajo «Cuota 6 de 6». Sin partes, la contraparte va abajo.
    // «Alquiler La Loma · 70 kg de novillo (…) · hasta …»: el nombre arriba y lo pactado abajo, sin el contrato.
    const contrato = (h.descripcion ?? '').includes(' · ')
    // En la tarjeta del día entra poco: «Hoy pagás el alquiler.», «La Loma» y abajo «70 kg de novillo».
    const alquiler = contrato && /^Alquiler\s+\S/.test(h.descripcion!)
    const desc = (contrato ? h.descripcion!.split(' · ')[0].replace(alquiler ? /^Alquiler\s+/ : /^$/, '') : h.descripcion || h.contraparte || h.categoria || (h.tipo === 'gasto' ? 'Un pago' : 'Un cobro')).trim().replace(/\.$/, '')
    const [cab, ...cola] = desc.split(/\s+[—–-]\s+|,\s+|:\s+/)
    const corto = (t: string, n: number) => (t.length <= n ? t : t.slice(0, t.lastIndexOf(' ', n) > 8 ? t.lastIndexOf(' ', n) : n).trimEnd() + '…')
    const debajo = contrato && !(h.monto > 0) ? montoTexto(h, plata) : cola.length ? mayus(cola.join(', ')) : h.contraparte && h.contraparte !== desc ? h.contraparte : `Vence el ${ddmm(h.vence)}`
    v = {
      titulo: alquiler && !(h.monto > 0) ? `${cuando} ${verbo} el alquiler.` : `${cuando} ${verbo} ${montoTexto(h, plata).replace(/ de .*$/, '')}.`,
      hito: { dia: mayus(diaSem(h.vence).slice(0, 3)), num: dia(h.vence), que: corto(mayus(cab), 22), detalle: corto(debajo, 34) },
      resto: [otros.length ? `${arrancaLunes(s) ? 'Esta semana' : 'En 7 días'} hay ${otros.length} ${otros.length === 1 ? 'vencimiento' : 'vencimientos'} más${por(otros)}.` : null, resto].filter(Boolean).join(' ') || null,
    }
  } else if (vencidos.length || resto) {
    v = { titulo: arrancaLunes(s) ? 'Esta semana no vence nada.' : 'No vence nada en 7 días.', hito: null, resto }
  }

  let atrasado: Resumen['atrasado'] = null
  if (vencidos.length) {
    const viejo = vencidos.filter((p) => p.monto > 0 ? p.tipo === (debes ? 'gasto' : 'ingreso') : !debes && !teDeben).map((p) => p.vence).sort()[0]
    // Lo pactado en kilos, quintales o dólares no se pasa a pesos: va en palabras, aparte de «Debés» y «Te deben».
    const sinG = vencidos.filter((p) => !(p.monto > 0) && p.tipo === 'gasto'), sinI = vencidos.filter((p) => !(p.monto > 0) && p.tipo === 'ingreso')
    const ademas = [sinG.length && `debés ${totalTexto(sinG, plata)}`, sinI.length && `te deben ${totalTexto(sinI, plata)}`].filter(Boolean).join(' y ')
    const cual = debes >= teDeben ? 'Debés más de lo que te deben.' : 'Te deben más de lo que debés.'
    if (debes || teDeben) {
      atrasado = { titulo: 'Tenés plata atrasada.', bajada: `${debes && teDeben ? cual + ' ' : ''}Lo más viejo es del ${fechaLarga(viejo)}.${ademas ? ` Además ${ademas}.` : ''}`, debes, teDeben }
    } else {
      // Sólo lo pactado sin pesos (el alquiler en kilos): ni «$0» ni barras; qué es, cuánto y desde cuándo.
      const n = vencidos.length, cobro = !sinG.length
      const nombre = n === 1 ? (vencidos[0].descripcion ?? '').split(' · ')[0].trim() : ''
      atrasado = {
        titulo: n === 1 ? (cobro ? 'Tenés un cobro atrasado.' : 'Tenés un pago atrasado.') : `Tenés ${n} ${cobro ? 'cobros' : 'pagos'} atrasados.`,
        bajada: `${nombre ? `${nombre}: ${ademas}` : mayus(ademas)} desde el ${fechaLarga(viejo)}. Cuando ${cobro ? 'lo cobres' : 'lo pagues'}, mandame cuánto fue en pesos.`,
        debes: 0, teDeben: 0,
      }
    }
  } else if (!semana.length) {
    // Nada vence esta semana y no hay atrasos: una sola línea (en lugar de dos bloques vacíos).
    v = { titulo: 'Estás al día.', alDia: true, hito: null, resto: [`${arrancaLunes(s) ? 'Esta semana no vence nada' : 'No vence nada en los próximos 7 días'} y no hay plata atrasada.`, resto].filter(Boolean).join(' ') }
  }
  return { viene: v, atrasado }
}

function gente(s: SemanaCampo): Resumen['gente'] {
  const por = new Map<string, { nombre: string; rol: string | null; wa: number; app: number }>()
  for (const c of s.cargas) {
    const p = por.get(c.nombre) ?? { nombre: c.nombre, rol: c.rol, wa: 0, app: 0 }
    if (c.canal === 'whatsapp') p.wa += c.n
    else p.app += c.n
    por.set(c.nombre, p)
  }
  const todos = [...por.values()].sort((a, b) => b.wa + b.app - (a.wa + a.app))
  const total = todos.reduce((a, p) => a + p.wa + p.app, 0)
  const varias = todos.length > 1
  const vis = todos.slice(0, 4), resto = todos.slice(4)
  return {
    titulo: total ? `${mil(total)} ${total === 1 ? 'cosa anotada' : 'cosas anotadas'}` : s.periodo.modo === 'pasada' ? 'Nada anotado esa semana' : 'Nada anotado esta semana',
    bajada: total ? `Todo esto salió de lo que cargaron${varias ? ` entre ${todos.length} personas` : ''}.` : 'Lo que anotes por WhatsApp o en la app aparece acá.',
    personas: vis.map((p) => ({
      nombre: p.nombre,
      puesto: varias ? p.rol : null,
      detalle: [p.wa && `${mil(p.wa)} por WhatsApp`, p.app && `${mil(p.app)} en la app`].filter(Boolean).join(', '),
      n: p.wa + p.app,
    })),
    mas: resto.length ? `Y ${resto.length} ${resto.length === 1 ? 'persona' : 'personas'} más con ${mil(resto.reduce((a, p) => a + p.wa + p.app, 0))}.` : null,
  }
}

export function armarResumen(s: SemanaCampo): Resumen {
  const ve = s.ve ?? { campos: true, hacienda: true, plata: true }
  const ll = ve.campos ? lluvia(s) : null
  const ha = ve.hacienda ? hacienda(s) : null
  // De una semana que ya pasó no se sabe qué estaba pendiente entonces: sólo va lo que pasó.
  const pasada = s.periodo.modo === 'pasada'
  const pe = pasada ? null : pendientes(s, ve)
  const vi = ve.plata && !pasada ? viene(s) : { viene: null, atrasado: null }
  const vacunos = ha ? ha.hembras + ha.machos : null
  return {
    cuenta: s.empresa,
    rango: rango(s.periodo.desde, s.periodo.hasta),
    rangoDias: rangoDias(s.periodo),
    // El automático sale los lunes: el próximo lunes después de hoy (pedido a mitad de semana, no «el jueves 24»).
    proximo: (() => { const hoy = s.periodo.hoy ?? s.periodo.corte, d = aUTC(hoy).getUTCDay(), f = sumarDias(hoy, ((8 - d) % 7) || 7); return `${diaSem(f)} ${fechaLarga(f)}` })(),
    panel: {
      lluvia: ve.campos && s.clima ? Math.round(s.clima.semana.reduce((a, x) => a + x, 0)) : null,
      lluviaDonde: s.campos.length > 1 ? s.climaCampo ?? null : null,
      vacunos,
      pendientes: pasada ? null : pe?.total ?? 0,
      anotadas: s.cargas.reduce((a, c) => a + c.n, 0),
    },
    lluvia: ll,
    hacienda: ha,
    plata: ve.plata ? plataSemana(s, ve.hacienda) : null,
    pendientes: pe,
    viene: vi.viene,
    atrasado: vi.atrasado,
    gente: gente(s),
    leyenda: leyenda(s, ve),
  }
}

/** Los renglones del mensaje. Primero lo de la persona (animales, lo vencido, lo que se movió); la lluvia, diciendo dónde. */
function leyenda(s: SemanaCampo, ve: { campos: boolean; hacienda: boolean; plata: boolean }): Resumen['leyenda'] {
  const { desde, hasta, corte, modo } = s.periodo, pasada = modo === 'pasada'
  const r = rango(desde, hasta), titulo = `Tu semana, ${modo === 'en_curso' ? `del ${aUTC(desde).getUTCDay() === 1 ? 'lunes' : `${diaSem(desde)} ${dia(desde)}`} a hoy` : `d${r.slice(1)}`}`

  const de = (f: (c: string) => boolean) => s.hacienda.filter((h) => f(h.categoria)).reduce((a, h) => a + h.cabezas, 0)
  const partes = ([[de((c) => (BOVINOS as readonly string[]).includes(c)), 'vacuno'], [de((c) => ESPECIE[c] === 'ovino'), 'ovino'], [de((c) => ESPECIE[c] === 'equino'), 'equino']] as const)
    .filter(([n]) => n).map(([n, x]) => `${mil(n)} ${n === 1 ? x : `${x}s`}`)
  const total = de(() => true)
  const animales = !ve.hacienda || !total ? null : `🐄 ${pasada ? 'Tenías ' : ''}${partes.length > 1 ? `${mil(total)} animales: ${lista(partes)}` : partes[0] ?? `${mil(total)} animales`}`

  const vencidos = (t: 'gasto' | 'ingreso') => s.pendientes.filter((p) => p.vence < corte && p.tipo === t)
  const debes = vencidos('gasto'), deben = vencidos('ingreso')
  const linea = [debes.length && `debés ${totalTexto(debes)}`, deben.length && `te deben ${totalTexto(deben)}`].filter(Boolean).join(' y ')
  const vencido = !ve.plata || pasada || !linea ? null : `📅 Vencido: ${linea}`

  const suma = (t: 'gasto' | 'ingreso') => s.plata.filter((m) => m.tipo === t).reduce((a, m) => a + m.monto, 0)
  const entro = suma('ingreso'), gasto = suma('gasto')
  const movida = !ve.plata || !(entro || gasto) ? null : `💵 ${mayus([entro && `cobraste ${plata(entro)}`, gasto && `pagaste ${plata(gasto)}`].filter(Boolean).join(' y '))}`

  return { titulo, animales, vencidos: vencido, plata: movida, lluvia: ve.campos ? lluviaCorta(s) : null }
}

/** «Donde más llovió: La Cubana, 12 mm»; con un solo campo, «Llovieron 12 mm». */
function lluviaCorta(s: SemanaCampo): string | null {
  if (!s.clima) return null
  const mm = Math.round(s.clima.semana.reduce((a, x) => a + x, 0))
  if (s.campos.length === 1) return mm ? `🌧️ ${mm === 1 ? 'Llovió' : 'Llovieron'} ${mm} mm` : '☀️ No llovió'
  const xs = (s.lluviaCampos ?? (s.climaCampo ? [{ campo: s.climaCampo, mm }] : [])).map((x) => ({ campo: x.campo, mm: Math.round(x.mm) }))
  if (!xs.length) return null
  const max = Math.max(...xs.map((x) => x.mm)), donde = xs.filter((x) => x.mm === max).map((x) => x.campo), todos = xs.length === s.campos.length
  if (!max) return `☀️ ${todos ? 'No llovió en ningún campo' : `No llovió en ${xs.length <= 3 ? lista(xs.map((x) => x.campo)) : `${xs.length} de tus ${s.campos.length} campos`}`}`
  if (todos && donde.length === xs.length) return `🌧️ Llovieron ${max} mm en todos tus campos`
  if (xs.length === 1) return `🌧️ En ${xs[0].campo} llovieron ${max} mm`
  return `🌧️ Donde más llovió: ${donde.length <= 3 ? lista(donde) : `${donde.slice(0, 2).join(', ')} y ${donde.length - 2} más`}, ${max} mm`
}

/**
 * El mismo resumen en texto de WhatsApp, para cuando el PDF no se puede armar o mandar (Lau, 17/12: «Probá de nuevo en un
 * rato» deja al productor sin ayuda). Mismo contenido y orden; las negritas pasan a las de WhatsApp.
 */
export function textoResumen(r: Resumen): string {
  const w = (t: string) => t.replace(/\*\*(.+?)\*\*/g, '*$1*')
  const n = (x: number) => x.toLocaleString('es-AR')
  const b: string[] = [`*Resumen semanal · ${r.cuenta}*\n${r.rango}`]
  if (r.lluvia) b.push([`*${r.lluvia.titulo}*`, r.lluvia.bajada, r.lluvia.nota && w(r.lluvia.nota)].filter(Boolean).join('\n'))
  const h = r.hacienda
  if (h) {
    const lado = (i: 0 | 1) => h.filas.map((f) => f[i]).filter((f) => f.n).map((f) => `${n(f.n)} ${f.nombre}`).join(', ')
    b.push([`*${h.titulo}*`, ...h.lineas, h.mal,
      h.hembras + h.machos ? `Hembras ${n(h.hembras)}${lado(0) ? `: ${lado(0)}` : ''}.\nMachos ${n(h.machos)}${lado(1) ? `: ${lado(1)}` : ''}.` : null,
      h.otras,
      h.campos && [h.campos.titulo + (h.campos.cambios ? `, contra ${h.campos.contra}:` : ':'),
        ...h.campos.filas.map((f) => `• ${f.nombre}: ${n(f.n)}${h.campos!.cambios && f.cambio ? ` (${f.cambio > 0 ? '+' : '−'}${n(Math.abs(f.cambio))})` : ''}`),
        h.campos.resto, h.campos.sin].filter(Boolean).join('\n'),
    ].filter(Boolean).join('\n'))
  }
  const p = r.plata
  if (p) b.push([`*${p.titulo}*`, p.bajada, `Entró ${plata(p.entro)} (antes ${plata(p.entroAntes)}). Gastaste ${plata(p.gasto)} (antes ${plata(p.gastoAntes)}).`, p.grandes && w(p.grandes)].filter(Boolean).join('\n'))
  if (r.pendientes) b.push([`*${r.pendientes.titulo}*`, ...r.pendientes.items.map((i) => `• ${i.titulo} ${i.detalle}`), r.pendientes.mas].filter(Boolean).join('\n'))
  const v = r.viene
  if (v) b.push([`*${v.titulo}*`, v.hito && `${v.hito.dia} ${v.hito.num}: ${v.hito.que}, ${v.hito.detalle}.`, v.resto && w(v.resto)].filter(Boolean).join('\n'))
  if (r.atrasado) b.push([`*${r.atrasado.titulo}*`, r.atrasado.bajada, (r.atrasado.debes || r.atrasado.teDeben) && `Debés ${plata(r.atrasado.debes)}. Te deben ${plata(r.atrasado.teDeben)}.`].filter(Boolean).join('\n'))
  b.push([`*${r.gente.titulo}*`, r.gente.bajada, ...r.gente.personas.map((x) => `• ${x.nombre}${x.puesto ? ` (${x.puesto.toLowerCase()})` : ''}: ${x.detalle}.`), r.gente.mas].filter(Boolean).join('\n'))
  b.push(`El próximo resumen te llega el ${r.proximo}.`)
  return b.join('\n\n')
}

/**
 * El mensaje que acompaña al PDF (muestra aprobada en la ronda 9, 22/12): un vistazo, y lo que hay para revisar con su
 * botón (`botonesResumen`). La lluvia entra si no hay de Hacienda o Plata para llenarlo: el detalle está en el PDF.
 */
export function leyendaResumen(r: Resumen): string {
  const l = r.leyenda, temas = [l.animales, l.vencidos, l.plata].filter(Boolean).slice(0, 2)
  if (temas.length < 2 && l.lluvia) temas.push(l.lluvia)
  const p = r.pendientes, mas = p ? p.total - p.items.length : 0
  const revisar = p ? ['*Para revisar*', ...p.items.map((i) => `• ${i.corto}`), mas > 0 && `• Y ${mas} más`].filter(Boolean).join('\n')
    : r.panel.pendientes === 0 ? '✅ No quedó nada para revisar' : null
  return [`📊 *${l.titulo}*`, temas.join('\n'), revisar, 'Adentro del PDF está el detalle.'].filter(Boolean).join('\n\n')
}

/** Hasta dos botones de lo que hay para revisar y, en el lugar que queda, los de las semanas. WhatsApp no admite dos con el mismo título. */
export function botonesResumen(r: Resumen, semanas: { id: string; titulo: string }[]): { id: string; titulo: string }[] {
  const xs: { id: string; titulo: string }[] = []
  for (const i of r.pendientes?.items ?? []) if (i.boton && xs.length < 2 && !xs.some((x) => x.titulo === i.boton!.titulo)) xs.push(i.boton)
  return [...xs, ...semanas].slice(0, 3)
}

/** Una semana pasada sin nada anotado (antes de usar Troppero, por ejemplo): no se manda un PDF vacío. */
export const semanaVacia = (s: SemanaCampo): boolean =>
  !s.eventos.length && !s.plata.length && !s.cargas.length && !s.lluviaManual.length && !s.hacienda.some((h) => h.cabezas || h.antes)

/** «Resumen semanal Orka Pruebas, 10 al 16 dic.pdf»: así lo ve en el chat y en la carpeta de descargas. */
export function archivoResumen(cuenta: string, desde: string, hasta: string): string {
  const mes = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic']
  const d = (f: string) => String(Number(f.slice(8, 10)))
  const m = (f: string) => mes[Number(f.slice(5, 7)) - 1]
  const tramo = m(desde) === m(hasta) ? `${d(desde)} al ${d(hasta)} ${m(hasta)}` : `${d(desde)} ${m(desde)} al ${d(hasta)} ${m(hasta)}`
  const limpio = cuenta.replace(/[\\/:*?"<>|]+/g, ' ').replace(/\s+/g, ' ').trim() || 'tu campo'
  return `Resumen semanal ${limpio}, ${tramo}.pdf`
}
