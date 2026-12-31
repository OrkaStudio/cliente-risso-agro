/**
 * El cobro por Mercado Pago de punta a punta (TASK-083, 24/12): las funciones reales, la base real y
 * un Mercado Pago de mentira. Correr SOBRE UNA COPIA que se llame cobro_…:
 *   SUPABASE_DB_URL=postgres://…/cobro_mp deno run --no-config --no-lock --node-modules-dir=none -A supabase/tests/mp/mercado-pago.integration.ts
 */
import { cargar, MercadoPagoFalso, pedidoDeAviso, type Aviso } from './mercado-pago-falso.ts'

if (!/\/cobro_[a-z0-9]+$/.test(Deno.env.get('SUPABASE_DB_URL') ?? '')) throw new Error('Sólo sobre una copia que se llame cobro_…')
const T = 'token-de-prueba-largo-0123456789abcdef'
for (const [k, v] of Object.entries({ MP_ACCESS_TOKEN: 'x', MP_WEBHOOK_SECRET: 'secreto', MP_TAREAS_JOB_TOKEN: T, APP_URL: 'https://app.troppero.com', SUPABASE_URL: 'http://simulado', SUPABASE_ANON_KEY: 'x',
  SUPABASE_SERVICE_ROLE_KEY: 'x', WA_AVISOS_COBRO_JOB_TOKEN: T, WA_AVISOS_COBRO_ENABLED: 'true', WA_COMPROBANTES_JOB_TOKEN: T, WA_EQUIPO_PAGOS: 'Lau:5491100000011', WA_APP_SECRET: 's', WA_TOKEN: 't', WA_ACCESS_TOKEN: 't', WA_PHONE_NUMBER_ID: '1' })) Deno.env.set(k, v)

const mp = new MercadoPagoFalso('http://mp')
const U = 'd9e00000-0000-0000-0000-0000000000aa', E = 'e9e00000-0000-0000-0000-0000000000aa', DUENO = '5491100000012', LAU = '5491100000011'
let dolar = 1690, n = 0
// eslint-disable-next-line @typescript-eslint/no-explicit-any -- lo que contesta Mercado Pago
let salidas: { to: string; m: any }[] = []
globalThis.fetch = (async (u: string | URL | Request, i: RequestInit = {}) => {
  const url = String(u instanceof Request ? u.url : u)
  if (url.startsWith('https://api.mercadopago.com')) return mp.api(i.method ?? 'GET', new URL(url).pathname, i.body ? JSON.parse(String(i.body)) : null)
  if (url.endsWith('/auth/v1/user')) return new Headers(i.headers).get('authorization') === 'Bearer sesion' ? Response.json({ id: U }) : new Response('no', { status: 401 })
  if (url.includes('dolarapi.com')) return Response.json({ venta: dolar })
  if (url.includes('graph.facebook.com') && url.endsWith('/messages')) {
    const m = JSON.parse(String(i.body)); salidas.push({ to: m.to, m }); return Response.json({ messages: [{ id: `o${++n}-${crypto.randomUUID()}` }] })
  }
  throw new Error(`fetch inesperado ${url}`)
}) as typeof fetch

const f = await cargar(['mp-suscribir', 'mp-pagar-anio', 'mp-cancelar', 'mp-webhook', 'mp-tareas', 'wa-avisos-cobro', 'wa-comprobantes'] as const)
const { sql } = await import('../../functions/wa-webhook/db.ts')

