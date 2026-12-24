// Qué semana pide el productor cuando escribe (o dice) «resumen…». Lau, 19/12: «debería tomar del lunes hasta el día que
// se lo pide, y debemos darle flexibilidad por si le piden un resumen de semanas pasadas». Módulo puro: sin el modelo.
//
// - «resumen semanal», «de esta semana»: del lunes a hoy. Un lunes, la que cerró ayer (la nueva recién empieza).
// - «de la semana pasada», «de hace 3 semanas», «de la semana del 23 de noviembre»: de lunes a domingo.
// - «del 5 al 10 de diciembre»: esos días, hasta 7.
import type { PeriodoSemana } from './semanal.ts'
import { enderezar } from './consulta-pedida.ts'
import { diasEntre, esFecha, inicioSemana, norm, sumarDias } from './texto.ts'

/** `elegir`: no se puede armar una sola semana con lo que dijo; se le muestran para tocar. */
export type PedidoSemana = { periodo: PeriodoSemana } | { elegir: 'lista' | 'futura' | 'larga' }

/** El período entre dos días, según dónde está hoy. null si todavía no empezó. */
export function periodoEntre(desde: string, hasta: string, hoy: string): PeriodoSemana | null {
  if (desde > hoy) return null
  if (hasta >= hoy) return { desde, hasta: hoy, corte: hoy, vencimientosHasta: sumarDias(hoy, 6), modo: 'en_curso', hoy }
  const corte = sumarDias(hasta, 1)
  // Terminó ayer: lo pendiente y lo que viene son los de hoy, como en el envío del lunes.
  return { desde, hasta, corte, vencimientosHasta: sumarDias(corte, 6), modo: corte === hoy ? 'cerrada' : 'pasada', hoy }
}

/** La semana de lunes a domingo que empieza `atras` semanas antes que la de hoy. */
export function semanaDe(lunes: string, hoy: string): PeriodoSemana | null {
  return periodoEntre(lunes, sumarDias(lunes, 6), hoy)
}
/** Del lunes a hoy; un lunes, la semana que cerró ayer. */
export function semanaActual(hoy: string): PeriodoSemana {
  const lunes = inicioSemana(hoy)
  return semanaDe(lunes === hoy ? sumarDias(hoy, -7) : lunes, hoy)!
}

const MESES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre']
const NUMEROS = ['cero', 'una', 'dos', 'tres', 'cuatro', 'cinco', 'seis', 'siete', 'ocho', 'nueve', 'diez', 'once', 'doce']
const MES = `(?:${MESES.join('|')}|setiembre)`
const FECHA = `(?:\\d{4}-\\d{2}-\\d{2}|\\d{1,2}[/-]\\d{1,2}(?:[/-]\\d{2,4})?|\\d{1,2}(?: de ${MES}(?: (?:de|del) \\d{4})?)?)`

type Partes = { d: number; m: number | null; a: number | null }
function partes(t: string): Partes {
  let x = /^(\d{4})-(\d{2})-(\d{2})$/.exec(t)
  if (x) return { d: +x[3], m: +x[2], a: +x[1] }
  x = /^(\d{1,2})[/-](\d{1,2})(?:[/-](\d{2,4}))?$/.exec(t)
  if (x) return { d: +x[1], m: +x[2], a: x[3] ? (x[3].length === 2 ? 2000 + +x[3] : +x[3]) : null }
  x = /^(\d{1,2})(?: de ([a-z]+)(?: (?:de|del) (\d{4}))?)?$/.exec(t)!
  return { d: +x[1], m: x[2] ? (x[2] === 'setiembre' ? 9 : MESES.indexOf(x[2]) + 1) : null, a: x[3] ? +x[3] : null }
}
const iso = (a: number, m: number, d: number) => `${a}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`

/** La fecha más reciente que coincide con lo dicho: sin año, la última que ya pasó (o la de esta semana). */
function resolver(p: Partes, hoy: string): string | null {
  const tope = sumarDias(inicioSemana(hoy), 6), anio = +hoy.slice(0, 4), mes = +hoy.slice(5, 7)
  if (p.m && p.a) { const f = iso(p.a, p.m, p.d); return esFecha(f) ? f : null }
  if (p.m) return [iso(anio, p.m, p.d), iso(anio - 1, p.m, p.d)].find((f) => esFecha(f) && f <= tope) ?? null
  for (let i = -1; i < 12; i++) {
    const x = new Date(Date.UTC(anio, mes - 1 - i, 1)), f = iso(x.getUTCFullYear(), x.getUTCMonth() + 1, p.d)
    if (esFecha(f) && f <= tope) return f
  }
  return null
}

