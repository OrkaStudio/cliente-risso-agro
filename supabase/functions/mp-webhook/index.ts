// Edge function: mp-webhook (COB-06, TRO-99; 14/12)
//
// Mercado Pago avisa acá cuando una suscripción cambia (subscription_preapproval)
// y cuando se intenta cada cobro (subscription_authorized_payment). El aviso no
// trae los datos y puede llegar repetido: se guarda, se contesta enseguida y se
// consulta el estado real en la API. La base hace el resto (interno.registrar_*).
//
// Se valida la firma (x-signature) con MP_WEBHOOK_SECRET. Aun si alguien mandara
// un aviso falso, lo único que logra es que se vuelva a leer el estado de
// Mercado Pago: nunca se toma un estado del cuerpo del aviso.
//
// Secretos: MP_ACCESS_TOKEN y MP_WEBHOOK_SECRET. SUPABASE_DB_URL lo pone Supabase.
// En Mercado Pago: Tus integraciones → Webhooks, con esta URL y los dos eventos.

import postgres from 'npm:postgres@3.4.5'
import { API_MP, estadoMp, firmaValida, leerCobro, type CobroMp } from '../_shared/cobro/mercado-pago.ts'

const sql = postgres(Deno.env.get('SUPABASE_DB_URL')!, { prepare: false, max: 1 })

async function leer<T>(ruta: string): Promise<T> {
  const r = await fetch(`${API_MP}${ruta}`, { headers: { authorization: `Bearer ${Deno.env.get('MP_ACCESS_TOKEN')}` } })
  if (!r.ok) throw new Error(`Mercado Pago ${ruta}: ${r.status}`)
  return await r.json() as T
}

async function procesar(tipo: string, id: string): Promise<string> {
  if (tipo === 'subscription_preapproval') {
    const p = await leer<{ id: string; status?: string; external_reference?: string }>(`/preapproval/${encodeURIComponent(id)}`)
    const estado = estadoMp(p.status)
    if (!estado) return `estado desconocido: ${p.status}`
    const empresa = /^[0-9a-f-]{36}$/i.test(p.external_reference ?? '') ? p.external_reference! : null
    const [r] = await sql<{ ok: boolean }[]>`select interno.registrar_estado_preapproval(${p.id}, ${empresa}::uuid, ${estado}) as ok`
    return r?.ok ? `suscripción ${estado}` : 'suscripción de ninguna cuenta'
  }
  if (tipo === 'subscription_authorized_payment') {
    const c = leerCobro(await leer<CobroMp>(`/authorized_payments/${encodeURIComponent(id)}`))
    const [r] = await sql<{ mes: boolean }[]>`
      select interno.registrar_cobro(${c.preapproval}, ${c.cobro}, ${c.payment}, ${c.estado}, ${c.aprobado}, ${c.monto}, ${c.fecha}::timestamptz) as mes`
    return r?.mes ? 'cobro aprobado: un mes más' : `cobro ${c.estado}`
  }
  return 'tipo que no se usa'
}

Deno.serve(async (req) => {
  if (req.method !== 'POST') return new Response('method not allowed', { status: 405 })
  const url = new URL(req.url)
  const cuerpo = await req.json().catch(() => null) as { type?: string; action?: string; data?: { id?: string | number } } | null
  const tipo = cuerpo?.type ?? url.searchParams.get('type') ?? url.searchParams.get('topic') ?? ''
  const id = String(url.searchParams.get('data.id') ?? cuerpo?.data?.id ?? '')
  const requestId = req.headers.get('x-request-id')
  const ok = await firmaValida({
    encabezado: req.headers.get('x-signature'),
    requestId,
    dataId: url.searchParams.get('data.id'),
    secreto: Deno.env.get('MP_WEBHOOK_SECRET') ?? '',
  })

  let fila: number | null = null
  try {
    const [n] = await sql<{ id: number }[]>`insert into interno.mp_notificacion (tipo, recurso_id, request_id, firma_ok, cuerpo)
      values (${tipo}, ${id || null}, ${requestId}, ${ok}, ${cuerpo ? sql.json(cuerpo) : null}) returning id`
    fila = n?.id ?? null
  } catch (e) {
    console.error('mp-webhook: no se guardó el aviso', e instanceof Error ? e.message : e)
  }
  if (!ok) return new Response('firma inválida', { status: 401 })
  if (!id) return new Response('ok')

  // Se contesta enseguida; lo demás sigue en segundo plano (Mercado Pago reintenta si tardamos).
  const tarea = (async () => {
    try {
      const resultado = await procesar(tipo, id)
      if (fila) await sql`update interno.mp_notificacion set procesada_at = now(), error = null where id = ${fila}`
      console.log('mp-webhook', JSON.stringify({ tipo, resultado }))
    } catch (e) {
      const mensaje = e instanceof Error ? e.message : String(e)
      console.error('mp-webhook', tipo, mensaje)
      if (fila) await sql`update interno.mp_notificacion set error = ${mensaje.slice(0, 500)} where id = ${fila}`.catch(() => {})
    }
  })()
  const rt = (globalThis as unknown as { EdgeRuntime?: { waitUntil: (t: Promise<unknown>) => void } }).EdgeRuntime
  if (rt?.waitUntil) rt.waitUntil(tarea)
  else await tarea
  return new Response('ok')
})
