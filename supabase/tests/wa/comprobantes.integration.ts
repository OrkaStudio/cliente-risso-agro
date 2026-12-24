/**
 * El comprobante del plan por WhatsApp, de punta a punta (TASK-083): el webhook real con mensajes firmados.
 * WhatsApp y los archivos van simulados; la base es la de SUPABASE_DB_URL. Correr SOBRE UNA COPIA, nunca sobre la compartida:
 *   deno run --no-config --no-lock --node-modules-dir=none -A supabase/tests/wa/comprobantes.integration.ts
 */
if (!/\/cobro_[a-z0-9]+$/.test(Deno.env.get('SUPABASE_DB_URL') ?? '')) throw new Error('Sólo sobre una copia que se llame cobro_…')
const LAU = '5491100000001', FRAN = '5491100000002', DUENO = '5491100000003'
for (const [k, v] of Object.entries({ WA_APP_SECRET: 'secreto', WA_TOKEN: 't', WA_ACCESS_TOKEN: 't', WA_PHONE_NUMBER_ID: '1', SUPABASE_URL: 'http://simulado', SUPABASE_SERVICE_ROLE_KEY: 'x',
  WA_EQUIPO_PAGOS: `Lau:${LAU},Fran:${FRAN}`, WA_COMPROBANTES_JOB_TOKEN: 'trabajo-de-prueba-largo-0123456789' })) Deno.env.set(k, v)

// eslint-disable-next-line @typescript-eslint/no-explicit-any -- lo que contesta WhatsApp
type Json = any
let salidas: { to: string; m: Json }[] = [], n = 0, caido = false
const archivos = new Map<string, { b: Uint8Array; t: string }>()
const JPG = new Uint8Array([255, 216, 1, 2, 3, 4, 5, 6, 255, 217])
globalThis.fetch = (async (u: string | URL | Request, i: RequestInit = {}) => {
  const url = String(u instanceof Request ? u.url : u), ok = (x: unknown) => Response.json(x)
  if (url.startsWith('http://simulado/storage/v1/')) {
    const r = url.split('/storage/v1/')[1]
    if (r.startsWith('object/authenticated/')) { const a = archivos.get(r.slice(21)); return a ? new Response(a.b as BodyInit, { headers: { 'content-type': a.t } }) : new Response('no', { status: 404 }) }
    if (r.startsWith('object/sign/')) return ok({ signedURL: '/firmado' })
    archivos.set(r.slice(7), { b: i.body as Uint8Array, t: (i.headers as Record<string, string>)['Content-Type'] }); return ok({ Key: r })
  }
  if (url.includes('graph.facebook.com')) {
    if (url.endsWith('/media')) return ok({ id: `media${++n}` })
    if (url.endsWith('/messages')) {
      const m = JSON.parse(String(i.body)); if (m.status || m.type === 'reaction') return ok({ success: true })
      if (caido) return Response.json({ error: { code: 1 } }, { status: 500 })
      salidas.push({ to: m.to, m }); return ok({ messages: [{ id: `out${++n}-${crypto.randomUUID()}` }] })
    }
    return ok({ url: 'http://simulado/foto', mime_type: 'image/jpeg' })
  }
  if (url === 'http://simulado/foto') return new Response(JPG)
  throw new Error(`fetch inesperado ${url}`)
}) as typeof fetch

const servidores: ((r: Request) => Response | Promise<Response>)[] = []
Object.defineProperty(Deno, 'serve', { value: (h: (r: Request) => Response) => { servidores.push(h); return {} }, configurable: true })
await import('../../functions/wa-webhook/index.ts')
await import('../../functions/wa-comprobantes/index.ts')
const { sql } = await import('../../functions/wa-webhook/db.ts')
const [webhook, trabajo] = servidores

