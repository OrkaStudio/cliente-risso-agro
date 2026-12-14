import { initWasm, Resvg } from 'npm:@resvg/resvg-wasm@2.6.2'
import { svgCroquis } from '../_shared/wa/mapa-svg.ts'
import type { MapaCampo } from '../_shared/wa/mapa.ts'

// El mapa de WhatsApp es el croquis de la app (TASK-077, 30/11): los potreros dibujados sobre
// pasto, sin satélite. Antes se bajaba la foto de Esri en cada pedido: tardaba de 3 a 13 s,
// fallaba en campos chicos (500 del proveedor), cuatro mapas en un turno agotaron la CPU de Edge
// el 26/11 y el uso sin clave no tenía licencia comercial. El croquis se dibuja en milisegundos
// con datos propios. El satélite queda en la app, para dibujar el campo.

let init: Promise<void> | null = null
let fuentes: Uint8Array[] = []
async function preparar() {
  if (!init) init = (async () => {
    const leer = (n: string) => Deno.readFile(new URL(`./mapa-assets/${n}`, import.meta.url))
    // Pesos fijos: resvg no maneja tipografías variables (una Inter variable sale siempre en su peso por defecto).
    const [wasm, ...f] = await Promise.all(['resvg.wasm', 'Archivo-800.ttf', 'Inter-400.ttf', 'Inter-500.ttf', 'Inter-600.ttf', 'BarlowCondensed-700.ttf'].map(leer))
    fuentes = f
    await initWasm(wasm)
  })().catch(e => { init = null; throw e })
  await init
}

type Imagen = { bytes: Uint8Array; dibujados: number; faltantes: string[]; satelital: false }
// Un mismo dibujo (mismos potreros, cabezas y avisos) no se vuelve a renderizar dentro del proceso.
const cache = new Map<string, { imagen: Imagen; vence: number }>()

/** PNG privado del croquis. `fetcher` queda por compatibilidad: el croquis no sale a la red. */
// eslint-disable-next-line @typescript-eslint/no-unused-vars -- `_fetcher` queda en la firma por compatibilidad
export async function imagenMapa(datos: MapaCampo, _fecha: string, _fetcher: typeof fetch = fetch, focoId?: string): Promise<Imagen | null> {
  const modelo = svgCroquis(datos, focoId, _fecha)
  if (!modelo) return null
  const hash = [...new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(modelo.svg)))].map(v => v.toString(16).padStart(2, '0')).join('')
  const guardada = cache.get(hash)
  if (guardada && guardada.vence > Date.now()) return guardada.imagen
  await preparar()
  const render = new Resvg(modelo.svg, { font: { fontBuffers: fuentes, defaultFontFamily: 'Inter', loadSystemFonts: false } })
  let bytes: Uint8Array
  try { const image = render.render(); try { bytes = image.asPng() } finally { image.free() } } finally { render.free() }
  if (bytes.length > 5 * 1024 * 1024) throw new Error('La imagen supera el límite de WhatsApp')
  if (cache.size >= 16) cache.delete(cache.keys().next().value!)
  const imagen: Imagen = { bytes, dibujados: modelo.dibujados, faltantes: modelo.faltantes, satelital: false }
  cache.set(hash, { imagen, vence: Date.now() + 10 * 60 * 1000 })
  return imagen
}