let mal = 0
const ver = (que: string, x: boolean, extra?: unknown) => { console.log(x ? 'ok  ' : 'MAL ', que, x ? '' : JSON.stringify(extra ?? '')); if (!x) mal++ }
const app = async (cual: 'mp-suscribir' | 'mp-pagar-anio' | 'mp-cancelar', cuerpo = {}, sesion = 'sesion') => {
  const r = await f[cual](new Request('http://x/', { method: 'POST', body: JSON.stringify(cuerpo), headers: { authorization: `Bearer ${sesion}` } }))
  return { status: r.status, ...(await r.json()) as { url?: string; error?: string; ok?: boolean } }
}
const job = async (cual: 'mp-tareas' | 'wa-avisos-cobro' | 'wa-comprobantes') => { salidas = []; return await (await f[cual](new Request('http://x/', { method: 'POST', headers: { authorization: `Bearer ${T}` } }))).json() }
const avisa = async (a: Aviso[]) => { for (const x of a) { const r = await f['mp-webhook'](await pedidoDeAviso(x, 'secreto')); if (r.status !== 200) throw new Error(`webhook ${r.status}`) } }
const tarjeta = async () => (await sql<{ t: string }[]>`select concat_ws('/', coalesce(tarjeta_marca, ''), coalesce(tarjeta_tipo, ''), coalesce(tarjeta_final, '')) as t from suscripcion where empresa_id=${E}`)[0].t
const idDe = (url?: string) => new URL(url!).searchParams.values().next().value as string
const cta = async () => (await sql`select s.*, interno.estado_de_cuenta(empresa_id) as estado from suscripcion s where empresa_id=${E}`)[0]
const dicho = (to: string) => salidas.filter((s) => s.to === to).map((s) => s.m.interactive?.body?.text ?? s.m.text?.body ?? '').join('\n')
const cotizar = async (v: number) => { dolar = v; await sql`update interno.cotizacion set tomada_at = tomada_at - interval '2 hours'` }

// La base puede traer cuentas de la copia: que ninguna otra entre en las tareas.
await sql`update suscripcion set exenta = true`
await sql`delete from interno.cotizacion`
await sql`insert into auth.users (id, instance_id, phone, aud, role, created_at, updated_at, raw_app_meta_data, raw_user_meta_data, confirmation_token, recovery_token, email_change_token_new, email_change)
  values (${U}, '00000000-0000-0000-0000-000000000000', ${DUENO}, 'authenticated', 'authenticated', now(), now(), '{}', '{"nombre":"Ana"}', '', '', '', '')`
await sql`insert into empresa (id, nombre) values (${E}, ${'Establecimiento Agropecuario Ganadero Los Tres Hermanos de Prueba'})`
await sql`insert into miembro_empresa (empresa_id, user_id, rol) values (${E}, ${U}, 'dueno')`
await sql`insert into wa_vinculo (telefono, user_id, empresa_id, activo) values (${DUENO}, ${U}, ${E}, true)`
for (const t of [DUENO, LAU]) await sql`insert into wa_mensaje (wamid, direccion, telefono, tipo, cuerpo) values (${'v' + t}, 'entrante', ${t}, 'text', '{}')`
await sql`update suscripcion set prueba_hasta = now() + interval '20 days' where empresa_id=${E}`

// ── Por mes, durante la prueba ──
ver('sin sesión no pasa', (await app('mp-suscribir', {}, 'otra')).status === 401)
let r = await app('mp-suscribir')
ver('el link sale sin pedir el mail y con un nombre de cuenta larguísimo', !!r.url, r)
const viejo = idDe(r.url), plan = mp.planes.get(viejo)
ver('no cobra hasta que termina la prueba', plan?.auto_recurring.free_trial?.frequency === 20 && !('payer_email' in plan), plan)
ver('abrir el link no cambia la cuenta', (await cta()).mp_preapproval_id === null)
const falso = await pedidoDeAviso({ tipo: 'payment', id: '1' }, 'otra-clave')
ver('un aviso sin nuestra firma se rechaza', (await f['mp-webhook'](falso)).status === 401)
const s1 = mp.ponerTarjeta(viejo)
await avisa(s1.avisos); await avisa(s1.avisos)
ver('puso la tarjeta: suscripción activa', (await cta()).mp_preapproval_id === s1.suscripcion && (await cta()).mp_estado === 'authorized')
ver('ya se sabe la marca de la tarjeta, no los números', (await tarjeta()) === 'debvisa//', await tarjeta())
ver('todavía no es fundador', (await cta()).fundador_numero === null)
ver('no se suscribe dos veces', (await app('mp-suscribir')).status === 409)

