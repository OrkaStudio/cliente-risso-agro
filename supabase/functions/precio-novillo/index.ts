// Edge function: precio-novillo
//
// Trae el precio promedio del NOVILLO del Mercado Agroganadero de Cañuelas
// (la referencia del país) para que nadie tenga que escribirlo: alimenta el
// ticker y el alquiler pactado en kilos. La tabla diaria "Precios por
// Categoría" responde a un POST simple sin login; la página no manda CORS,
// por eso pasa por acá y no por el navegador.
//
// GET ?fecha=YYYY-MM-DD (opcional; default: hoy, y si no hubo remate busca
// hacia atrás hasta 7 días — fin de semana y feriados). Un remate con menos de
// 300 novillos no cuenta (la regla del INMAG de Cañuelas): se sigue buscando.
// Respuesta: { valor, fecha, fuente, categorias: [{nombre, promedio, cabezas}] }
// valor = promedio general de NOVILLOS ($/kg vivo), la fila de total de Cañuelas.
// El lector vive en _shared/precios/canuelas.ts, con sus pruebas (EXT-01).
//
// Cache: se guarda en memoria del worker por fecha; el cliente además la
// cachea 12 h. Con JWT: es un dato público, pero no es un endpoint abierto.

import { gordoDelRemate, leerCotizaciones, type Categoria, type CotizacionCanuelas } from '../_shared/precios/canuelas.ts'

const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'GET, OPTIONS',
}
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors, 'Content-Type': 'application/json' } })

const URL_CANUELAS = 'https://www.mercadoagroganadero.com.ar/dll/hacienda1.dll/haciinfo000502'
const FUENTE = 'Mercado Agroganadero de Cañuelas'

type Resultado = { valor: number; fecha: string; fuente: string; categorias: Categoria[] }

type Remate = { fecha: string; fuente: string; cotizaciones: CotizacionCanuelas[] }
type Dia = { novillo: Resultado | null; remate: Remate | null }
const cache = new Map<string, { dia: Dia; vence: number }>()

function ddmmaaaa(iso: string): string {
  const [y, m, d] = iso.split('-')
  return `${d}/${m}/${y}`
}
function restarDias(iso: string, n: number): string {
  const d = new Date(`${iso}T12:00:00Z`)
  d.setUTCDate(d.getUTCDate() - n)
  return d.toISOString().slice(0, 10)
}
async function traer(fecha: string): Promise<Dia> {
  const entrada = cache.get(fecha)
  if (entrada && entrada.vence > Date.now()) return entrada.dia
  const body = new URLSearchParams({
    ID: '', CP: '', FLASH: '', USUARIO: 'SIN IDENTIFICAR', OPCIONMENU: '', OPCIONSUBMENU: '',
    txtFechaIni: ddmmaaaa(fecha), txtFechaFin: ddmmaaaa(fecha),
  })
  const res = await fetch(URL_CANUELAS, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded', 'User-Agent': 'Mozilla/5.0 (risso-agro)' },
    body,
  })
  if (!res.ok) throw new Error(`Cañuelas ${res.status}`)
  const html = new TextDecoder('latin1').decode(await res.arrayBuffer())
  const n = gordoDelRemate(html)
  const cotizaciones = leerCotizaciones(html)
  const dia = {
    novillo: n ? { valor: n.valor, fecha, fuente: FUENTE, categorias: n.categorias } : null,
    remate: cotizaciones.length ? { fecha, fuente: FUENTE, cotizaciones } : null,
  }
  // Si la consulta fue antes de que se publicara el remate, volvemos a mirar en 15 minutos.
  cache.set(fecha, { dia, vence: Date.now() + 15 * 60 * 1000 })
  return dia
}

async function buscarMercado(pedida: string) {
  let novillo: Resultado | null = null
  let remate: Remate | null = null
  let anterior: Remate | null = null
  try {
    for (let i = 0; i < 7; i++) {
      const dia = await traer(restarDias(pedida, i))
      novillo ??= dia.novillo
      if (dia.remate) {
        if (!remate) remate = dia.remate
        else anterior ??= dia.remate
      }
      if (novillo && anterior) break
    }
  } catch (error) {
    if (!remate && !novillo) throw error
  }
  return { novillo, remate, anterior }
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors })
  if (req.method !== 'GET') return json({ error: 'GET' }, 405)
  const url = new URL(req.url)
  const hoy = new Date().toISOString().slice(0, 10)
  const pedida = url.searchParams.get('fecha') ?? hoy
  try {
    if (url.searchParams.get('vista') === 'mercado') return json(await buscarMercado(pedida))
    // Sin remate ese día (fin de semana, feriado): el último disponible.
    for (let i = 0; i < 7; i++) {
      const fecha = restarDias(pedida, i)
      const { novillo } = await traer(fecha)
      if (novillo) return json(novillo)
    }
    return json({ error: 'Sin precios en los últimos 7 días' }, 404)
  } catch (e) {
    return json({ error: e instanceof Error ? e.message : 'error' }, 502)
  }
})
