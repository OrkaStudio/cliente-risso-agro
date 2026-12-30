/**
 * El pago entero en la app local, con un Mercado Pago de mentira (24/12, TASK-083).
 * Atiende las funciones reales del cobro y su pantalla de pago simulada; todo lo demás lo pasa a la
 * base local. No mueve plata ni sale a Mercado Pago. Sólo funciona contra la base local.
 *
 *   pnpm pagos:local                                                       (este servidor)
 *   VITE_SUPABASE_URL=http://127.0.0.1:54399 pnpm vite --mode localdb --port 5199   (la app)
 *
 * Entrar con el celular 2240 00-0009 y la contraseña de cuenta-de-prueba.sql (sólo existe en local).
 *
 * http://127.0.0.1:54399/mp  → el panel: cobrar el mes, rechazarlo y adelantar los días.
 */
import { cargar, MercadoPagoFalso, pedidoDeAviso, type Aviso } from './mercado-pago-falso.ts'

const PUERTO = 54399, BASE = 'http://127.0.0.1:54321', AQUI = `http://127.0.0.1:${PUERTO}`, APP = Deno.env.get('APP_URL') ?? 'http://localhost:5199'
/** La de cuenta-de-prueba.sql: el panel no mueve fechas de ninguna otra. */
const CUENTA = '9a905000-0000-4000-8000-0000000000e9'
const SECRETO = 'firma-local', TAREAS = 'tareas-locales-0123456789abcdef0123'
const env = await Deno.readTextFile(new URL('../../../.env.localdb.local', import.meta.url))
Deno.env.set('SUPABASE_DB_URL', 'postgres://postgres:postgres@127.0.0.1:54322/postgres')
for (const [k, v] of Object.entries({ APP_URL: APP, SUPABASE_URL: BASE, SUPABASE_ANON_KEY: env.match(/^VITE_SUPABASE_PUBLISHABLE_KEY=(.+)$/m)?.[1].trim() ?? '', MP_ACCESS_TOKEN: 'simulado', MP_WEBHOOK_SECRET: SECRETO, MP_TAREAS_JOB_TOKEN: TAREAS })) Deno.env.set(k, v)

const mp = new MercadoPagoFalso(`${AQUI}/mp`)
// Lo simulado sobrevive a reiniciar el servidor: la base se acuerda de las suscripciones.
const GUARDADO = `${Deno.env.get('TMPDIR') ?? '/tmp'}/troppero-mercado-pago-local.json`
const MAPAS = ['planes', 'suscripciones', 'cobros', 'preferencias', 'pagos'] as const
try { const g = JSON.parse(await Deno.readTextFile(GUARDADO)); for (const m of MAPAS) for (const [k, v] of g[m]) mp[m].set(k, v) } catch { /* la primera vez no hay nada */ }
const guardar = () => Deno.writeTextFile(GUARDADO, JSON.stringify(Object.fromEntries(MAPAS.map((m) => [m, [...mp[m]]]))))

const fetchReal = globalThis.fetch
globalThis.fetch = (async (u: string | URL | Request, i: RequestInit = {}) => {
  const url = String(u instanceof Request ? u.url : u)
  if (!url.startsWith('https://api.mercadopago.com')) return fetchReal(u, i)
  const r = mp.api(i.method ?? 'GET', new URL(url).pathname, i.body ? JSON.parse(String(i.body)) : null)
  await guardar()
  return r
}) as typeof fetch

const f = await cargar(['mp-suscribir', 'mp-pagar-anio', 'mp-cancelar', 'mp-webhook', 'mp-tareas'] as const)
const { base } = await import('../../functions/_shared/cobro/mp.ts')
const sql = base()
await sql.unsafe(await Deno.readTextFile(new URL('./cuenta-de-prueba.sql', import.meta.url)))
/** Mercado Pago avisa un rato después: en la app se ve «Estamos confirmando». */
const avisar = async (avisos: Aviso[], espera = 0) => {
  await guardar()
  const mandar = async () => { for (const a of avisos) await f['mp-webhook'](await pedidoDeAviso(a, SECRETO)) }
  if (espera) setTimeout(() => void mandar(), espera); else await mandar()
}

