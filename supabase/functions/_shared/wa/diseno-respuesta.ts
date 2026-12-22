// El diseño de las respuestas del asistente lo pone el servidor, no el modelo (Lau, 17/12: «cómo podemos cubrirnos para
// que salga un lindo diseño en la respuesta del bot para cualquier tipo de mensaje»). Lo que se veía bien (tarjetas,
// «Así vienen tus campos», recordatorios) lo armaba el servidor; lo que se veía mal lo escribía el modelo en texto libre.
//
// Capa 1, `armarRespuesta`: el modelo marca las piezas (el dato principal con su tipo, el detalle, lo que hay que atender
// y el cierre) y acá se les da un solo diseño: el emoji del tipo, la negrita del dato, viñetas, aire.
// Capa 2, `controlDiseno`: lo que se escape (texto sin marcas, una regla rota) se corrige antes de mandar, y se anota qué
// se corrigió para medirlo.
// Módulo puro: lo usan la Edge Function y vitest.

/** Tipos del dato principal y su emoji. Uno solo por respuesta, al comienzo. */
export const EMOJI_TIPO: Record<string, string> = {
  lluvia: '🌧️', clima: '🌧️', seco: '☀️', hacienda: '🐄', plata: '💵', gasto: '💵', cobro: '💵', vence: '📅', aviso: '⚠️', urgente: '⚠️',
  tarea: '📌', campo: '📍', potrero: '📍', mapa: '📍', recorrida: '🚶', agua: '💧', electrico: '⚡', ok: '✅', listo: '✅',
}

const DATO = /^#\s*([a-záéíóúñ]+)\s*:\s*(.+)$/i
const DETALLE = /^[-•]\s+(.+)$/
const ATENDER = /^!\s*(.+)$/
const OPCIONES = /^\[\[[^\]\n]+\]\]$/

/** Negrita del dato clave si el modelo no la puso: el primer número con su unidad («45 mm», «$3.250.000», «207 vacunos»). */
function negritaDelDato(f: string): string {
  if (f.includes('*')) return f
  const m = /(\$\s?\d{1,3}(?:\.\d{3})*(?:,\d+)?(?:\s?(?:M|mil|millones)\b)?|\d+(?:\.\d{3})*(?:,\d+)?\s?(?:mm|cabezas|vacunos|animales|vacas|terneros|novillos|toros|vaquillonas|ha|potreros|campos|cosas|días)?)/.exec(f)
  return m ? f.replace(m[0], `*${m[0].trim()}*`) : f
}

/**
 * Capa 1. El texto con marcas:
 *   # lluvia: Llovieron 45 mm en la zona esta semana.
 *   - Don Gilberto: 52 mm, el que más.
 *   ! El 1C de Toimil sigue sin agua.
 *   ¿Querés ver el pronóstico?
 *   [[Ver pronóstico|Cargar lluvia]]
 * Sin la marca del dato principal se devuelve igual: la capa 2 se encarga.
 */
export function armarRespuesta(texto: string): string {
  const lineas = texto.replace(/\r\n?/g, '\n').split('\n').map((l) => l.trim()).filter(Boolean)
  const i = lineas.findIndex((l) => DATO.test(l))
  if (i < 0) return texto
  const [, tipoCrudo, fraseCruda] = DATO.exec(lineas[i])!
  const tipo = tipoCrudo.toLowerCase()
  const emoji = EMOJI_TIPO[tipo] ?? ''
  const dato = `${emoji ? emoji + ' ' : ''}${negritaDelDato(fraseCruda.trim())}`
  const antes = lineas.slice(0, i).filter((l) => !OPCIONES.test(l))
  const detalle: string[] = [], atender: string[] = [], cierre: string[] = []
  let opciones = ''
  for (const l of [...antes, ...lineas.slice(i + 1)]) {
    if (OPCIONES.test(l)) { opciones = l; continue }
    if (DATO.test(l)) { detalle.push(DATO.exec(l)![2].trim()); continue }
    const a = ATENDER.exec(l)
    if (a) { atender.push(a[1].trim()); continue }
    const d = DETALLE.exec(l)
    if (d) { detalle.push(d[1].trim()); continue }
    cierre.push(l)
  }
  const bloques = [dato]
  // Lo que hay que atender va arriba del detalle: es lo único que pide acción. Un ⚠️ sólo si el dato no lo tiene ya.
  if (atender.length) bloques.push(atender.map((a, k) => `${k === 0 && emoji !== '⚠️' ? '⚠️' : '•'} ${a}`).join('\n'))
  if (detalle.length) bloques.push(detalle.length === 1 && !atender.length ? detalle[0] : detalle.map((d) => `• ${d}`).join('\n'))
  if (cierre.length) bloques.push(cierre.join(' '))
  if (opciones) bloques.push(opciones)
  return bloques.join('\n\n')
}

