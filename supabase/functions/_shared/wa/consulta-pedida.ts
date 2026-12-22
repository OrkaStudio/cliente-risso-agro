// Qué está preguntando la persona, sin el modelo (ronda 9): plata, lluvia, avisos, animales y sembrado, con el campo o el
// potrero que nombró y aunque esté mal escrito («ke devo», «semanalllll», «kuanto yovio»). Es a propósito conservador:
// si algo de la frase no se entiende, devuelve null y contesta el asistente. Nunca se usa para guardar. Módulo puro.
import { leerPagoSinMonto } from './consulta-plata.ts'
import { norm } from './texto.ts'

export type CampoRef = { id: string; nombre: string; potreros: { id: string; nombre: string }[] }
type EnCampo = { campoId?: string }
export type Consulta =
  | ({ k: 'lluvia'; que: 'paso' | 'viene' } & EnCampo)
  | ({ k: 'novedades' } & EnCampo)
  | { k: 'potrero'; potreroId: string; campoId: string }
  | { k: 'elegir_potrero'; nombre: string; opciones: { campoId: string; campo: string; potreroId: string }[] }
  | ({ k: 'pagar' | 'gasto' | 'cobrar' | 'sembrado' | 'duplicados' } & EnCampo)
  | ({ k: 'animales'; que: 'total' | 'potreros' | 'categorias'; categoria?: string } & EnCampo)
  | { k: 'pague'; palabras: string[] }

const VOCABULARIO = ('cuanto cuanta cuantos cuantas donde debo deben debemos tengo tenemos pagar pague pagos gaste gastamos gastado gastos llovio llueve llover lluvia lluvias pronostico ' +
  'novedad novedades vencimientos vencidos vencido vence vencen semana semanal resumen potrero potreros animales animal hacienda cabezas vacas vaquillonas terneros terneras novillos toros ovejas corderos ' +
  'capones carneros sembrado sembre sembrados cultivo cultivos campo campos cobrar pendiente pendientes duplicado duplicados nuevo avisos categoria milimetros cuentas').split(' ')
// Palabras de verdad que quedan a una letra de otra del vocabulario: no se tocan.
const OTRAS = ('vende vendo vendi vendio venden gasto semanas semanales resumenes cobre cobro cobra cobrado pagado pagas pagan vaca vaquillona novillo oveja cordero carnero lluvioso llover llovieron cultive siembra ' +
  'campero terreno anterior anteriores pasada pasadas llaves marca nueva nuevos aviso avise deuda deudas').split(' ')
const EXACTAS = new Set([...VOCABULARIO, ...OTRAS])
/** Distancia de edición con intercambio de letras vecinas, hasta 1. */
function cerca(a: string, b: string): boolean {
  if (Math.abs(a.length - b.length) > 1) return false
  let i = 0
  while (i < a.length && i < b.length && a[i] === b[i]) i++
  if (a.length === b.length) return a.slice(i + 1) === b.slice(i + 1) || (a[i] === b[i + 1] && a[i + 1] === b[i] && a.slice(i + 2) === b.slice(i + 2))
  return a.length > b.length ? a.slice(i + 1) === b.slice(i) : a.slice(i) === b.slice(i + 1)
}
const ABREVIADAS: Record<string, string> = { ke: 'que', q: 'que', k: 'que', xq: 'porque', kien: 'quien', qien: 'quien', cto: 'cuanto', cuant: 'cuanto', kuanto: 'cuanto', kuantos: 'cuantos', devo: 'debo', deve: 'debe', deven: 'deben', ai: 'hay', ahi: 'hay', ay: 'hay', yovio: 'llovio',
  yobio: 'llovio', llobio: 'llovio', yover: 'llover', yueve: 'llueve', llueva: 'llueve', aver: 'a ver', grasias: 'gracias', tngo: 'tengo', tenes: 'tengo' }
