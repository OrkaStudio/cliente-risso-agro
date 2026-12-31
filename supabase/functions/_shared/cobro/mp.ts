/**
 * Lo que se habla con Mercado Pago y se anota en la base (TASK-083, 24/12). Lo usan el aviso
 * (mp-webhook), la tarea programada (mp-tareas) y las funciones que llama la app.
 * Nunca se toma un estado del aviso: siempre se lee de la API.
 */
import postgres from 'npm:postgres@3.4.5'
import { API_MP, estadoMp, leerCobro, type CobroMp } from './mercado-pago.ts'

let conexion: ReturnType<typeof postgres> | null = null
export const base = () => (conexion ??= postgres(Deno.env.get('SUPABASE_DB_URL')!, { prepare: false, max: 1 }))
type Sql = ReturnType<typeof postgres>

export async function mp<T>(token: string, metodo: 'GET' | 'POST' | 'PUT', ruta: string, cuerpo?: unknown): Promise<T> {
  const r = await fetch(`${API_MP}${ruta}`, {
    method: metodo,
    headers: { authorization: `Bearer ${token}`, 'content-type': 'application/json', ...(metodo === 'POST' ? { 'x-idempotency-key': crypto.randomUUID() } : {}) },
    body: cuerpo ? JSON.stringify(cuerpo) : undefined,
    signal: AbortSignal.timeout(15_000),
  })
  const datos = await r.json().catch(() => null) as (T & { message?: string }) | null
  if (!r.ok || !datos) throw new Error(`Mercado Pago ${metodo} ${ruta.split('?')[0]}: ${r.status} ${datos?.message ?? ''}`.trim())
  return datos
}

type SuscripcionMp = { id: string; status?: string; preapproval_plan_id?: string; payment_method_id?: string | null; card_id?: number | string | null }
type PagoConTarjeta = { payment_method_id?: string | null; payment_type_id?: string | null; card?: { last_four_digits?: string | null } | null }

/** Lee una suscripción y la anota. Si es nueva y ya tiene la tarjeta, pasa a ser la de la cuenta. */
async function anotarSuscripcion(sql: Sql, token: string, id: string): Promise<string> {
  const p = await mp<SuscripcionMp>(token, 'GET', `/preapproval/${encodeURIComponent(id)}`)
  const estado = estadoMp(p.status)
  if (!estado) return `estado desconocido: ${p.status}`
  const [r] = await sql<{ que: string }[]>`select interno.registrar_suscripcion(${p.id}, ${p.preapproval_plan_id ?? null}, ${estado}) as que`
  if (r.que === 'alta' || r.que === 'estado') await anotarTarjeta(sql, p.id, { card: p.card_id != null ? String(p.card_id) : null, marca: p.payment_method_id ?? null })
  return r.que
}

const anotarTarjeta = (sql: Sql, id: string, t: { card?: string | null; marca?: string | null; tipo?: string | null; final?: string | null }) =>
  sql`select interno.anotar_tarjeta(${id}, ${t.card ?? null}, ${t.marca ?? null}, ${t.tipo ?? null}, ${t.final ?? null})`

/** Los últimos números sólo vienen con el cobro. Si no se pueden leer, el cobro queda bien igual. */
async function anotarTarjetaDelCobro(sql: Sql, token: string, id: string, payment: string): Promise<void> {
  try {
    const p = await mp<PagoConTarjeta>(token, 'GET', `/v1/payments/${encodeURIComponent(payment)}`)
    await anotarTarjeta(sql, id, { marca: p.payment_method_id, tipo: p.payment_type_id, final: p.card?.last_four_digits })
  } catch (e) {
    console.error('tarjeta del cobro', e instanceof Error ? e.message : e)
  }
}