let mal = 0
const ver = (que: string, x: boolean) => { console.log(x ? 'ok  ' : 'MAL ', que); if (!x) { mal++; console.log(JSON.stringify(salidas.map((s) => [s.to.slice(-1), s.m.interactive?.body?.text ?? s.m.text?.body ?? s.m.type])).slice(0, 1200)) } }
const texto = (to: string) => salidas.filter((s) => s.to === to).map((s) => s.m.interactive?.body?.text ?? s.m.text?.body ?? '').join('\n')
const boton = (to: string, titulo: string): string => {
  for (const s of [...salidas].reverse()) if (s.to === to) {
    const b = (s.m.interactive?.action?.buttons ?? []).find((x: Json) => x.reply.title === titulo)?.reply.id ?? (s.m.interactive?.action?.sections ?? []).flatMap((x: Json) => x.rows).find((x: Json) => x.title === titulo)?.id
    if (b) return b
  }
  throw new Error(`sin botón ${titulo}: ${JSON.stringify(salidas.map((s) => s.m))}`)
}
async function llega(from: string, m: Json, limpiar = true) {
  if (limpiar) salidas = []
  const crudo = JSON.stringify({ entry: [{ changes: [{ value: { messages: [{ id: `in${++n}-${crypto.randomUUID()}`, from, ...m }] } }] }] })
  const k = await crypto.subtle.importKey('raw', new TextEncoder().encode('secreto'), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign'])
  const f = [...new Uint8Array(await crypto.subtle.sign('HMAC', k, new TextEncoder().encode(crudo)))].map((b) => b.toString(16).padStart(2, '0')).join('')
  const r = await webhook(new Request('http://x/', { method: 'POST', body: crudo, headers: { 'x-hub-signature-256': `sha256=${f}` } }))
  if (r.status !== 200) throw new Error(`webhook ${r.status}`)
}
const toca = (from: string, id: string) => llega(from, { type: 'interactive', interactive: { button_reply: { id, title: 'x' } } })
const escribe = (from: string, body: string) => llega(from, { type: 'text', text: { body } })
const correr = async () => { salidas = []; const r = await trabajo(new Request('http://x/', { method: 'POST', headers: { authorization: 'Bearer trabajo-de-prueba-largo-0123456789' } })); return await r.json() }

// ── Datos ────────────────────────────────────────────────────────────────
const U = 'd9c00000-0000-0000-0000-0000000000aa', E = 'e9c00000-0000-0000-0000-0000000000aa'
await sql`insert into auth.users (id, instance_id, phone, aud, role, created_at, updated_at, raw_app_meta_data, raw_user_meta_data, confirmation_token, recovery_token, email_change_token_new, email_change)
  values (${U}, '00000000-0000-0000-0000-000000000000', ${DUENO}, 'authenticated', 'authenticated', now(), now(), '{}', '{"nombre":"Prueba"}', '', '', '', '')`
await sql`insert into empresa (id, nombre) values (${E}, 'Campo de prueba')`
await sql`insert into miembro_empresa (empresa_id, user_id, rol) values (${E}, ${U}, 'dueno')`
await sql`insert into wa_vinculo (telefono, user_id, empresa_id, activo) values (${DUENO}, ${U}, ${E}, true) on conflict (telefono) do update set activo=true`
await sql`insert into interno.cotizacion (ars, fuente) values (1690, 'test')`
for (const t of [LAU, FRAN, DUENO]) await sql`insert into wa_mensaje (wamid, direccion, telefono, tipo, cuerpo) values (${'v' + t}, 'entrante', ${t}, 'text', '{}')`
const [o] = await sql`select id, monto from interno.crear_orden(${U}, 'transferencia')`
const orden = async () => (await sql`select estado, motivo, monto_recibido::float as recibido, resuelta_por, comprobante from orden_pago where id=${o.id}`)[0]
const foto = { type: 'image', image: { id: 'foto1', mime_type: 'image/jpeg' } }

// ── El recorrido ─────────────────────────────────────────────────────────
await llega(DUENO, foto)
const noPlan = boton(DUENO, 'No, es del campo')
await toca(DUENO, noPlan)
ver('«No, es del campo»: sigue el camino de siempre y el pago queda como estaba', (await orden()).estado === 'esperando' && !texto(DUENO).includes('pago de tu plan') && texto(DUENO).length > 0)
await toca(DUENO, noPlan)
ver('y no se carga dos veces', texto(DUENO).includes('Ya me habías contestado'))
await llega(DUENO, foto)
ver('la foto del dueño: pregunta si es del plan, no la carga', texto(DUENO).includes('¿Esto es el pago de tu plan') && (await orden()).estado === 'esperando')
const siPlan = boton(DUENO, 'Sí, es del plan')
await toca(DUENO, siPlan)
ver('queda en revisión y se lo dice', (await orden()).estado === 'en_revision' && texto(DUENO).includes('Recibimos tu comprobante'))
ver('les llega a los dos, con la foto y los botones', [LAU, FRAN].every((t) => salidas.some((s) => s.to === t && s.m.interactive?.header?.type === 'image' && s.m.interactive.action.buttons.length === 2)))
const viejo = boton(LAU, 'Confirmar'), rechazar = boton(LAU, 'Rechazar'), deFran = boton(FRAN, 'Confirmar')
await toca(DUENO, siPlan)
ver('tocar dos veces no lo manda de nuevo', texto(DUENO).includes('Ya me habías contestado') && !texto(LAU))
ver('la tarea no repite lo que ya salió', (await correr()).equipo === 0 && salidas.length === 0)
await toca(DUENO, viejo)
ver('un dueño no puede confirmar su propio pago', (await orden()).estado === 'en_revision')

await toca(LAU, rechazar)
await toca(LAU, boton(LAU, 'Llegó menos plata'))
ver('pregunta cuánto llegó', texto(LAU).includes('¿Cuánto llegó'))
await escribe(LAU, '203.500')
ver('muestra la cuenta antes de avisar', texto(LAU).includes('faltan *$50.000*') && (await orden()).estado === 'en_revision')
await toca(LAU, boton(LAU, 'Sí, avisarle'))
let r = await orden()
ver('guarda motivo, cuánto y quién', r.estado === 'rechazada' && r.motivo === 'monto' && r.recibido === 203500 && r.resuelta_por === 'Lau')
ver('al dueño le pide sólo la diferencia, con el botón', texto(DUENO).includes('$50.000') && salidas.some((s) => s.to === DUENO && s.m.interactive?.type === 'cta_url'))
ver('Fran se entera de quién lo resolvió', texto(FRAN).includes('*Lau* rechazó'))
await toca(FRAN, deFran)
ver('la segunda respuesta no cambia nada', texto(FRAN).includes('Ya estaba resuelto: Lau') && (await orden()).estado === 'rechazada')

await llega(DUENO, foto)
ver('la segunda foto pregunta por la diferencia', texto(DUENO).includes('$50.000'))
caido = true
await toca(DUENO, boton(DUENO, 'Sí, es del plan')).catch(() => {})
caido = false
ver('con WhatsApp caído igual queda en revisión', (await orden()).estado === 'en_revision')
ver('y la tarea se lo manda al equipo después', (await correr()).equipo === 2 && texto(LAU).includes('Ya habían llegado $203.500'))
const no2 = boton(FRAN, 'Rechazar'), si2 = boton(LAU, 'Confirmar')
await toca(LAU, viejo)
ver('el botón del comprobante anterior ya no sirve', texto(LAU).includes('ya no es el último') && (await orden()).estado === 'en_revision')

await toca(FRAN, no2)
await toca(FRAN, boton(FRAN, 'Otro motivo'))
await escribe(FRAN, 'Falta el nombre de quien transfiere')
ver('otro motivo: muestra cómo le llega y espera el sí', texto(FRAN).includes('«Falta el nombre') && (await orden()).estado === 'en_revision')
await toca(FRAN, boton(FRAN, 'Corregir'))
await escribe(FRAN, 'Falta quién transfirió')
await toca(FRAN, boton(FRAN, 'Sí, avisarle'))
r = await orden()
ver('guarda el texto corregido y lo que ya había llegado', r.motivo === 'Falta quién transfirió' && r.recibido === 203500 && texto(DUENO).includes('Falta quién transfirió'))
await toca(LAU, si2)
ver('confirmar uno ya rechazado no activa el plan', (await orden()).estado === 'rechazada')

// El tercero, pasadas las 24 horas de Fran y sin plantilla: a él no le sale, a Lau sí.
await sql`update wa_mensaje set created_at = now() - interval '2 days' where telefono=${FRAN}`
archivos.set(`comprobantes-plan/${E}/x.pdf`, { b: new Uint8Array([37, 80, 68, 70]), t: 'application/pdf' })
await sql.begin(async (tx) => { await tx`select set_config('request.jwt.claims', ${JSON.stringify({ sub: U, role: 'authenticated' })}, true)`; await tx`select public.mandar_comprobante(${o.id}, ${E + '/x.pdf'})` })
ver('desde la app en PDF: le llega a Lau como archivo', (await correr()).equipo === 1 && salidas.some((s) => s.to === LAU && s.m.interactive?.header?.type === 'document'))
await sql`update orden_pago set enviada_at = enviada_at - interval '25 hours' where id=${o.id}`
await sql`update interno.comprobante_aviso set intento = (select interno.intento_de(enviada_at) from orden_pago where id=${o.id}) where orden_id=${o.id} and tipo='equipo' and telefono=${LAU} and intento = (select max(intento) from interno.comprobante_aviso)`
ver('al día lo recuerda una vez', (await correr()).equipo === 1 && texto(LAU).includes('Sigue sin revisar') && (await correr()).equipo === 0)
await toca(LAU, await (async () => { const [x] = await sql`select interno.intento_de(enviada_at)::text as i from orden_pago where id=${o.id}`; return `pagotr|ok|${o.id}|${x.i}|` })())
const [s] = await sql`select plan, fundador_numero, pagado_hasta > now() + interval '1 year' as anio from suscripcion where empresa_id=${E}`
ver('Lau confirma: un año pago desde que termina la prueba, y es fundador', (await orden()).estado === 'confirmada' && s.plan === 'anual' && s.anio && s.fundador_numero !== null)
ver('al dueño le llega hasta cuándo', texto(DUENO).includes('Tu plan quedó confirmado') && texto(DUENO).includes('fundador es el N°'))
await llega(DUENO, { type: 'document', document: { id: 'd', mime_type: 'application/pdf' } }).catch(() => {})
ver('sin pagos pendientes, un archivo sigue el camino de siempre', !texto(DUENO).includes('pago de tu plan'))
await escribe(LAU, 'hola')
ver('lo demás que escribe el equipo sigue como siempre', !texto(LAU).includes('Cuánto llegó') && texto(LAU).length > 0)
ver('nadie sin permiso', (await trabajo(new Request('http://x/', { method: 'POST' }))).status === 401)
console.log(mal ? `${mal} MAL` : 'TODO OK')
await sql.end()
Deno.exit(mal ? 1 : 0)