// ── Cambia la tarjeta ──
r = await app('mp-suscribir', { cambiarTarjeta: true })
ver('pedir el cambio no corta la de ahora', mp.suscripciones.get(s1.suscripcion).status === 'authorized')
const s2 = mp.ponerTarjeta(idDe(r.url)); await avisa(s2.avisos)
ver('la nueva queda y la vieja se corta', (await cta()).mp_preapproval_id === s2.suscripcion && mp.suscripciones.get(s1.suscripcion).status === 'cancelled')
await avisa([{ tipo: 'subscription_preapproval', id: s1.suscripcion }])
ver('el aviso de la vieja no toca la nueva', (await cta()).mp_preapproval_id === s2.suscripcion && (await cta()).mp_estado === 'authorized')

// ── Tres días antes ──
await sql`update suscripcion set prueba_hasta = now() + interval '2 days 20 hours' where empresa_id=${E}`
await cotizar(1800)
let t = await job('mp-tareas')
ver('la tarea fija el monto con el dólar de ese día', t.fijados === 1 && mp.suscripciones.get(s2.suscripcion).auto_recurring.transaction_amount === Number((await cta()).monto), t)
const fijo = Number((await cta()).monto)
await job('wa-avisos-cobro')
ver('y avisa el mismo monto', dicho(DUENO).includes(`$${fijo.toLocaleString('es-AR')}`) && dicho(DUENO).includes('te cobramos'), dicho(DUENO))
await cotizar(2500)
t = await job('mp-tareas'); await job('wa-avisos-cobro')
ver('aunque suba el dólar no se mueve ni avisa de nuevo', t.fijados === 0 && Number((await cta()).monto) === fijo && !dicho(DUENO))

// ── El cobro ──
await sql`update suscripcion set prueba_hasta = now() - interval '1 hour' where empresa_id=${E}`
const c1 = mp.cobrar(s2.suscripcion, false); await avisa(c1.avisos)
ver('no salió: la cuenta sigue, con el pago pendiente', (await cta()).estado === 'pago_pendiente')
await job('wa-avisos-cobro')
ver('le avisa que no salió', dicho(DUENO).includes('No pudimos cobrar'), dicho(DUENO))
await avisa(mp.cobrar(s2.suscripcion, true, c1.cobro).avisos)
let c = await cta()
ver('entró en el reintento: al día y fundador', c.estado === 'al_dia' && c.fundador_numero !== null && c.metodo === 'mp_auto')
ver('con el cobro se saben los últimos cuatro', (await tarjeta()) === 'debvisa/debit_card/4521', await tarjeta())
Object.assign(mp.suscripciones.get(s2.suscripcion), { card_id: 7, payment_method_id: 'master' })
await avisa([{ tipo: 'subscription_preapproval', id: s2.suscripcion }])
ver('si la cambia desde Mercado Pago, los números viejos se borran', (await tarjeta()) === 'master//', await tarjeta())
await avisa(mp.cobros.has(c1.cobro) ? [{ tipo: 'subscription_authorized_payment', id: c1.cobro }] : [])
ver('el aviso repetido no suma otro mes', (await cta()).pagado_hasta.getTime() === c.pagado_hasta.getTime())
await job('wa-avisos-cobro')
ver('«Entró tu pago»', dicho(DUENO).includes('Entró tu pago') && dicho(DUENO).includes(fijo.toLocaleString('es-AR')), dicho(DUENO))

// ── Usó el link dos días después: el primer cobro se corre, no es una deuda ──
const foto = await cta()
await sql`update interno.mp_plan set creado_at = usado_at - interval '47 hours' where empresa_id=${E}`
await sql`update pago set mp_preapproval_id = 'otra' where empresa_id=${E}`
await sql`update suscripcion set pagado_hasta = now() - interval '60 hours', mp_preapproval_at = now() - interval '9 days' where empresa_id=${E}`
ver('con el link usado tarde no dice que falló el cobro', (await cta()).estado === 'al_dia', (await cta()).estado)
// Se corrió 47 horas: la gracia también. Avisa que no salió y se pausa a los 5 días de ese cobro, no antes.
for (const [horas, estado, que] of [[108, 'pago_pendiente', 'pero no espera para siempre'], [160, 'pago_pendiente', 'y tiene los cinco días desde ese cobro'], [168, 'pausada', 'después se pausa']] as const) {
  await sql`update suscripcion set pagado_hasta = now() - make_interval(hours => ${horas}) where empresa_id=${E}`
  ver(que, (await cta()).estado === estado, (await cta()).estado)
}
await sql`update pago set mp_preapproval_id = ${s2.suscripcion} where empresa_id=${E}`
await sql`update suscripcion set pagado_hasta = ${foto.pagado_hasta}, mp_preapproval_at = ${foto.mp_preapproval_at} where empresa_id=${E}`

