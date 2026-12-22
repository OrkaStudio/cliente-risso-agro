// «¿Cuánto llovió?» y «¿va a llover?», armados por el servidor. Lo principal es el clima de la zona de cada campo; lo
// cargado es «tu pluviómetro», aparte (lluvia-pronostico-primero). Ronda 9 (Lau: «en los últimos 7 días cayeron entre 4
// y 9 mm, pero ¿en dónde, si tengo varios campos?»): con varios campos nunca sale un promedio ni un rango sin nombres.
// Se contesta lo que se preguntó: lo que cayó o lo que viene. Módulo puro.
import { listaY } from './consulta-plata.ts'
import { mmTexto, sumarDias } from './texto.ts'
import type { Boton, Mensaje } from './tipos.ts'

export type LluviaCampo = {
  campo: string
  /** mm de los 7 días cerrados antes de hoy. */
  semana: number
  /** Hoy y los 6 días que siguen, pronosticados (hoy: lo que va y lo que se espera). */
  proximos: number[]
}
export type LluviaCargada = { campo: string; fecha: string; mm: number }
export type OpcionesLluvia = { hoy: string; variosCampos: boolean; puedeCargar: boolean; /** Se preguntó por este campo. */ campo?: { id: string; nombre: string } | null
  /** Campos sin ubicación: no hay de dónde sacar el clima. */ sinUbicar?: string[]; /** Ubicados, pero el clima no respondió. */ sinDatos?: string[]; cargadas?: LluviaCargada[] }

const DIA = ['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado']
const diaDe = (hoy: string, i: number) => i === 0 ? 'hoy' : i === 1 ? 'mañana' : `el ${DIA[new Date(sumarDias(hoy, i) + 'T12:00:00Z').getUTCDay()]}`
const mayus = (s: string) => s.charAt(0).toUpperCase() + s.slice(1)
const r = Math.round
const mm = (n: number) => `${mmTexto(r(n))} mm`
const N = 7

/** Los campos con el mismo número van juntos: «Los Pampas y Prueba2: 26 mm». De mayor a menor. */
function porValor(fs: LluviaCampo[], de: (f: LluviaCampo) => number, tope = N): { lineas: string[]; resto: number } {
  const g = new Map<number, string[]>()
  for (const f of fs) g.set(r(de(f)), [...(g.get(r(de(f))) ?? []), f.campo])
  const orden = [...g].sort((a, b) => b[0] - a[0]), vis: typeof orden = []
  let n = 0
  for (const x of orden) { if (n && n + x[1].length > tope) break; vis.push(x); n += x[1].length }
  return { lineas: vis.map(([v, cs]) => `• ${listaY(cs)}: ${v ? `${mmTexto(v)} mm` : 'nada'}`), resto: fs.length - n }
}
const sinUbicarTexto = (o: OpcionesLluvia) => !o.sinUbicar?.length ? ''
  : !o.variosCampos ? 'Tu campo todavía no tiene ubicación, y sin eso no puedo buscar la lluvia. Mandámela por acá o dibujalo en la app.'
  : `${o.sinUbicar.length === 1 ? `Falta ${o.sinUbicar[0]}, que no tiene` : `Faltan ${listaY(o.sinUbicar.slice(0, 6))}, que no tienen`} ubicación en la app.`
const sinDatosTexto = (o: OpcionesLluvia) => o.sinDatos?.length && o.variosCampos ? `No me llegó el dato de ${listaY(o.sinDatos.slice(0, 6))}.` : ''
const cargar: Boton = { id: 'waop|Quiero cargar la lluvia', titulo: 'Cargar lluvia' }
const ref = (o: OpcionesLluvia) => o.campo ? `|${o.campo.id}` : ''
const otros: Boton = { id: 'wac|lluvia|paso', titulo: 'Ver los otros campos' }