const CORTESIA = /^(?:(?:hola+|buenas|buen dia|buenos dias|buenas tardes|buenas noches|che|troppero)[ ,]*)+/
const PEDIR = '(?:(?:me |nos )?(?:podes |podrias |puedes )?(?:ver|mostra(?:r|me|rme)?|envia(?:r|me|rme)?|manda(?:r|me|rme)?|pasa(?:r|me|rme|s)?|arma(?:r|me|rme)?|hace(?:r|me|rme)?|dame|quiero(?: ver)?|quisiera(?: ver)?|necesito) )?'
const BASE = new RegExp(`^${PEDIR}(?:el |mi |un |tu |los )?(?:pdf (?:del |con el )?)?(resumen|resumenes)(?: del campo)?(?: (.+))?$`)

/** null si no está pidiendo el resumen de una semana. */
export function pedidoSemana(texto: string, hoy: string): PedidoSemana | null {
  const t = norm(texto).replace(/[¿?¡!«»"'“”‘’]/g, '').replace(/[.,;:]+(?=\s|$)/g, '').replace(/\s+/g, ' ').trim()
    .replace(CORTESIA, '').replace(/ ?\b(?:por favor|porfa|porfavor|gracias)\b/g, '').trim()
  // «resumen semanalllll», «resumne semanal»: con las letras repetidas y los errores corregidos (ronda 9, E4).
  const b = BASE.exec(t) ?? BASE.exec(enderezar(t))
  if (!b) return null
  const cola = enderezar((b[2] ?? '').replace(/ del campo$/, ''))
  const armar = (p: PeriodoSemana | null): PedidoSemana => (p ? { periodo: p } : { elegir: 'futura' })
  const lunes = inicioSemana(hoy)

  if (b[1] === 'resumenes') return /^(?:semanales|anteriores|pasados|viejos|semanales anteriores|de (?:las )?(?:otras )?semanas(?: (?:pasadas|anteriores))?|de las ultimas semanas)$/.test(cola) ? { elegir: 'lista' } : null
  if (/^(?:semanal|(?:semanal )?de (?:la |esta |la ultima )?semana(?: actual)?)$/.test(cola)) return { periodo: semanaActual(hoy) }
  if (/^(?:semanal )?(?:de )?otra semana$/.test(cola)) return { elegir: 'lista' }
  if (/^(?:semanal )?(?:(?:de )?(?:la )?(?:semana )?(?:pasada|anterior|previa)|de la semana que paso)$/.test(cola)) return armar(semanaDe(sumarDias(lunes, -7), hoy))
  if (/^(?:semanal )?de (?:la )?semana antepasada$/.test(cola)) return armar(semanaDe(sumarDias(lunes, -14), hoy))
  if (/^(?:semanal )?de (?:la )?(?:proxima semana|semana (?:que viene|proxima))$/.test(cola)) return { elegir: 'futura' }
  let x = new RegExp(`^(?:semanal )?(?:de )?(?:la semana de )?hace (\\d{1,2}|un|${NUMEROS.join('|')}) semanas?(?: atras)?$`).exec(cola)
  if (x) {
    const n = /^\d/.test(x[1]) ? +x[1] : x[1] === 'un' ? 1 : NUMEROS.indexOf(x[1])
    return n ? armar(semanaDe(sumarDias(lunes, -7 * n), hoy)) : { periodo: semanaActual(hoy) }
  }
  const conSemana = /\bseman/.test(cola)
  x = new RegExp(`^(?:semanal )?(?:de (?:la )?semana )?(?:del|desde el|de el) (?:lunes )?(${FECHA})(?: (?:al|hasta el|a el) (?:domingo )?(${FECHA}))?$`).exec(cola)
  if (!x) return null
  const a = partes(x[1])
  if (!x[2]) {
    // «resumen del 7» sin mes ni «semana» puede ser un potrero: no se adivina.
    if (!a.m && !conSemana) return null
    const f = resolver(a, hoy)
    return f ? armar(semanaDe(inicioSemana(f), hoy)) : { elegir: 'futura' }
  }
  const z = partes(x[2]), hasta = resolver(z, hoy)
  if (!hasta) return { elegir: 'futura' }
  // El primer día va con el mes del segundo, salvo que quede después: «del 30 al 6 de diciembre» empieza en noviembre.
  const [ah, mh] = [+hasta.slice(0, 4), +hasta.slice(5, 7)]
  const am = a.m ?? (a.d <= z.d ? mh : mh === 1 ? 12 : mh - 1)
  const desde = iso(a.a ?? (am > mh ? ah - 1 : ah), am, a.d)
  if (!esFecha(desde) || desde > hasta) return { elegir: 'lista' }
  if (diasEntre(desde, hasta) > 6) return { elegir: 'larga' }
  return armar(periodoEntre(desde, hasta, hoy))
}

// ── Botones ─────────────────────────────────────────────────────────────────────────────────────────────────────
// `wasem|<lunes o «actual» o «elegir»>|<cuenta>`: la cuenta va en el botón, así el de una cuenta no responde por otra.
export const botonSemana = (id: string | undefined | null): { que: string; cuenta: string } | null => {
  const x = /^wasem\|(actual|elegir|\d{4}-\d{2}-\d{2})\|([0-9a-f-]{36})$/i.exec(id ?? '')
  return x ? { que: x[1], cuenta: x[2] } : null
}
export function pedidoDeBoton(que: string, hoy: string): PedidoSemana {
  if (que === 'elegir') return { elegir: 'lista' }
  if (que === 'actual') return { periodo: semanaActual(hoy) }
  const p = esFecha(que) ? semanaDe(inicioSemana(que), hoy) : null
  return p ? { periodo: p } : { elegir: 'lista' }
}

/** Debajo del resumen: la semana anterior a la que está viendo, volver a esta, o elegir otra. */
export function botonesSemana(p: PeriodoSemana, cuenta: string): { id: string; titulo: string }[] {
  const previa = sumarDias(inicioSemana(p.desde), -7)
  return [
    { id: `wasem|${previa}|${cuenta}`, titulo: p.modo === 'pasada' ? 'Semana anterior' : 'Semana pasada' },
    ...(p.modo === 'pasada' ? [{ id: `wasem|actual|${cuenta}`, titulo: 'Esta semana' }] : []),
    { id: `wasem|elegir|${cuenta}`, titulo: 'Elegir semana' },
  ]
}

const M3 = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic']
/** «30 nov al 6 dic», «7 al 13 dic» */
export function tramo(desde: string, hasta: string): string {
  const d = (f: string) => String(+f.slice(8, 10)), m = (f: string) => M3[+f.slice(5, 7) - 1]
  return m(desde) === m(hasta) ? `${d(desde)} al ${d(hasta)} ${m(hasta)}` : `${d(desde)} ${m(desde)} al ${d(hasta)} ${m(hasta)}`
}

/** La lista para tocar: esta semana y las 8 anteriores. Para más atrás, se escribe la fecha. */
export function elegirSemana(motivo: 'lista' | 'futura' | 'larga', cuenta: string, hoy: string) {
  const lunes = inicioSemana(hoy), filas: { id: string; titulo: string; detalle?: string }[] = []
  if (lunes !== hoy) filas.push({ id: `wasem|actual|${cuenta}`, titulo: 'Esta semana', detalle: 'Del lunes a hoy' })
  for (let i = 1; i <= 8; i++) {
    const l = sumarDias(lunes, -7 * i)
    filas.push({ id: `wasem|${l}|${cuenta}`, titulo: tramo(l, sumarDias(l, 6)), ...(i === 1 ? { detalle: 'La semana pasada' } : {}) })
  }
  const arriba = motivo === 'futura' ? 'Esa semana todavía no empezó.' : motivo === 'larga' ? 'El resumen es de hasta 7 días.' : null
  const ej = sumarDias(lunes, -70)
  return {
    texto: `${arriba ? `${arriba}\n\n` : ''}📅 *¿Qué semana querés ver?*\nSi es de más atrás, escribime la fecha: «resumen de la semana del ${+ej.slice(8, 10)} de ${MESES[+ej.slice(5, 7) - 1]}».`,
    lista: { boton: 'Elegir semana', filas },
  }
}
