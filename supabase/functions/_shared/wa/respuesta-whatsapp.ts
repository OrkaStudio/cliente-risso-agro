// Cómo sale una respuesta del asistente por WhatsApp (TASK-077, prueba del 30/11).
// Lau: «la negrita sale con asteriscos», «está todo muy junto», «preguntas de sí o no con un botón
// debajo», «esta respuesta debería ser casi instantánea». Todo esto lo resuelve el servidor, sin tokens.
import type { Boton, Mensaje } from './tipos.ts'

/**
 * El modelo escribe Markdown (**negrita**, # títulos, - viñetas); WhatsApp usa *negrita* y no tiene
 * títulos. Se traduce y se deja una línea en blanco entre bloques para que no quede todo junto.
 */
export function formatoWhatsApp(texto: string): string {
  let t = texto.replace(/\r\n?/g, '\n')
  t = t.replace(/\*\*([^*\n]+?)\*\*/g, '*$1*').replace(/__([^_\n]+?)__/g, '_$1_')
  // Un título se lee como una línea en negrita.
  t = t.replace(/^[ \t]{0,3}#{1,6}[ \t]+(.+?)[ \t]*#*[ \t]*$/gm, (_, x: string) => `*${x.replace(/\*/g, '')}*`)
  // Viñetas: «- », «* » o «• » al comienzo → «• ». Las listas numeradas quedan como están.
  t = t.replace(/^[ \t]*[-*•][ \t]+/gm, '• ')
  // Una negrita que quedó con asteriscos dobles sueltos (p. ej. «**186»).
  t = t.replace(/\*{2,}/g, '*')
  // Negrita dentro de negrita (ronda 4, G3: «*Ya hay *35 mm* cargados…*» salía con asteriscos a la vista): queda la de afuera.
  t = t.replace(/\*([^*\n]*[ (])\*([^*\s][^*\n]*?)\*([ ,.)][^*\n]*)\*/g, '*$1$2$3*')
  // Aire: un renglón en blanco entre párrafos, nunca más de uno.
  t = t.split('\n').map(l => l.trimEnd()).join('\n').replace(/\n{3,}/g, '\n\n')
  // Un párrafo que sigue a una lista o al revés lleva su línea en blanco.
  t = t.replace(/^(• .+)\n(?!• |\n)/gm, '$1\n\n').replace(/^([^•\n].+)\n(• )/gm, '$1\n\n$2')
  return t.trim()
}

/** Las opciones que el modelo deja al final, como `[[Sí|No]]` o `[[Ver pendientes|Más tarde]]`. */
const OPCIONES = /\n*\s*\[\[([^\]\n]{1,200})\]\]\s*$/

/**
 * Separa las opciones del texto y las convierte en botones (WhatsApp: hasta 3, título de hasta 20).
 * De 4 a 10 van como lista (ronda 3, C3: eran cuatro potreros «1» y no salió ningún botón).
 * Al tocar una, vuelve como si la persona la hubiera escrito (`waop|<texto>`).
 */