function pluviometro(o: OpcionesLluvia): string {
  const xs = o.cargadas ?? []
  if (!xs.length) return ''
  const m = new Map<string, number>()
  for (const x of xs) m.set(x.campo, (m.get(x.campo) ?? 0) + x.mm)
  return `Tu pluviómetro: ${listaY([...m].map(([c, n]) => `${mmTexto(n)} mm${o.variosCampos && !o.campo ? ` en ${c}` : ''}`))}.`
}
/** Sin clima: se dice, y se deja lo último que se sabe. */
function sinClima(o: OpcionesLluvia, que: 'paso' | 'viene'): Mensaje {
  const falta = sinUbicarTexto(o)
  if (o.sinUbicar?.length && !o.sinDatos?.length) return { texto: [o.variosCampos ? '📍 *Falta ubicar tus campos*\nSin la ubicación no puedo buscar la lluvia.' : `📍 *Falta ubicar tu campo*\n${falta}`, pluviometro(o)].filter(Boolean).join('\n\n'),
    ...(o.puedeCargar ? { botones: [cargar] } : {}) }
  return { texto: [`No me llegó ${que === 'viene' ? 'el pronóstico' : 'el dato de la lluvia'}. En un rato lo podés pedir de nuevo.`, pluviometro(o)].filter(Boolean).join('\n\n'),
    botones: [{ id: `wac|lluvia|${que}${ref(o)}`, titulo: 'Probar de nuevo' }] }
}

/** Lo que cayó en los últimos 7 días. */
export function textoLluviaPaso(filas: LluviaCampo[], o: OpcionesLluvia): Mensaje {
  if (!filas.length) return sinClima(o, 'paso')
  const cola = [sinUbicarTexto(o), sinDatosTexto(o), pluviometro(o)].filter(Boolean)
  const viene: Boton = { id: `wac|lluvia|viene${ref(o)}`, titulo: 'Ver qué se espera' }
  if (filas.length === 1) {
    const f = filas[0], n = r(f.semana), en = o.variosCampos ? `En ${f.campo} ` : '', hoy = r(f.proximos[0] ?? 0)
    const dato = n ? `🌧️ *${en ? `${en}llovieron` : 'Llovieron'} ${mmTexto(n)} mm*` : `☀️ *${en ? `${en}no llovió` : 'No llovió'}*`
    return { texto: [`${dato}\nEn los últimos 7 días.${hoy ? ` Para hoy se calculan ${mmTexto(hoy)} mm en total.` : ''}`, ...cola].join('\n\n'),
      botones: [...(o.puedeCargar ? [cargar] : []), viene, ...(o.campo && o.variosCampos ? [otros] : [])] }
  }
  const max = [...filas].sort((a, b) => b.semana - a.semana)[0], vals = new Set(filas.map((f) => r(f.semana)))
  const b: string[] = []
  if (r(max.semana) === 0) b.push(`☀️ *No llovió en ${filas.length === 2 ? listaY(filas.map((f) => f.campo)) : 'ninguno de tus campos'}*\nEn los últimos 7 días.`)
  else if (vals.size === 1) b.push(`🌧️ *Llovieron ${mm(max.semana)} en todos tus campos*\nEn los últimos 7 días.`)
  else {
    const tope = filas.filter((f) => r(f.semana) === r(max.semana)), resto = filas.filter((f) => !tope.includes(f)), x = porValor(resto, (f) => f.semana)
    b.push(`🌧️ *Donde más llovió fue en ${listaY(tope.map((f) => f.campo))}: ${mm(max.semana)}*\nEn los últimos 7 días.`)
    b.push([...x.lineas, ...(x.resto ? [`• En otros ${x.resto} llovió menos. Decime cuál querés ver.`] : [])].join('\n'))
  }
  return { texto: [...b, ...cola].join('\n\n'), botones: [viene, ...(o.puedeCargar ? [cargar] : [])] }
}

