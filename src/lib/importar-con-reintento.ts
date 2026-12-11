/**
 * Reintenta un `import()` dinámico antes de darlo por perdido (CAM-07).
 *
 * El editor del mapa llega en un pedazo aparte del bundle (y ese pedazo trae
 * Geoman). Con señal floja ese pedido puede cortarse una vez. Ojo: el
 * navegador guarda el fallo de un módulo por su dirección, así que repetir el
 * mismo `import()` falla al instante sin volver a pedirlo (lo vimos en Chrome,
 * en la prueba del PR #42). Por eso:
 *
 * 1. Se reintenta pidiendo el pedazo con una marca nueva en la dirección
 *    (`?reintento=…`), que el navegador trata como un módulo nuevo y sí baja.
 *    La dirección sale del mensaje de error (Chrome y Firefox la dicen).
 * 2. Si igual falla (o el navegador no dice la dirección, como Safari, o lo que
 *    falló fue una dependencia del pedazo), se recarga la página una sola vez:
 *    recargar limpia esa memoria. Si ya se recargó hace poco, no se vuelve a
 *    recargar y el error sigue hasta el recuadro de «No se pudo cargar el mapa».
 */

type Opciones = {
  /** Pausas antes de cada reintento. */
  esperasMs?: readonly number[]
  /** Cómo se pide un módulo por su dirección (se cambia en los tests). */
  importarUrl?: (url: string) => Promise<unknown>
  /** Recarga la página una vez; devuelve false si no corresponde recargar. */
  recargarUnaVez?: () => boolean
}

export async function importarConReintento<T>(importar: () => Promise<T>, opciones: Opciones = {}): Promise<T> {
  const { esperasMs = [500, 1500], importarUrl = importarPorUrl, recargarUnaVez = recargarPaginaUnaVez } = opciones
  let url: string | null = null
  let ultimo: unknown
  for (let intento = 0; ; intento++) {
    try {
      const modulo = url ? ((await importarUrl(conMarca(url, intento))) as T) : await importar()
      // Bajó bien: la recarga automática (si hubo) ya cumplió y no tiene que pesar en una recarga a mano.
      olvidarRecarga()
      return modulo
    } catch (error) {
      // Un error que no es de descarga (el módulo se cayó al evaluarse) no se arregla reintentando.
      if (!esErrorDeCarga(error)) throw error
      ultimo = error
      url = urlDelError(error) ?? url
    }
    const espera = esperasMs[intento]
    if (espera === undefined) break
    await new Promise((listo) => setTimeout(listo, espera))
  }
  // Mientras la página se recarga, la promesa queda esperando (no muestra el aviso).
  if (recargarUnaVez()) return new Promise<T>(() => {})
  throw ultimo
}

function importarPorUrl(url: string): Promise<unknown> {
  return import(/* @vite-ignore */ url)
}

function conMarca(url: string, intento: number): string {
  const u = new URL(url)
  u.searchParams.set('reintento', `${Date.now()}-${intento}`)
  return u.toString()
}

/** La dirección del pedazo que no bajó, si el navegador la pone en el mensaje. */
export function urlDelError(error: unknown): string | null {
  const texto = error instanceof Error ? error.message : String(error)
  const encontrada = texto.match(/(?:https?|capacitor|file):\/\/[^\s'"<>]+\.m?js(?:\?[^\s'"<>]*)?/)
  return encontrada ? encontrada[0] : null
}

const CLAVE_RECARGA = 'troppero:recarga-por-pedazo'
/** Si ya se recargó por esto en el último minuto, no se recarga de nuevo (evita un bucle). */
const VENTANA_MS = 60_000

/** ¿La página se recargó sola por esto en el último minuto? */
export function recargoHacePoco(ahora = Date.now()): boolean {
  try {
    return ahora - Number(sessionStorage.getItem(CLAVE_RECARGA) ?? 0) < VENTANA_MS
  } catch {
    return false
  }
}

function olvidarRecarga() {
  try {
    sessionStorage.removeItem(CLAVE_RECARGA)
  } catch {
    /* sin storage: no hay nada que olvidar */
  }
}

function recargarPaginaUnaVez(): boolean {
  try {
    if (recargoHacePoco()) return false
    sessionStorage.setItem(CLAVE_RECARGA, String(Date.now()))
  } catch {
    return false // sin sessionStorage no hay cómo evitar un bucle: mejor no recargar
  }
  window.location.reload()
  return true
}

/**
 * ¿El error es de bajar un pedazo del bundle? Pasa con la red cortada o cuando
 * se publicó una versión nueva y el pedazo viejo ya no existe.
 */
export function esErrorDeCarga(error: unknown): boolean {
  const texto = error instanceof Error ? `${error.name} ${error.message}` : String(error)
  return /dynamically imported module|Importing a module script failed|error loading dynamically imported module|ChunkLoadError|Loading chunk|Unable to preload CSS/i.test(texto)
}