// ── Se cae Mercado Pago ──
const s3 = mp.suscripciones.get(s2.suscripcion)
s3.status = 'paused'; mp.caido = true
await avisa([{ tipo: 'subscription_preapproval', id: s2.suscripcion }])
ver('con Mercado Pago caído no se pierde el aviso', (await cta()).mp_estado === 'authorized')
ver('y la app dice que no salió', (await app('mp-pagar-anio')).status === 500)
mp.caido = false
await sql`update interno.mp_notificacion set recibida_at = now() - interval '5 minutes' where procesada_at is null and firma_ok`
t = await job('mp-tareas')
ver('la tarea lo vuelve a mirar', t.reintentados === 1 && (await cta()).mp_estado === 'paused', t)
s3.status = 'authorized'; await avisa([{ tipo: 'subscription_preapproval', id: s2.suscripcion }])

// ── Se pasa al año ──
r = await app('mp-pagar-anio')
const pref = idDe(r.url)
await avisa(mp.pagarAnio(pref, 'rejected').avisos)
ver('el año rechazado no cambia nada', (await cta()).metodo === 'mp_auto')
const antes = (await cta()).pagado_hasta as Date, a = mp.pagarAnio(pref); await avisa(a.avisos); await avisa(a.avisos)
c = await cta()
ver('el año pago suma un año a lo que ya tenía, una vez', c.metodo === 'manual' && Math.round((c.pagado_hasta - antes.getTime()) / 86_400_000) >= 365 && Math.round((c.pagado_hasta - antes.getTime()) / 86_400_000) <= 366, [antes, c.pagado_hasta])
ver('y la del mes queda cortada', mp.suscripciones.get(s2.suscripcion).status === 'cancelled' && c.mp_estado === 'cancelled')
mp.pagos.get(a.pago).status = 'refunded'; await avisa(a.avisos)
await job('wa-comprobantes')
ver('una devolución le llega al equipo', dicho(LAU).includes('Plata para revisar') && !dicho(DUENO), dicho(LAU))
await job('wa-comprobantes')
ver('una sola vez', !dicho(LAU))

// ── Vuelve por mes después de la pausa ──
await sql`update suscripcion set pagado_hasta = now() - interval '30 days' where empresa_id=${E}`
await sql`update pago set aprobado_at = aprobado_at - interval '400 days' where empresa_id=${E}`
ver('en pausa', (await cta()).estado === 'pausada')
r = await app('mp-suscribir')
ver('sin días gratis: cobra en el momento', !mp.planes.get(idDe(r.url)).auto_recurring.free_trial)
const s4 = mp.ponerTarjeta(idDe(r.url)); await avisa([...s4.avisos].reverse())
c = await cta()
ver('vuelve aunque el cobro avise antes que la suscripción', c.estado === 'al_dia' && c.metodo === 'mp_auto' && c.mp_preapproval_id === s4.suscripcion, c)

// ── Links viejos y dejar de pagar ──
r = await app('mp-suscribir', { cambiarTarjeta: true })
await sql`update interno.mp_plan set creado_at = now() - interval '3 days' where id = ${idDe(r.url)}`
t = await job('mp-tareas')
ver('un link que nadie usó se cierra', t.cerrados >= 1 && mp.planes.get(idDe(r.url)).status === 'cancelled', t)
ver('deja de pagar', (await app('mp-cancelar')).ok === true && mp.suscripciones.get(s4.suscripcion).status === 'cancelled')
c = await cta()
ver('y sigue hasta el final de lo pago', c.estado === 'al_dia' && c.mp_estado === 'cancelled')
ver('todos los avisos quedaron procesados', (await sql`select count(*)::int as n from interno.mp_notificacion where firma_ok and procesada_at is null and recibida_at > now() - interval '1 hour'`)[0].n === 0)

console.log(mal ? `${mal} MAL` : 'TODO OK')
Deno.exit(mal ? 1 : 0)
