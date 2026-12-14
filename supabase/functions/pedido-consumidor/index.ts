// Edge function: pedido-consumidor (COB-12, TRO-105)
//
// Los botones de arrepentimiento y de baja que pide la Disposición 954/2025: se usan sin
// iniciar sesión, desde la entrada de la app o desde troppero.com. Guarda el pedido en
// interno.pedido_consumidor y devuelve el número de trámite, que la pantalla muestra en el
// momento. Orka confirma por WhatsApp con ese celular que es el dueño y lo procesa a mano.
//
// Público y sin JWT. Barreras: sólo los orígenes de la app y la landing (más
// PEDIDO_CONSUMIDOR_ORIGENES_EXTRA, separados por coma, para pruebas), cuerpo chico,
// datos validados y un tope por conexión. La IP no se guarda.

import postgres from 'npm:postgres@3.4.5'
import { leerPedido, origenesPermitidos } from '../_shared/cobro/consumidor.ts'

const ORIGENES = origenesPermitidos(Deno.env.get('PEDIDO_CONSUMIDOR_ORIGENES_EXTRA'))

// Tope simple por IP dentro de esta instancia.
const VENTANA_MS = 10 * 60_000
const TOPE = 5
const vistos = new Map<string, { desde: number; n: number }>()
function pasado(ip: string): boolean {
  const ahora = Date.now()
  const v = vistos.get(ip)
  if (!v || ahora - v.desde > VENTANA_MS) {
    vistos.set(ip, { desde: ahora, n: 1 })
    if (vistos.size > 5000) vistos.clear()
    return false
  }
  v.n++
  return v.n > TOPE
}

const sql = postgres(Deno.env.get('SUPABASE_DB_URL')!, { prepare: false, max: 1 })

const json = (cuerpo: unknown, status: number, cors: Record<string, string>) =>
  new Response(JSON.stringify(cuerpo), { status, headers: { ...cors, 'Content-Type': 'application/json' } })

Deno.serve(async (req) => {
  const origen = req.headers.get('origin') ?? ''
  const cors: Record<string, string> = ORIGENES.has(origen)
    ? { 'Access-Control-Allow-Origin': origen, Vary: 'Origin' }
    : {}
  if (req.method === 'OPTIONS') {
    return new Response(null, {
      status: 204,
      headers: { ...cors, 'Access-Control-Allow-Methods': 'POST', 'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type, x-troppero-cuenta' },
    })
  }
  if (req.method !== 'POST' || !ORIGENES.has(origen)) return new Response(null, { status: 403 })

  const ip = (req.headers.get('x-forwarded-for') ?? '').split(',')[0].trim()
  if (ip && pasado(ip)) return json({ error: 'Probá de nuevo en unos minutos.' }, 429, cors)

  const cuerpo = await req.text()
  if (cuerpo.length > 2000) return json({ error: 'El pedido es muy largo.' }, 413, cors)
  let d: unknown
  try {
    d = JSON.parse(cuerpo)
  } catch {
    return json({ error: 'No se pudo leer el pedido.' }, 400, cors)
  }
  const p = leerPedido(d)
  if (!p) return json({ error: 'Revisá el celular: tiene que ser uno de Argentina.' }, 400, cors)

  try {
    const [fila] = await sql`
      select interno.registrar_pedido_consumidor(${p.tipo}, ${p.celular}, ${p.nombre}, ${p.detalle}) as tramite`
    return json({ tramite: Number(fila.tramite) }, 200, cors)
  } catch (err) {
    console.error('[pedido-consumidor]', err)
    return json({ error: 'No pudimos guardar el pedido. Escribinos a francisco@troppero.com.' }, 500, cors)
  }
})