/** Un aviso de Mercado Pago. Se puede repetir sin cambiar el resultado. */
export async function procesarAviso(sql: Sql, token: string, tipo: string, id: string): Promise<string> {
  if (tipo === 'subscription_preapproval') {
    const que = await anotarSuscripcion(sql, token, id)
    // Tarjeta nueva: la suscripción vieja se corta ya, para que no cobre dos veces.
    if (que === 'alta') await cancelarLasQueSobran(sql, token)
    return `suscripción: ${que}`
  }
  if (tipo === 'subscription_authorized_payment') {
    const c = leerCobro(await mp<CobroMp>(token, 'GET', `/authorized_payments/${encodeURIComponent(id)}`))
    // El aviso del cobro puede llegar antes que el de la suscripción.
    if (await anotarSuscripcion(sql, token, c.preapproval) === 'ajena') return 'cobro ajeno'
    const [r] = await sql<{ mes: boolean }[]>`
      select interno.registrar_cobro(${c.preapproval}, ${c.cobro}, ${c.payment}, ${c.estado}, ${c.aprobado}, ${c.monto}, ${c.fecha}::timestamptz) as mes`
    if (c.payment) await anotarTarjetaDelCobro(sql, token, c.preapproval, c.payment)
    return r.mes ? 'cobro aprobado: un mes más' : `cobro ${c.estado}`
  }
  if (tipo === 'payment') {
    const p = await mp<{ id: number | string; status?: string; external_reference?: string | null; transaction_amount?: number }>(token, 'GET', `/v1/payments/${encodeURIComponent(id)}`)
    // Los cobros del mes también avisan por acá: ésos ya entran por el de arriba.
    if (!/^[0-9a-f-]{36}$/i.test(p.external_reference ?? '')) return 'pago ajeno'
    const [r] = await sql<{ que: string }[]>`select interno.registrar_pago_del_anio(${p.external_reference!}::uuid, ${String(p.id)}, ${p.status ?? ''}, ${p.transaction_amount ?? 0}) as que`
    if (r.que === 'año pago') await cancelarLasQueSobran(sql, token)
    return `pago del año: ${r.que}`
  }
  return 'tipo que no se usa'
}

/** Corta una suscripción y lo anota. Si ya estaba cortada, también sale bien. */
export async function cancelar(sql: Sql, token: string, id: string): Promise<void> {
  const ruta = `/preapproval/${encodeURIComponent(id)}`
  try {
    await mp(token, 'PUT', ruta, { status: 'cancelled' })
  } catch (e) {
    if ((await mp<SuscripcionMp>(token, 'GET', ruta)).status !== 'cancelled') throw e
  }
  await sql`select interno.registrar_suscripcion(${id}, null, 'cancelled')`
}

/** Hace algo con cada una; si una falla, sigue con las otras y queda para la próxima corrida. */
async function cadaUna<T>(que: string, filas: readonly T[], hacer: (f: T) => Promise<unknown>): Promise<number> {
  let n = 0
  for (const f of filas) {
    try { await hacer(f); n++ } catch (e) { console.error(que, e instanceof Error ? e.message : e) }
  }
  return n
}

export const cancelarLasQueSobran = async (sql: Sql, token: string) =>
  cadaUna('cancelar', await sql<{ mp_preapproval_id: string }[]>`select mp_preapproval_id from interno.suscripciones_a_cancelar()`, (f) => cancelar(sql, token, f.mp_preapproval_id))

/** El monto en pesos del próximo mes, 3 días antes: después no se mueve, porque es el que se le avisa. */
export const fijarMontos = async (sql: Sql, token: string) =>
  cadaUna('fijar monto', await sql<{ mp_preapproval_id: string; monto: string; vence: string }[]>`select mp_preapproval_id, monto, vence::text as vence from interno.montos_a_fijar()`, async (f) => {
    await mp(token, 'PUT', `/preapproval/${encodeURIComponent(f.mp_preapproval_id)}`, { auto_recurring: { transaction_amount: Number(f.monto) } })
    // La fecha viaja como texto: un Date de JavaScript pierde los microsegundos y no coincidiría.
    await sql`select interno.fijar_monto(${f.mp_preapproval_id}, ${f.monto}, ${f.vence}::text::timestamptz)`
  })

export const cerrarLinksViejos = async (sql: Sql, token: string) =>
  cadaUna('cerrar link', await sql<{ id: string }[]>`select id from interno.planes_mp_a_cerrar()`, async (f) => {
    await mp(token, 'PUT', `/preapproval_plan/${encodeURIComponent(f.id)}`, { status: 'cancelled' })
    await sql`select interno.cerrar_plan_mp(${f.id})`
  })

export const reintentarAvisos = async (sql: Sql, token: string) =>
  cadaUna('reintentar aviso', await sql<{ id: string; tipo: string; recurso_id: string }[]>`select * from interno.mp_avisos_a_reintentar()`, async (f) => {
    await procesarAviso(sql, token, f.tipo, f.recurso_id)
    await sql`update interno.mp_notificacion set procesada_at = now(), error = null where id = ${f.id}`
  })