const pesos = (n: number) => `$${Math.round(n).toLocaleString('es-AR')}`
const seguro = (s: unknown) => String(s ?? '').replace(/[&<>"]/g, (c) => `&#${c.charCodeAt(0)};`)
const pagina = (titulo: string, cuerpo: string, status = 200) => new Response(`<!doctype html><html lang="es"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${titulo}</title>
<style>body{font:16px/1.45 system-ui;margin:0;background:#eef2f6;color:#1b2733}main{max-width:560px;margin:0 auto;padding:28px 18px}.c{background:#fff;border-radius:14px;padding:20px;margin:0 0 14px}
.a{background:#fff4d6;border-radius:10px;padding:10px 14px;font-size:14px;margin:0 0 14px}h1{font-size:20px;margin:0 0 6px}b.g{font-size:30px;display:block;margin:8px 0}
button{font:600 16px system-ui;border:0;border-radius:10px;padding:13px 18px;margin:8px 8px 0 0;cursor:pointer;background:#0b6bcb;color:#fff}button.s{background:#e4eaf0;color:#1b2733}small{color:#5b6b7a}</style>
<main><p class="a"><b>Simulador local.</b> No es Mercado Pago y no se cobra nada.</p>${cuerpo}</main></html>`, { status, headers: { 'content-type': 'text/html; charset=utf-8' } })
const boton = (que: string, id: string, texto: string, suave = false) => `<form method="post" action="/mp/hacer" style="display:inline"><input type="hidden" name="que" value="${que}"><input type="hidden" name="id" value="${seguro(id)}"><button${suave ? ' class="s"' : ''}>${texto}</button></form>`

function pantallaDePago(u: URL): Response {
  const plan = mp.planes.get(u.searchParams.get('plan') ?? ''), anio = mp.preferencias.get(u.searchParams.get('anio') ?? '')
  if (plan) {
    const dias = plan.auto_recurring.free_trial?.frequency
    return pagina('Pagar', `<div class="c"><h1>${seguro(plan.reason)}</h1><b class="g">${pesos(plan.auto_recurring.transaction_amount)} por mes</b><small>${dias ? `Primer pago en ${dias} días` : 'El primer pago es ahora'}</small><br>
      ${boton('tarjeta', plan.id, 'Poner una tarjeta que funciona')}${dias ? '' : boton('tarjeta_mal', plan.id, 'Poner una sin saldo', true)}</div><a href="${seguro(plan.back_url.replace('&volvio=1', ''))}">Volver sin pagar</a>`)
  }
  if (anio) return pagina('Pagar', `<div class="c"><h1>${seguro(anio.items[0].title)}</h1><b class="g">${pesos(anio.items[0].unit_price)}</b><small>Un año, un solo pago</small><br>
      ${boton('anio', anio.id, 'Pagar')}${boton('anio_mal', anio.id, 'Que lo rechace', true)}</div><a href="${seguro(anio.back_urls.failure)}">Volver sin pagar</a>`)
  return pagina('Link', '<div class="c"><h1>Este link no existe</h1></div>', 404)
}

async function panel(): Promise<Response> {
  const filas = await sql<{ nombre: string; estado: string; prueba: string; pago: string; sub: string | null; mp_estado: string | null }[]>`
    select e.nombre, interno.estado_de_cuenta(s.empresa_id) as estado, to_char(s.prueba_hasta, 'DD/MM/YYYY') as prueba, to_char(s.pagado_hasta, 'DD/MM/YYYY') as pago, s.mp_preapproval_id as sub, s.mp_estado
    from public.suscripcion s join public.empresa e on e.id = s.empresa_id where s.empresa_id = ${CUENTA}`
  return pagina('Panel del simulador', filas.map((c) => `<div class="c"><h1>${seguro(c.nombre)}</h1>
    <small>Estado: <b>${c.estado}</b> · prueba hasta ${c.prueba ?? '—'} · pago hasta ${c.pago ?? '—'} · tarjeta: ${c.mp_estado ?? 'no'}</small><br>
    ${c.sub && mp.suscripciones.get(c.sub)?.status === 'authorized' ? boton('cobrar', c.sub, 'Cobrar el mes') + boton('cobrar_mal', c.sub, 'Rechazar el cobro', true) : ''}
    ${boton('a_3_dias', CUENTA, 'Dejarla a 3 días de pagar', true)}${boton('vencer', CUENTA, 'Que venza hoy', true)}${boton('pausar', CUENTA, 'Pasar 10 días más', true)}</div>`).join('')
    + `<div class="c"><h1>Lo que corre solo</h1><small>Dólar, montos, tarjetas viejas y links sin usar</small><br>${boton('tareas', '-', 'Correr ahora')}</div>`)
}

async function hacer(req: Request): Promise<Response> {
  // Sólo desde estas páginas: que otra página abierta no mueva fechas.
  if (req.headers.get('origin') !== AQUI) return new Response('no', { status: 403 })
  const d = await req.formData(), que = String(d.get('que')), id = String(d.get('id'))
  const ir = (a: string) => new Response(null, { status: 303, headers: { location: a } })
  /** Corre las dos fechas para que la que manda quede en ese momento. */
  const mover = (dias: number) => sql`update public.suscripcion set
      prueba_hasta = case when pagado_hasta is null then now() + make_interval(secs => ${dias * 86400}) else prueba_hasta end,
      pagado_hasta = case when pagado_hasta is not null then now() + make_interval(secs => ${dias * 86400}) end where empresa_id = ${CUENTA}`
  try {
    if (que === 'tarjeta' || que === 'tarjeta_mal') { const p = mp.planes.get(id); await avisar(mp.ponerTarjeta(id, que === 'tarjeta').avisos, 3000); return ir(p.back_url) }
    if (que === 'anio' || que === 'anio_mal') {
      const p = mp.preferencias.get(id), bien = que === 'anio'
      await avisar(mp.pagarAnio(id, bien ? 'approved' : 'rejected').avisos, 3000)
      return ir(bien ? p.back_urls.success : p.back_urls.failure)
    }
    if (que === 'cobrar' || que === 'cobrar_mal') await avisar(mp.cobrar(id, que === 'cobrar').avisos)
    if (que === 'a_3_dias') await mover(2.8)
    if (que === 'vencer') await mover(-0.1)
    if (que === 'pausar') await mover(-10)
    if (que === 'tareas' || que === 'a_3_dias') await f['mp-tareas'](new Request('http://x/', { method: 'POST', headers: { authorization: `Bearer ${TAREAS}` } }))
    return ir('/mp')
  } catch (e) { return pagina('No salió', `<div class="c"><h1>${seguro(e instanceof Error ? e.message : e)}</h1></div>`, 400) }
}

/** Lo que avisa en vivo la base (realtime) va por websocket. */
function puente(req: Request, destino: string): Response {
  const { socket, response } = Deno.upgradeWebSocket(req)
  const otro = new WebSocket(destino.replace(/^http/, 'ws')), espera: (string | ArrayBuffer)[] = []
  socket.onmessage = (e) => otro.readyState === WebSocket.OPEN ? otro.send(e.data) : espera.push(e.data)
  otro.onopen = () => espera.splice(0).forEach((m) => otro.send(m))
  otro.onmessage = (e) => socket.readyState === WebSocket.OPEN && socket.send(e.data)
  const cerrar = (s: WebSocket) => { try { s.close() } catch { /* ya estaba cerrado */ } }
  socket.onclose = () => cerrar(otro); otro.onclose = () => cerrar(socket); otro.onerror = () => cerrar(socket); socket.onerror = () => cerrar(otro)
  return response
}

Deno.serve({ port: PUERTO, hostname: '127.0.0.1' }, async (req) => {
  const u = new URL(req.url), destino = BASE + u.pathname + u.search
  const fn = u.pathname.match(/^\/functions\/v1\/(mp-suscribir|mp-pagar-anio|mp-cancelar)$/)?.[1] as 'mp-suscribir' | 'mp-pagar-anio' | 'mp-cancelar' | undefined
  if (fn) return await f[fn](req)
  if (u.pathname === '/mp/pagar') return pantallaDePago(u)
  if (u.pathname === '/mp/hacer' && req.method === 'POST') return await hacer(req)
  if (u.pathname === '/mp' || u.pathname === '/') return await panel()
  if (req.headers.get('upgrade')?.toLowerCase() === 'websocket') return puente(req, destino)
  const h = new Headers(req.headers); h.delete('host'); h.delete('accept-encoding')
  const r = await fetchReal(destino, { method: req.method, headers: h, body: req.body, redirect: 'manual' })
  const s = new Headers(r.headers); s.delete('content-encoding'); s.delete('content-length')
  return new Response(r.body, { status: r.status, headers: s })
})
