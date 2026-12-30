// Utilidades de texto y fechas del bot de WhatsApp.
//
// Módulo puro (sin APIs de Deno): lo importan la Edge Function y los tests de
// vitest. Las fechas son strings 'YYYY-MM-DD' con aritmética en UTC: "hoy" se
// calcula en hora de Argentina y nunca con toISOString() sobre la hora local
// (lecciones/2026-09-risso-agro-toisostring-fechas-de-calendario).

const TZ = 'America/Argentina/Buenos_Aires'

const DIAS = ['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado']
const MESES = [
  'enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio',
  'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre',
]

/** Minúsculas, sin tildes ni espacios de más: para comparar lo que escribe el productor. */
export function norm(s: string | null | undefined): string {
  return String(s ?? '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
}

/** La fecha de hoy en Argentina, como 'YYYY-MM-DD'. */
export function hoyAR(ahora: Date = new Date()): string {
  // en-CA formatea como YYYY-MM-DD.
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: TZ,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(ahora)
}

function aUTC(s: string): Date {
  const [y, m, d] = s.split('-').map(Number)
  return new Date(Date.UTC(y, m - 1, d))
}

export function sumarDias(s: string, n: number): string {
  const d = aUTC(s)
  d.setUTCDate(d.getUTCDate() + n)
  return d.toISOString().slice(0, 10)
}

/** '2026-09-05' → '2026-09-30' */
export function finDeMes(s: string): string {
  const [y, m] = s.split('-').map(Number)
  return new Date(Date.UTC(y, m, 0)).toISOString().slice(0, 10)
}

/** Semana de calendario argentina: del lunes al día consultado. */
export function inicioSemana(s: string): string {
  const dia = new Date(`${s}T12:00:00Z`).getUTCDay()
  return sumarDias(s, -((dia + 6) % 7))
}

export function diasEntre(desde: string, hasta: string): number {
  return Math.round((aUTC(hasta).getTime() - aUTC(desde).getTime()) / 86_400_000)
}

export function esFecha(s: unknown): s is string {
  if (typeof s !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(s)) return false
  const d = aUTC(s)
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === s
}

/** '2026-09-05' → '05/09' */
export const ddmm = (s: string) => `${s.slice(8, 10)}/${s.slice(5, 7)}`
export const diaSemana = (s: string) => DIAS[aUTC(s).getUTCDay()]
export const nombreMes = (s: string) => MESES[Number(s.slice(5, 7)) - 1]

/** "hoy", "ayer", "mañana" o "el vie 26/09". */
export function cuandoTexto(fecha: string, hoy: string): string {
  const n = diasEntre(hoy, fecha)
  if (n === 0) return 'hoy'
  if (n === -1) return 'ayer'
  if (n === 1) return 'mañana'
  return `el ${diaSemana(fecha).slice(0, 3)} ${ddmm(fecha)}`
}

/** $450.000 */
export function pesos(n: number): string {
  const [entero, centavos] = Math.abs(n).toFixed(2).split('.')
  const signo = n < 0 ? '-' : ''
  return `${signo}$${entero.replace(/\B(?=(\d{3})+(?!\d))/g, '.')}${centavos === '00' ? '' : `,${centavos}`}`
}

const PACTADO = /^(?:US\$ [\d.,]+|[\d.,]+ (?:kg|qq)(?: de [a-záéíóú]+)?)(?= \(|$)/i
/** Lo que toca en un pago pactado en kilos, quintales o dólares: «70 kg de novillo», «US$ 5.000». */
const pactadoEntero = (d?: string | null) => PACTADO.exec((d ?? '').split(' · ')[1] ?? '')?.[0] ?? null
/**
 * El monto de un pago o cobro; si se guardó sin monto (el alquiler en kilos, quintales o dólares), lo pactado
 * («70 kg de novillo»). Nunca un monto calculado por nosotros (Lau, 21/12).
 */
export function montoTexto(m: { monto: number; descripcion?: string | null }, formato: (n: number) => string = pesos): string {
  return Number(m.monto) > 0 ? formato(Number(m.monto)) : pactadoEntero(m.descripcion) ?? 'sin precio'
}
/** Un total con lo que no está en pesos al lado: «$120.000 y 140 kg de novillo». */
export function totalTexto(ms: { monto: number; descripcion?: string | null }[], formato: (n: number) => string = pesos): string {
  const total = ms.reduce((a, m) => a + Number(m.monto), 0), suma = new Map<string, number>()
  for (const m of ms) {
    const x = Number(m.monto) > 0 ? null : /^(US\$ )?([\d.,]+)(.*)$/.exec(pactadoEntero(m.descripcion) ?? '')
    if (x) suma.set(x[1] ?? x[3], (suma.get(x[1] ?? x[3]) ?? 0) + Number(x[2].replace(/\./g, '').replace(',', '.')))
  }
  const partes = [...suma].map(([u, n]) => { const t = n.toLocaleString('es-AR', { maximumFractionDigits: 2 }); return u.startsWith('US$') ? u + t : t + u })
  const todo = [...(total > 0 || !partes.length ? [formato(total)] : []), ...partes]
  return todo.length > 1 ? `${todo.slice(0, -1).join(', ')} y ${todo.at(-1)}` : todo[0]
}

/** mm con un decimal si hace falta: 22 → "22", 12.5 → "12,5" */
export function mmTexto(n: number): string {
  return Number.isInteger(n) ? String(n) : n.toFixed(1).replace('.', ',')
}

/**
 * El primer número de un texto, entendiendo cómo se escribe en Argentina:
 * "80 mil" → 80000, "80k" → 80000, "$184.500" → 184500, "12,5" → 12.5.
 */
export function numeroEn(t: string): number | null {
  const m = norm(t).match(/(-?\d+(?:[.,]\d+)*)\s*(mil\b|k\b|lucas\b)?/)
  if (!m) return null
  let s = m[1]
  if (/^-?\d{1,3}(\.\d{3})+$/.test(s)) s = s.replace(/\./g, '')
  else if (/^-?\d{1,3}(,\d{3})+$/.test(s)) s = s.replace(/,/g, '')
  s = s.replace(',', '.')
  let v = Number(s)
  if (!Number.isFinite(v)) return null
  if (m[2]) v *= 1000
  return v
}

/** vaca → vacas, capon → capones, con n = 1 queda en singular. */
export function plural(palabra: string, n: number): string {
  if (n === 1) return palabra
  return /[aeiou]$/.test(palabra) ? `${palabra}s` : `${palabra}es`
}

/**
 * Un renglón de «cargas sin terminar» a partir del resumen guardado («qué · dónde · dd/mm»). Lau, 17/12: «$ ? a cobrar,
 * Venta de hacienda · La Porteña · 09/12» se leía roto. Queda «Venta de hacienda en La Porteña, 09/12: $20.000.000 a
 * cobrar» y, sin monto, «…: a cobrar, falta el monto». Sirve también para los resúmenes ya guardados.
 */
export function lineaPendiente(resumen: string): string {
  const partes = resumen.replace(/\s+/g, ' ').trim().split(' · ')
  const fecha = /^\d{2}\/\d{2}$/.test(partes.at(-1) ?? '') ? partes.pop()! : null
  let que = partes.shift() ?? ''
  const lugar = partes.join(', ')
  let plata: string | null = null
  const m = /^(?:\$ ?(\?|[\d.,]+)|monto por indicar,) ((?:a cobrar|a pagar|cobrado|pagado|sin decir)[^,]*), (.+)$/.exec(que)
  if (m) { que = m[3]; plata = !m[1] || m[1] === '?' ? `${m[2]}, falta el monto` : `$${m[1]} ${m[2]}` }
  const donde = [lugar && `en ${lugar}`, fecha].filter(Boolean).join(', ')
  return `• ${que}${donde ? (lugar ? ` ${donde}` : ` del ${donde}`) : ''}${plata ? `: ${plata}` : ''}`
}