/** Lo que se espera: el día que más llueve y en qué campos. */
export function textoLluviaViene(filas: LluviaCampo[], o: OpcionesLluvia): Mensaje {
  if (!filas.length) return sinClima(o, 'viene')
  const cola = [sinUbicarTexto(o), sinDatosTexto(o)].filter(Boolean), total = (f: LluviaCampo) => f.proximos.reduce((a, x) => a + x, 0)
  const paso: Boton = { id: `wac|lluvia|paso${ref(o)}`, titulo: 'Ver lo que llovió' }, dias: Boton = { id: `wac|lluvia|dias${ref(o)}`, titulo: 'Ver día por día' }
  const n = Math.max(...filas.map((f) => f.proximos.length)), suma = Array.from({ length: n }, (_, i) => filas.reduce((a, f) => a + (f.proximos[i] ?? 0), 0))
  const con = filas.filter((f) => r(total(f)) > 0), secos = filas.filter((f) => r(total(f)) === 0)
  if (!con.length) return { texto: [`☀️ *No se espera lluvia${o.variosCampos ? filas.length === 1 ? ` en ${filas[0].campo}` : ' en ninguno de tus campos' : ''}*\nEn los próximos 7 días.`, ...cola].join('\n\n'), botones: [paso, ...(o.campo && o.variosCampos ? [{ ...otros, id: 'wac|lluvia|viene' }] : [])] }
  const p = suma.indexOf(Math.max(...suma)), dia = diaDe(o.hoy, p)
  if (filas.length === 1) {
    const f = filas[0], resto = total(f) - f.proximos[p]
    return { texto: [`🌧️ *${mayus(dia)} se esperan ${mm(f.proximos[p])}${o.variosCampos ? ` en ${f.campo}` : ''}*\n${r(resto) ? `En los 7 días suman ${mm(total(f))}.` : 'El resto de la semana, seco.'}`, ...cola].join('\n\n'),
      botones: [paso, ...(r(resto) ? [dias] : []), ...(o.campo && o.variosCampos ? [{ ...otros, id: 'wac|lluvia|viene' }] : [])] }
  }
  const ese = con.filter((f) => r(f.proximos[p]) > 0), max = Math.max(...ese.map((f) => r(f.proximos[p]))), min = Math.min(...ese.map((f) => r(f.proximos[p])))
  const b: string[] = []
  if (ese.length === filas.length && max - min <= 5) {
    const mas = ese.filter((f) => r(f.proximos[p]) === max)
    b.push(`🌧️ *${mayus(dia)} llueve en todos tus campos, ${max === min ? '' : 'unos '}${mm(ese.reduce((a, f) => a + f.proximos[p], 0) / ese.length)}*${max === min ? '' : `\nDonde más, en ${listaY(mas.map((f) => f.campo))}: ${mm(max)}.`}`)
    return { texto: [...b, ...cola].join('\n\n'), botones: [{ id: 'wac|lluvia|dias', titulo: 'Ver campo por campo' }, paso] }
  }
  const x = porValor(ese, (f) => f.proximos[p])
  b.push(`🌧️ *${mayus(dia)} llueve en ${ese.length === filas.length ? 'todos tus campos' : ese.length === 1 ? ese[0].campo : `${ese.length} de tus ${filas.length} campos`}*`)
  b.push([...x.lineas, ...(x.resto ? [`• En otros ${x.resto} se espera menos.`] : [])].join('\n'))
  const otrosDias = con.filter((f) => !ese.includes(f))
  if (otrosDias.length) b.push(`Otro día de la semana llueve en ${listaY(otrosDias.slice(0, 6).map((f) => `${f.campo} (${mm(total(f))})`))}.`)
  if (secos.length) b.push(`En ${secos.length > 6 ? `los otros ${secos.length}` : listaY(secos.map((f) => f.campo))} no se espera lluvia esta semana.`)
  return { texto: [...b, ...cola].join('\n\n'), botones: [dias, paso] }
}

/** «Ver día por día»: cada día con lluvia y en qué campos. */
export function textoLluviaDias(filas: LluviaCampo[], o: OpcionesLluvia): Mensaje {
  if (!filas.length) return sinClima(o, 'viene')
  const n = Math.max(...filas.map((f) => f.proximos.length)), b: string[] = [], secos: string[] = []
  for (let i = 0; i < n; i++) {
    const con = filas.filter((f) => r(f.proximos[i] ?? 0) > 0), d = diaDe(o.hoy, i)
    if (!con.length) { secos.push(d); continue }
    if (filas.length === 1) b.push(`• ${mayus(d.replace(/^el /, ''))}: ${mm(con[0].proximos[i])}`)
    else { const x = porValor(con, (f) => f.proximos[i], 6); b.push(`*${mayus(d.replace(/^el /, ''))}*\n${x.lineas.join('\n')}${x.resto ? `\n• Otros ${x.resto}, menos` : ''}`) }
  }
  if (!b.length) return textoLluviaViene(filas, o)
  const uno = filas.length === 1
  return { texto: [`🌧️ *Lluvia de los próximos 7 días${uno && o.variosCampos ? ` en ${filas[0].campo}` : ''}*`, ...(uno ? [b.join('\n')] : b), secos.length ? `Sin lluvia: ${listaY(secos)}.` : '', sinUbicarTexto(o), sinDatosTexto(o)].filter(Boolean).join('\n\n'),
    botones: [{ id: `wac|lluvia|paso${ref(o)}`, titulo: 'Ver lo que llovió' }] }
}