/** Sin tildes ni signos, sin letras repetidas y con los errores comunes corregidos. */
export function enderezar(texto: string): string {
  const t = norm(texto).replace(/[¿?¡!.,;:«»"'“”‘’()]/g, ' ').replace(/([a-z])\1{2,}/g, '$1$1').replace(/\s+/g, ' ').trim()
  return t.split(' ').map((p) => {
    if (EXACTAS.has(p)) return p
    if (ABREVIADAS[p]) return ABREVIADAS[p]
    // «semanall», «debooo»: la letra doblada del final o del medio.
    const s = p.replace(/([a-z])\1/g, '$1')
    if (s !== p && EXACTAS.has(s)) return s
    if (p.length < 5 || /\d/.test(p)) return p
    const c = VOCABULARIO.filter((x) => x.length >= 5 && cerca(p, x))
    return c.length === 1 ? c[0] : p
  }).join(' ')
}

const CORTESIA = /^(?:(?:hola+|holis|buenas|buen dia|buenos dias|buenas tardes|buenas noches|che|troppero|a ver|decime|contame|me decis|mostrame|pasame|quiero (?:ver|saber)|necesito (?:ver|saber)|y) )+/
const esc = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
const CATEGORIAS: Record<string, string> = { vaca: 'vaca', vacas: 'vaca', vaquillona: 'vaquillona', vaquillonas: 'vaquillona', ternero: 'ternero', terneros: 'ternero', ternera: 'ternera', terneras: 'ternera', novillo: 'novillo', novillos: 'novillo', toro: 'toro', toros: 'toro',
  oveja: 'oveja', ovejas: 'oveja', cordero: 'cordero', corderos: 'cordero', capon: 'capon', capones: 'capon', carnero: 'carnero', carneros: 'carnero' }
const CAT = `(${Object.keys(CATEGORIAS).sort((a, b) => b.length - a.length).join('|')})`
const COSA = '(?:animales|animal|cabezas|hacienda)'
const AHORA = '(?: (?:ahora|hoy|en total|en este momento|actualmente|por ahi))?'
const EN = '(?: (?:en el campo|en los campos|en todos los campos|en total))?'
const x = (s: string) => new RegExp(`^(?:${s})$`)

const LLOVIO = x(`(?:cuanto|cuantos mm|cuantos milimetros|que) (?:llovio|lluvia (?:hubo|cayo|tenemos|hay)|cayo|cayeron)(?: (?:esta semana|en la semana|estos dias|ultimamente|en la zona|hoy|la ultima semana))?${EN}|(?:llovio|hubo lluvia|cayo agua|donde llovio|donde llovio mas|como viene la lluvia|como vienen las lluvias|lluvias?)(?: (?:esta semana|en la semana|estos dias|ultimamente|en la zona|hoy|la ultima semana))?${EN}`)
const LLUEVE = x(`(?:va a llover|cuando (?:va a llover|llueve)|cuanto (?:va a llover|llueve)|donde va a llover|llueve|hay lluvia|se viene (?:agua|lluvia)|viene (?:agua|lluvia)|(?:el )?pronostico(?: de (?:la )?lluvias?)?)(?: (?:hoy|manana|esta semana|estos dias|en la semana))?${EN}`)
const NUEVO = x(`(?:que|alguna|algo|hay) (?:hay de nuevo|novedad|novedades|novedades hay|de nuevo|novedades tengo|avisos hay|hay para (?:atender|resolver)|hay que (?:atender|arreglar|resolver))(?: hoy)?${EN}|(?:novedades|avisos|hay algo nuevo|que paso)(?: hoy)?${EN}`)
const PAGAR = x(`(?:que|cuanto|cuantos pagos) (?:debo|debemos|tengo (?:que|para|por) pagar|tenemos (?:que|para|por) pagar|hay (?:que|para|por) pagar|me falta pagar|falta pagar|pagos (?:tengo|hay)|vence|vencen|se vence|tengo vencido|esta vencido|deudas? tengo)(?: (?:hoy|esta semana|ahora|pendientes?|vencidos?))?${EN}|(?:tengo (?:algo|pagos) (?:para|por|que) pagar|(?:los |mis )?(?:vencimientos|vencidos|pagos pendientes|pagos vencidos|pagos|deudas|cuentas a pagar)|a quien le debo|lo que debo)${EN}`)
const GASTO = x(`(?:cuanto|en que|que) (?:gaste|gastamos|llevo gastado|llevamos gastado|pague|pagamos|se gasto|plata gaste)(?: (?:este mes|en el mes|en lo que va del mes))?${EN}|gastos(?: (?:del|de este|este) mes)?${EN}`)
const COBRAR = x(`(?:quien|quienes|cuanto|que) (?:me|nos) (?:debe|deben|tienen que pagar|falta cobrar)${EN}|(?:que|cuanto) (?:tengo (?:para|por|que) cobrar|falta cobrar|hay (?:para|por|que) cobrar)${EN}|(?:cobros pendientes|cuentas a cobrar|(?:lo que )?me deben)${EN}`)
const TOTAL = x(`(?:cuantos|cuantas|cuanta|que) ${COSA} (?:tengo|tenemos|hay|quedan|me quedan)${AHORA}${EN}|(?:cuantos (?:tengo|hay)|${COSA}|(?:el )?stock|mi hacienda|total de ${COSA})${EN}`)
const POTREROS = x(`(?:en )?(?:que|cual|cuales) (?:potreros?|es el potrero|son los potreros) (?:tengo|tenemos|hay|tiene|tienen|con|que tiene|que tienen)(?: (?:mas|la mayor cantidad de))?(?: ${COSA})?${EN}|donde (?:tengo|hay|estan?)(?: mas)?(?: (?:los|la|las|mis))? ${COSA}${EN}|(?:cuant[oa]s? )?(?:${COSA} )?(?:(?:tengo|hay|tenemos) )?(?:por|en cada) potrero${EN}`)
const DONDE_CAT = new RegExp(`^(?:donde (?:tengo|hay|estan?)(?: mas)?(?: (?:el|la|los|las|mis))?|en que potreros? (?:tengo|hay|estan?)(?: mas)?(?: (?:el|la|los|las|mis))?) ${CAT}${EN}$`)
const CUANTOS_CAT = new RegExp(`^cuant[oa]s ${CAT} (?:tengo|tenemos|hay|quedan)${AHORA}${EN}$`)
const SEMBRADO = x(`(?:que|donde|cuanto) (?:tengo sembrado|tenemos sembrado|hay sembrado|esta sembrado|sembre|sembramos|cultivos? (?:tengo|hay)|cultivos tenemos)${EN}|(?:sembrados?|cultivos|lo sembrado|que potreros estan? sembrados?)${EN}`)
const DUPLICADOS = x(`(?:hay|tengo) (?:algo|pagos|facturas|algun pago|alguna factura) (?:duplicad[oa]s?|repetid[oa]s?)|(?:pagos|facturas) (?:duplicad[oa]s|repetid[oa]s)|(?:ver )?(?:lo )?(?:duplicados?|repetidos?)`)
const POTRERO = /^(?:como (?:esta|anda|viene|quedo|sigue)|que (?:hay|tiene|paso|tengo)(?: en)?|cuantos (?:hay|tengo|animales (?:hay|tengo)) en|cuantas (?:hay|cabezas hay) en)?(?: ?(?:el|la|en el|en))?(?: potrero)? ?@$/

export function leerConsulta(texto: string, campos: CampoRef[]): Consulta | null {
  if (texto.length > 120 || /\n/.test(texto.trim())) return null
  // «¿qué sembré?» no es «sembré»: contar algo se carga, preguntarlo se contesta.
  const pregunta = /[?¿]/.test(texto)
  let t = enderezar(texto).replace(CORTESIA, '').replace(/ (?:por favor|porfa|porfavor|gracias|troppero|che)$/g, '').trim()
  const palabras = leerPagoSinMonto(texto)
  if (palabras && !pregunta) return { k: 'pague', palabras }
  // El campo que nombró: el nombre más largo primero («Prueba2» antes que «Prueba»). Dos campos: lo sigue el asistente.
  let campo: CampoRef | undefined
  for (const c of [...campos].sort((a, b) => b.nombre.length - a.nombre.length)) {
    const n = norm(c.nombre).replace(/\s+/g, ' ').trim()
    if (n.length < 3) continue
    const r = new RegExp(`(^| )(?:(?:en|de|del|para|al|a) )?(?:(?:el|la) )?(?:campo )?(?:de )?${esc(n)}(?= |$)`)
    if (!r.test(t)) continue
    if (campo) return null
    campo = c; t = t.replace(r, '$1').replace(/\s+/g, ' ').trim()
  }
  const en: EnCampo = campo ? { campoId: campo.id } : {}
  // Un potrero: «¿cómo está el 9B?», «¿qué hay en el 1C de Toimil?».
  const nombrados = (campo ? [campo] : campos).flatMap((c) => c.potreros.map((p) => ({ c, p, n: norm(p.nombre) }))).filter(({ n }) => n && new RegExp(`(^| )${esc(n)}(?= |$)`).test(t))
  if (nombrados.length) {
    // «9B» solo es la respuesta a «¿qué potrero?», no una pregunta.
    if (!pregunta && !/^(?:como|que|cuant)/.test(t)) return null
    const nombres = [...new Set(nombrados.map((y) => y.n))]
    if (nombres.length > 1 || !POTRERO.test(t.replace(new RegExp(`(^| )${esc(nombres[0])}(?= |$)`), '$1@').trim())) return null
    if (nombrados.length === 1) return { k: 'potrero', potreroId: nombrados[0].p.id, campoId: nombrados[0].c.id }
    return { k: 'elegir_potrero', nombre: nombrados[0].p.nombre, opciones: nombrados.map((y) => ({ campoId: y.c.id, campo: y.c.nombre, potreroId: y.p.id })) }
  }
  if (!t) return null
  if (LLOVIO.test(t)) return { k: 'lluvia', que: 'paso', ...en }
  if (LLUEVE.test(t)) return { k: 'lluvia', que: 'viene', ...en }
  if (NUEVO.test(t)) return { k: 'novedades', ...en }
  if (COBRAR.test(t)) return { k: 'cobrar', ...en }
  if (PAGAR.test(t)) return { k: 'pagar', ...en }
  if (GASTO.test(t)) return { k: 'gasto', ...en }
  if (DUPLICADOS.test(t)) return { k: 'duplicados', ...en }
  let m = DONDE_CAT.exec(t)
  if (m) return { k: 'animales', que: 'potreros', categoria: CATEGORIAS[m[1]], ...en }
  m = CUANTOS_CAT.exec(t)
  if (m) return { k: 'animales', que: 'total', categoria: CATEGORIAS[m[1]], ...en }
  if (TOTAL.test(t)) return { k: 'animales', que: 'total', ...en }
  if (POTREROS.test(t)) return { k: 'animales', que: 'potreros', ...en }
  if (SEMBRADO.test(t)) return { k: 'sembrado', ...en }
  return null
}
