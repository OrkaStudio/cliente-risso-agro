/**
 * El dólar blue (venta) del cobro: el mismo que muestra la barra de mercado
 * (dolarapi). Lo guarda el servidor; la app nunca dice a cuánto se cobra.
 */

export const URL_BLUE = 'https://dolarapi.com/v1/dolares/blue'

/** El precio de venta, o null si la respuesta no sirve. */
export function leerBlue(cuerpo: unknown): number | null {
  const venta = (cuerpo as { venta?: unknown } | null)?.venta
  return typeof venta === 'number' && Number.isFinite(venta) && venta > 0 ? venta : null
}

// La de postgres.js; los parámetros van sueltos para que la prueba pase una de mentira.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Sql = (t: TemplateStringsArray, ...v: any[]) => PromiseLike<any>

/**
 * Deja guardada una cotización de la última hora. Si dolarapi no contesta, sigue
 * valiendo la anterior: la base la da por vieja a los 3 días y ahí no se cobra.
 */
export async function asegurarCotizacion(sql: Sql, pedir: typeof fetch = fetch): Promise<void> {
  const [r] = await sql`select exists (select 1 from interno.cotizacion where tomada_at > now() - interval '1 hour') as reciente`
  if (r?.reciente) return
  try {
    const res = await pedir(URL_BLUE, { signal: AbortSignal.timeout(5000) })
    const venta = res.ok ? leerBlue(await res.json()) : null
    if (venta) await sql`select interno.guardar_cotizacion(${venta}, 'dolarapi:blue:venta')`
    else console.error('cotizacion: dolarapi no dio un precio', res.status)
  } catch (e) {
    console.error('cotizacion: dolarapi no contestó', e instanceof Error ? e.message : String(e))
  }
}
