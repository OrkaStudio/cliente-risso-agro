import { recargoHacePoco } from '@/lib/importar-con-reintento'

/**
 * CAM-07: si el editor del mapa no baja ni con los reintentos, la página se
 * recarga sola una vez. Para que el productor no caiga en «Todos tus campos»
 * sin saber qué pasó, antes se anota qué campo estaba abriendo y, al volver,
 * se reabre ese campo con el editor y se avisa con un mensaje corto.
 *
 * Sólo se reabre después de esa recarga automática: una recarga a mano sigue
 * arrancando en «Todos tus campos» (Lau, 25/11).
 */
const CLAVE = 'troppero:editor-abierto'
/** Lo anotado vale un rato: lo que tarda en reintentar y recargar. */
const VIGENCIA_MS = 2 * 60_000

type Anotado = { campoId: string; ts: number }

/** Anota el campo cuyo editor está en pantalla (o bajando). */
export function anotarEditor(campoId: string, ahora = Date.now()) {
  try {
    sessionStorage.setItem(CLAVE, JSON.stringify({ campoId, ts: ahora } satisfies Anotado))
  } catch {
    /* sin storage: al recargar no se reabre, como antes */
  }
}

/**
 * El campo cuyo editor hay que reabrir, si la página se acaba de recargar por
 * no poder bajar el editor. Se lee una sola vez: después se borra.
 */
export function editorParaReabrir(ahora = Date.now()): string | null {
  try {
    const crudo = sessionStorage.getItem(CLAVE)
    if (!crudo) return null
    sessionStorage.removeItem(CLAVE)
    const anotado = JSON.parse(crudo) as Partial<Anotado>
    if (typeof anotado.campoId !== 'string' || typeof anotado.ts !== 'number') return null
    if (ahora - anotado.ts > VIGENCIA_MS || !recargoHacePoco(ahora)) return null
    return anotado.campoId
  } catch {
    return null
  }
}
