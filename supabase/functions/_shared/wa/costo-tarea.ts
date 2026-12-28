// Lo que costó una tarea recién terminada (Lau, 28/12): «queres pasarme cuanto salio, quien lo hizo, como se pago y
// cuando? Si y NO». Una sola pregunta para cualquier tarea; con «No» se anota sin precio y queda pendiente en la app.
// La tarea ya quedó hecha antes de preguntar: si la persona no contesta, no se pierde nada. Módulo puro.
import { norm, pesos } from './texto.ts'
import { listaY } from './consulta-plata.ts'
import type { Boton } from './tipos.ts'

export const PREGUNTA_COSTO = '¿Me pasás cuánto salió, quién la hizo, cómo se pagó y cuándo?'
export const PEDIDO_COSTO = 'Dale, mandámelo todo junto, escrito o en audio.'

/**
 * Contestó a medias (Lau, 28/12: «si falta datos es pregunta tipo: lo guardo sin fecha y nombre… 2 botones, si o no y si
 * pone no le pedimos que pase lo que falta»). Una sola pregunta con todo lo que falta, para cualquier combinación.
 * La fecha no puede quedar vacía: va la de hoy, y se dice. Si no dijo si se pagó, queda para pagar, y se dice.
 */
export type DatoCosto = 'precio' | 'pago' | 'quien' | 'fecha'
export function preguntaIgual(sin: DatoCosto[]): string {
  const no = [sin.includes('precio') && 'precio', sin.includes('quien') && 'el nombre de quien la hizo'].filter(Boolean)
  return `¿La guardo ${listaY([sin.includes('pago') && 'para pagar', sin.includes('fecha') && 'con fecha de hoy', no.length && `sin ${no.join(' ni ')}`].filter(Boolean) as string[])}?`
}
export const PEDIDO_FALTA = 'Dale, pasame lo que falta: '
export const pedidoFalta = (sin: DatoCosto[]) => `${PEDIDO_FALTA}${listaY((['precio', 'pago', 'quien', 'fecha'] as const).filter((x) => sin.includes(x))
  .map((x) => ({ precio: 'cuánto salió', pago: 'si ya se pagó', quien: 'quién la hizo', fecha: 'cuándo fue' })[x]))}.`

/** Una tarea terminada y lo que hace falta para anotar su costo. `previo`: el gasto ya guardado, si lo está corrigiendo. */
export type TareaCosto = { id: string; que: string; campo: string; potrero: string | null }
export type PasoCosto = 'costo' | 'sinprecio' | 'nocosto'
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

export function leerPasoCosto(payload: string): { paso: PasoCosto; id: string } | null {
  const [pre, paso, id = ''] = payload.split('|')
  return pre === 'watarea' && ['costo', 'sinprecio', 'nocosto'].includes(paso) && UUID.test(id) ? { paso: paso as PasoCosto, id } : null
}
export const botonesCosto = (id: string): Boton[] => [{ id: `watarea|costo|${id}`, titulo: 'Sí' }, { id: `watarea|sinprecio|${id}`, titulo: 'No' }]
/** Una tarea que era pagar algo no tiene un costo aparte: el pago ya está en la Agenda. */
export const esTareaDePagar = (que: string) => /^(pagar|abonar|cobrar)\b/.test(norm(que))

/** En qué pregunta quedó la charla, por lo último que dijo el bot. */
export type EsperaCosto = 'costo' | 'pedido' | 'igual' | 'falta'
export const esperaDe = (dicho: string): EsperaCosto | null =>
  dicho.includes(PREGUNTA_COSTO) ? 'costo' : dicho.includes(PEDIDO_COSTO) ? 'pedido' : dicho.includes('¿La guardo ') ? 'igual' : dicho.includes(PEDIDO_FALTA) ? 'falta' : null

/** Un «sí», «no» o «no costó nada» escrito vale igual que el botón. null: trae datos o habla de otra cosa. */
export function pasoEscrito(texto: string): PasoCosto | null {
  const t = norm(texto).replace(/[¡!¿?.,;:]+/g, ' ').replace(/\s+/g, ' ').trim()
  if (/^(no )?(tuvo|costo|salio|hubo)? ?(nada|gratis|sin costo|ningun costo|cero)$/.test(t) || /^no (tuvo|hubo) (costo|gasto)s?$/.test(t)) return 'nocosto'
  if (/^(no|nop|ahora no|despues|mas tarde|no se|no me acuerdo|todavia no( se)?)$/.test(t)) return 'sinprecio'
  if (/^(si|sii+|sip|dale|ok|bueno|claro|si dale|guardala|si guardala)$/.test(t)) return 'costo'
  return null
}

/**
 * «350» puede ser $350 o $350.000: se pregunta. No es dudoso si dijo la unidad («350 mil», «350 pesos») ni si el monto
 * no sale de un número suelto. Devuelve las dos lecturas, la más grande primero.
 */
export function montoDudoso(dicho: string, monto: number): [number, number] | null {
  if (!Number.isInteger(monto)) return null
  const t = norm(dicho)
  for (const x of t.matchAll(/(?<![\d.,/-])(\d{1,3})(?![\d/]|[.,-]\d)\s*([a-z$]*)/g)) {
    const n = Number(x[1])
    if (!n || (monto !== n && monto !== n * 1000)) continue
    if (/^(mil|miles|lucas?|k|pesos?|palos?|millon(es)?|m)$/.test(x[2])) return null
    return [n * 1000, n]
  }
  return null
}
export const botonDudoso = (n: number) => `Son ${pesos(n)}`

// En qué se gastó, por lo que era la tarea. Sin una pista clara va a labores: es un trabajo del campo, y se ve y se cambia en la app.
const PISTAS: [RegExp, RegExp][] = [
  [/\b(vacun\w*|vete\w*|sanidad|desparasit\w*|antiparasit\w*|tacto|sangr\w*|caravan\w*|castr\w*|yerra|curar?|bichera\w*)\b/, /medicamento|veterinari|sanidad/],
  [/\b(electrico|boyero|alambr\w*|tranquera\w*|molino\w*|bomba|bebedero\w*|aguada\w*|tanque\w*|galpon|manga|corral\w*|poste\w*|torniquete\w*)\b/, /infraestructura|electrico/],
  [/\b(gasoil|nafta|combustible|gas oil)\b/, /combustible/],
  [/\b(semilla\w*)\b/, /semilla/],
  [/\b(urea|fertiliz\w*|glifosato|agroquimico\w*|herbicida\w*)\b/, /fertiliz|agroquim/],
]
export function categoriaDeTarea(que: string, categorias: { id: string; nombre: string }[]): string | null {
  const t = norm(que), pista = PISTAS.find(([r]) => r.test(t))?.[1]
  const de = (r: RegExp) => categorias.find((c) => r.test(norm(c.nombre)))?.nombre
  return (pista && de(pista)) ?? de(/maquinaria|labores/) ?? null
}
export const MEDIOS = ['efectivo', 'transferencia', 'cheque', 'mercadopago', 'otro'] as const
export const conMedio = (m: unknown) => ({ efectivo: ' en efectivo', transferencia: ' por transferencia', cheque: ' con cheque', mercadopago: ' por Mercado Pago' } as Record<string, string>)[String(m)] ?? ''