export type Correccion = 'plata' | 'monto_faltante' | 'empieza_por_lo_que_falta' | 'pendientes_mezclados' | 'emojis' | 'separadores' | 'codigos' | 'saltos'

const EMOJI = /\p{Extended_Pictographic}️?/gu
const FALTA = /^(?:\p{Extended_Pictographic}️?\s*)?\*?(?:no hay|no ten[eé]s|no tengo|no figura|no encontr[eé]|todav[ií]a no hay|sin (?:datos|registros|novedades))\b/iu
const PENDIENTES = /\b(?:sin terminar|quedan? \d+ cargas?|te quedan? \*?\d+|propuestas? (?:abiertas|pendientes)|sin confirmar)\b/i

/**
 * Capa 2. Corrige lo que rompe el diseño y dice qué corrigió:
 * - «<br>» y las referencias internas («pago:19») nunca se muestran;
 * - la plata como en la app («$ 20.000» → «$20.000») y nunca «$ ?»;
 * - no se empieza por lo que falta si hay algo más para decir (ese bloque pasa al final);
 * - las cargas sin terminar no van pegadas a una consulta (el servidor las ofrece aparte, una vez por día);
 * - como mucho 2 emojis, los primeros;
 * - « · » del texto del modelo pasa a coma (el punto medio queda para las tarjetas del servidor).
 */
export function controlDiseno(texto: string): { texto: string; correcciones: Correccion[] } {
  const c = new Set<Correccion>()
  let t = texto
  const plata = t.replace(/\$\s+(?=\d)/g, '$')
  if (plata !== t) { c.add('plata'); t = plata }
  const sinMonto = t.replace(/\$\s?\?/g, 'sin monto')
  if (sinMonto !== t) { c.add('monto_faltante'); t = sinMonto }
  // «<br>» se ve escrito en WhatsApp, y «pago:19» es una referencia interna (ronda 9, B2, B7 y B8).
  const saltos = t.replace(/<br\s*\/?>/gi, '\n').replace(/<\/?(?:b|i|p|strong|em|ul|li)>/gi, '')
  if (saltos !== t) { c.add('saltos'); t = saltos }
  const codigos = t.replace(/\s*[([]\s*(?:pago|archivo|tarea|propuesta|animal):\d+(?:\s*(?:,|y)\s*(?:pago|archivo|tarea|propuesta|animal):\d+)*\s*[)\]](?!\])/g, '').replace(/\b(?:pago|archivo|tarea|propuesta|animal):\d+\b[:,]?[ \t]*/g, '')
  if (codigos !== t) { c.add('codigos'); t = codigos }
  const sep = t.replace(/ · /g, ', ')
  if (sep !== t) { c.add('separadores'); t = sep }
  let bloques = t.split(/\n{2,}/)
  const opciones = OPCIONES.test(bloques.at(-1)?.trim() ?? '') ? bloques.pop()! : null
  if (bloques.length > 1) {
    const sinPend = [bloques[0], ...bloques.slice(1).filter((b) => !PENDIENTES.test(b))]
    if (sinPend.length !== bloques.length) { c.add('pendientes_mezclados'); bloques = sinPend }
  }
  if (bloques.length > 1 && FALTA.test(bloques[0].trim())) {
    // La pregunta o el ofrecimiento final sigue siendo el cierre: lo que falta va justo antes.
    const ultimo = bloques.at(-1)!, esCierre = /\?\s*$/.test(ultimo.trim()) && bloques.length > 2
    const resto = bloques.slice(1, esCierre ? -1 : undefined)
    bloques = [...resto, bloques[0], ...(esCierre ? [ultimo] : [])]
    c.add('empieza_por_lo_que_falta')
  }
  t = [...bloques, ...(opciones ? [opciones] : [])].join('\n\n')
  let n = 0
  const sinDeMas = t.replace(EMOJI, (e) => (++n <= 2 ? e : '')).replace(/^[ \t]+/gm, '').replace(/[ \t]{2,}/g, ' ')
  if (n > 2) { c.add('emojis'); t = sinDeMas }
  return { texto: t.trim(), correcciones: [...c] }
}