export function opcionesComoBotones(texto: string): Pick<Mensaje, 'texto' | 'botones' | 'lista'> {
  const m = texto.match(OPCIONES)
  if (!m) return { texto }
  const opciones = [...new Set(m[1].split('|').map(o => o.trim()).filter(Boolean))].slice(0, 10)
  const limpio = texto.replace(OPCIONES, '').trim()
  if (!opciones.length) return { texto: limpio }
  // Con más de 3 van como lista. Dos o tres van a la vista aunque haya que acortarlas (Lau, 28/12: «Ver opciones» escondía
  // dos), salvo que al acortarlas queden iguales o se pierda un número: ahí la lista, que admite 24 (ronda 4, G3: «Sumar 10 mm (45 tota»).
  const cortas = opciones.map(o => recortar(o, 20))
  if (opciones.length > 3 || new Set(cortas).size < cortas.length || opciones.some((o, i) => cortas[i] !== o && /[\d(]/.test(o.slice(cortas[i].length - 1)))) return { texto: limpio, lista: { boton: 'Elegir', filas: opciones.map(o => ({ id: `waop|${o.slice(0, 200)}`, titulo: recortar(o, 24) })) } }
  return { texto: limpio, botones: opciones.map((o, i) => ({ id: `waop|${o.slice(0, 200)}`, titulo: cortas[i] })) }
}

/** Corta en el último espacio antes del límite, sin dejar un paréntesis abierto. */
function recortar(o: string, n: number): string {
  const c = [...o]
  if (c.length <= n) return o
  const corto = c.slice(0, n - 1).join('')
  return (corto.slice(0, corto.lastIndexOf(' ') > n / 2 ? corto.lastIndexOf(' ') : corto.length).replace(/\s*\([^)]*$/, '').trimEnd()) + '…'
}

const normal = (s: string) => s.toLowerCase().normalize('NFD').replace(/\p{Diacritic}/gu, '').replace(/[¡!¿?.,;:]+/g, ' ').replace(/\s+/g, ' ').trim()

/** Un saludo solo, sin pedido: «hola», «buen día», «buenas tardes troppero». */
export function esSaludo(texto: string): boolean {
  return /^(hola+|holis|buenas|buen dia|buenos dias|buenas tardes|buenas noches|que tal|como va|como andas)( (troppero|che|como andas|como va|que tal))*$/.test(normal(texto))
}

/** «qué podés hacer», «ayuda», «para qué servís». */
export function esPedidoDeAyuda(texto: string): boolean {
  return /^(que (podes|puedo|sabes) hacer( con vos)?|que haces|ayuda|para que (servis|sirve(s)?)|como (te uso|funcionas|funciona esto))$/.test(normal(texto))
}

/** «¿Cómo viene el campo?», «buen día, cómo viene todo?», «cómo está el campo»: el resumen armado por el servidor. */
export function esPedidoDeResumen(texto: string): boolean {
  const t = normal(texto).replace(/^(hola+|buenas|buen dia|buenos dias|buenas tardes|buenas noches)( troppero)?\s*/, '')
  return /^(y )?(como|que tal) (viene|vienen|viene todo|esta|estan|anda|andan|va) (el campo|los campos|todo|la cosa|todo en el campo)$/.test(t)
    || /^(como viene el campo|resumen( del campo)?|como estamos)$/.test(t)
    // Lau, 17/12: «que hay de nuevo hoy» lo contestaba el modelo («No hay novedades cargadas…»); es el mismo resumen diseñado.
    || /^(y )?(que|alguna|algo|hay) (hay de nuevo|novedad(es)?|de nuevo|novedades|paso|pasa|hay)( (hoy|en el campo|en los campos|esta semana|por ahi))?$/.test(t)
    || /^(novedades|que novedades hay|como esta todo|como anda todo|todo bien en el campo)( (hoy|en el campo))?$/.test(t)
}

/**
 * «¿Cuánto llovió esta semana?», «llovió?», «va a llover?»: la lluvia de la zona armada por el servidor (17/12). Con un
 * campo o un potrero nombrado, o «ayer», sigue el asistente: pregunta por algo puntual.
 */
export function esPedidoDeLluvia(texto: string): boolean {
  const t = normal(texto).replace(/^(hola+|buenas|buen dia|buenos dias|buenas tardes|buenas noches)( troppero)?\s*/, '')
  const cuando = '( (esta semana|en la semana|estos dias|ultimamente|en la zona|hoy|en el campo|en los campos))?'
  return new RegExp(`^(y )?(cuanto|cuantos mm|cuantos milimetros|que) (llovio|cayo|cayeron|lluvia (hubo|cayo|tenemos|hay))${cuando}$`).test(t)
    || new RegExp(`^(llovio|hubo lluvia|cayo agua|como viene la lluvia|como vienen las lluvias|va a llover|viene agua|se viene agua|pronostico( de lluvia)?|lluvia|lluvias)${cuando}$`).test(t)
}

export const PREGUNTA_CARGAR = 'Dale. ¿Qué querés cargar? Contame o mandame un audio: una recorrida, una lluvia, un animal, un gasto o una foto de una boleta.'

/** «Según lo cargado, hoy…» → «Hoy…»: el bot afirma lo que consultó (B5, C2; el prompt solo no alcanzó). */
export function sinSegun(texto: string): string {
  const t = texto.replace(/^\s*seg[uú]n (lo cargado|hacienda|los registros|los datos|lo registrado|la app)[^,:.\n]{0,30}[,:]\s*/i, '')
    // Lau: nunca arrancar con «No puedo». «No puedo cargar gastos desde tu cuenta: eso lo carga el dueño» → «Eso lo carga el dueño».
    .replace(/^\s*no (puedo|pude)\b[^:.\n]{0,80}[:.]\s*(?=\S)/i, '')
  return t === texto ? texto : t.charAt(0).toUpperCase() + t.slice(1)
}

/** Las opciones del saludo y la ayuda: lo que más se hace, a un toque. */
export const OPCIONES_INICIO: Boton[] = [
  { id: 'waop|¿Cómo viene el campo?', titulo: 'Cómo viene el campo' },
  { id: 'waop|Quiero cargar algo', titulo: 'Cargar algo' },
  { id: 'waop|Mandame el mapa', titulo: 'Ver un mapa' },
]

export function respuestaSaludo(nombre: string | null): string {
  const quien = nombre?.split(/\s+/)[0]
  return `¡Hola${quien ? `, ${quien}` : ''}! 👋 ¿En qué te doy una mano hoy?`
}

/**
 * «Qué podés hacer» (ronda 3, A3: «menú largo, técnico… el usuario no tiene que pararse a leer»): tres ejemplos
 * cortos con un potrero de su cuenta, que se entienden de un vistazo, y las opciones a un toque.
 */
export function respuestaAyuda(campos: { nombre: string; potreros: { nombre: string }[] }[]): string {
  const c = campos.find(x => x.potreros.length) ?? campos[0]
  const pot = c?.potreros[Math.min(2, c.potreros.length - 1)]?.nombre
  return [
    'Escribime o mandame un audio como a un encargado 👇',
    '',
    `💬 _${pot ? `¿Cuántas vacas hay en el ${pot}?` : '¿Cuántos animales tengo?'}_`,
    `🎤 _${pot ? `Se cortó el eléctrico del ${pot}` : 'Llovieron 20 mm'}_`,
    '📷 La foto de una boleta o un remito',
  ].join('\n')
}

/** Un «gracias» suelto se contesta con una reacción, sin texto (ronda 3, C3). Nunca «sí», «ok» o «dale»: pueden ser una respuesta. */
export function esAgradecimiento(texto: string): boolean {
  return /^(muchas |mil )?gracias( (troppero|che|crack|genio|maestro))?( (genial|perfecto|joya|buenisimo))?$|^(genial|joya|buenisimo|excelente|barbaro|de diez|10 puntos)( gracias)?$/.test(normal(texto))
    || /^(\p{Extended_Pictographic}|\s|\u{FE0F}|[\u{1F3FB}-\u{1F3FF}])+$/u.test(texto.trim()) && /👍|🙏|👌|🙌|💪|✅/u.test(texto)
}

/** «sí», «dale», «guardalas», «confirmá todas»: guardar lo que se acaba de proponer con botones (ronda 3, E3). */
export function esConfirmacionDeGuardar(texto: string): boolean {
  return /^(si|sii+|dale|ok|okey|listo|de una|confirmo|confirmado)( (guarda(las|la|lo|los)?|confirma(las|la|lo|los)?))?( (todas?|todos?|las \d+|los \d+))?$|^(guarda(las|la|lo|los)?|confirma(las|la|lo|los)?|guarda todo|guarda todas?|confirma todas?|confirma todo)( (todas?|todos?|las \d+|por favor|porfa))?( por favor| porfa)?$/.test(normal(texto))
}

/** «en qué nos quedamos», «qué quedó pendiente»: lo arma el servidor, corto (ronda 4, H1). */
export function esPedidoDePendientes(texto: string): boolean {
  return /^(y )?(en que (nos )?quedamos|que (me )?(quedo|queda|quedaba) (pendiente|sin (terminar|guardar|cargar))|que (tengo|hay|tenia) pendiente|(ver |mostrame )?(los |mis )?pendientes)$/.test(normal(texto))
}
