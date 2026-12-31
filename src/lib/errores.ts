import { supabase } from '@/lib/supabase/client'
import { haySenal } from '@/lib/senal'
import { sesionId } from '@/lib/telemetria'
import { esViewportMovil } from '@/lib/use-is-mobile'

/**
 * Los errores técnicos de la app llegan al equipo (Lau, 30/12: el ingreso estuvo caído y nadie se enteró).
 *
 * Va a la base (`avisar_error_app`) y de ahí sale el aviso a Slack, uno por error distinto. Anda también sin sesión:
 * el registro y el ingreso fallan antes de entrar.
 *
 * Se manda lo que está roto, no lo que la app le explica al productor: sin señal, un dato que falta o una regla
 * («Ya hay un potrero 4») no son fallas. Y nunca puede romper ni demorar lo que la persona está haciendo.
 */

/** Qué pasó: se trabó la pantalla, no anduvo un botón, no cargaron datos, no pudo entrar, o quedó suelto. */
export type TipoError = 'pantalla' | 'accion' | 'carga' | 'acceso' | 'suelto'

type ConDatos = { message?: unknown; code?: unknown; status?: unknown; name?: unknown; context?: unknown }

/** Avisos por visita: un error en bucle no manda cientos. */
const MAXIMO = 10
const vistos = new Set<string>()

const RED = /failed to fetch|networkerror|network error|load failed|network request failed|fetch failed|network connection was lost|timed? ?out|aborted/i
/** La pestaña tiene un build viejo: se recarga sola. */
const VERSION = /dynamically imported module|Importing a module script failed|Loading chunk|Loading CSS chunk/i
/** Avisos del navegador o de una extensión, que no son nuestros. */
const AJENO = /ResizeObserver loop|^Script error\.?$|chrome-extension:|moz-extension:|safari-web-extension:/i

/** ¿Está roto algo, o es algo normal que la app ya le explica? */
export function esFalla(e: unknown): boolean {
  const { message, code, status, name } = (e && typeof e === 'object' ? e : { message: e }) as ConDatos
  const m = typeof message === 'string' ? message : ''
  if (!m) return false
  // Reglas que la base le explica al productor, la sesión vencida (vuelve a entrar) y «no hay ninguno».
  if (code === 'P0001' || code === 'PGRST301' || code === 'PGRST303' || code === 'PGRST116') return false
  if (code === 'session_not_found' || code === 'refresh_token_not_found' || code === 'refresh_token_already_used') return false
  if (status === 0 || /^(AbortError|TimeoutError|FunctionsFetchError|AuthRetryableFetchError|AuthSessionMissingError)$/.test(String(name))) return false
  return !RED.test(m) && !VERSION.test(m) && !AJENO.test(m) && !AJENO.test((e as Error)?.stack ?? '')
}

/** Sin lo que identifica a alguien: teléfonos, mails, ids y lo que va entre comillas en un error de la base. */
export function limpiar(texto: string): string {
  return texto
    .replace(/[\w.+-]+@[\w-]+\.[\w.]+/g, '(mail)')
    .replace(/[0-9a-f]{8}-[0-9a-f-]{27}/gi, '(id)')
    .replace(/\+?\d[\d\s-]{7,}\d/g, '(número)')
    .replace(/eyJ[\w-]+\.[\w-]+\.?[\w-]*/g, '(clave)')
    .slice(0, 300)
}

/** Dónde pasó, sin ids, sin el código de una invitación y sin nada después del «?». */
export const pantallaDe = (ruta: string) =>
  ruta.replace(/^\/(invitacion|login\/elegir)\/.*/, '/$1/…').replace(/\/[^/]*\d[^/]*|\/[^/]{25,}/g, '/…')

/** Las dos primeras líneas de nuestro código en la traza: alcanza para encontrarlo. */
function donde(e: unknown): string {
  const pila = e instanceof Error ? (e.stack ?? '') : ''
  const lineas = pila.split('\n').filter((l) => /\.(js|tsx?)[:?]/.test(l)).slice(0, 2)
  return lineas.map((l) => (/[\w.-]+\.(?:js|tsx?)[^\s)]*/.exec(l.split('/').pop() ?? '')?.[0] ?? '')).filter(Boolean).join(' < ')
}

export function avisarError(tipo: TipoError, e: unknown): void {
  try {
    if (!haySenal() || !esFalla(e)) return
    const datos = (e && typeof e === 'object' ? e : { message: e }) as ConDatos
    const mensaje = limpiar(String(datos.message))
    const pantalla = pantallaDe(window.location.pathname)
    // El mismo error puede pasar por el botón y por la consulta: cuenta una vez.
    const clave = `${pantalla}|${mensaje}`
    if (vistos.has(clave) || vistos.size >= MAXIMO) return
    vistos.add(clave)
    const codigo = datos.code ?? datos.status ?? (datos.context as { status?: unknown } | undefined)?.status
    void supabase
      .rpc('avisar_error_app', {
        p_error: {
          tipo,
          pantalla,
          detalle: [mensaje, donde(e)].filter(Boolean).join(' · '),
          codigo: codigo === undefined || codigo === null ? null : String(codigo),
          version: document.documentElement.dataset.build ?? null,
          dispositivo: esViewportMovil() ? 'movil' : 'escritorio',
          sesion: sesionId(),
        },
      })
      .then(undefined, () => {})
  } catch {
    // Avisar nunca puede ser el problema.
  }
}

/** Lo que nadie atajó. Se llama una vez, al arrancar. */
export function escucharErrores(): void {
  window.addEventListener('error', (ev) => avisarError('suelto', ev.error ?? ev.message))
  window.addEventListener('unhandledrejection', (ev) => avisarError('suelto', ev.reason))
}

/** Sólo para tests. */
export const _olvidarErrores = () => vistos.clear()
