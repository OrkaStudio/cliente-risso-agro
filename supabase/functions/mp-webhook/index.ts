// Edge function: mp-webhook (COB-06, TRO-99; 14/12)
//
// Mercado Pago avisa acá cuando una suscripción cambia (subscription_preapproval),
// cuando se intenta cada cobro (subscription_authorized_payment) y cuando se paga
// el año (payment). Si algo falla lo vuelve a mirar mp-tareas. El aviso no
// trae los datos y puede llegar repetido: se guarda, se contesta enseguida y se
// consulta el estado real en la API. La base hace el resto (interno.registrar_*).
//
// Se valida la firma (x-signature) con MP_WEBHOOK_SECRET. Aun si alguien mandara
// un aviso falso, lo único que logra es que se vuelva a leer el estado de
// Mercado Pago: nunca se toma un estado del cuerpo del aviso.
//
// Secretos: MP_ACCESS_TOKEN y MP_WEBHOOK_SECRET. SUPABASE_DB_URL lo pone Supabase.
// En Mercado Pago: Tus integraciones → Webhooks, con esta URL y los eventos «Planes y suscripciones» y «Pagos».

import { firmaValida } from '../_shared/cobro/mercado-pago.ts'
import { base, procesarAviso } from '../_shared/cobro/mp.ts'

const sql = base()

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
      const resultado = await procesarAviso(sql, Deno.env.get('MP_ACCESS_TOKEN') ?? '', tipo, id)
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
