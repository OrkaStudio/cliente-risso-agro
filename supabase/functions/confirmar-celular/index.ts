// Edge function: confirmar-celular
//
// Confirma que un celular es de quien lo escribió, con el botón de WhatsApp, y guarda la contraseña que eligió.
// La llama la app sin sesión (Crear cuenta, Te invitaron, Me olvidé la contraseña). Tres acciones:
//
//   pedir   → manda la plantilla con el botón que confirma. Devuelve el id del pedido, que sólo sirve para mirar.
//   estado  → en qué anda ese pedido (la pantalla que espera).
//   ver     → si el link para elegir la contraseña todavía vale.
//   elegir  → con el link que el bot mandó a ESE WhatsApp, crea la cuenta (o la confirma) y guarda la contraseña.
//
// Público y sin JWT: quien llega acá todavía no tiene sesión. Barreras: topes por número, por conexión y por día; el
// nombre viaja limpio; el link sale sólo hacia el WhatsApp que tocó y se usa una vez.
//
// Secrets: WA_TOKEN, WA_PHONE_NUMBER_ID y WA_BUSINESS_ACCOUNT_ID (los del bot), y las dos plantillas:
//   WA_PLANTILLA_ALTA      quien todavía no tiene cuenta (cuenta nueva o invitado): util_alta_cuenta_v1.
//   WA_PLANTILLA_CONFIRMAR quien ya la tiene (se olvidó la contraseña, o lo invitan y nunca tuvo): dice «volver a entrar».
import { esToken, esUuid, estadoPedido, formaDe, type FormaConfirmar, freno, type Motivo, nombreSeguro, payloadConfirmar, sha256 } from '../_shared/acceso/confirmar.ts'
import { faltaEnContrasena } from '../_shared/acceso/contrasena.ts'
import { sql } from '../wa-webhook/db.ts'
import { enviarCuerpo, plantillasDe } from '../wa-webhook/meta.ts'

const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
}
// Lo esperable (sin cuenta, esperar, vencido…) va con 200 y su `estado`: la pantalla lo traduce. 4xx/5xx, lo demás.
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { ...cors, 'Content-Type': 'application/json' } })
const corto = (v: unknown, max: number) => (typeof v === 'string' && v.trim() ? v.trim().slice(0, max) : null)

// La forma aprobada se consulta a Meta cada 10 minutos por instancia.
const formas = new Map<string, { hasta: number; f: FormaConfirmar }>()
async function formaAprobada(nombre: string): Promise<FormaConfirmar | null> {
  const g = formas.get(nombre)
  if (g && g.hasta > Date.now()) return g.f
  const f = formaDe(await plantillasDe(nombre), nombre)
  if (f) formas.set(nombre, { hasta: Date.now() + 600_000, f })
  return f
}

type Pedido = { celular: string; motivo: Motivo; nombre: string | null; apellido: string | null; mail: string | null; legales: string | null; invitacion: string | null }
/** `cuenta`: ya tiene una confirmada; `quien`: el nombre que va en el mensaje. */
type Destino = Pedido & { cuenta: boolean; quien: string }

async function cuentaDe(celular: string): Promise<{ quien: string } | null> {
  const [u] = await sql<{ nombre: string | null; apellido: string | null }[]>`
    select raw_user_meta_data->>'nombre' as nombre, raw_user_meta_data->>'apellido' as apellido
    from auth.users where phone = ${celular} and phone_confirmed_at is not null and deleted_at is null`
  return u ? { quien: nombreSeguro(`${u.nombre ?? ''} ${u.apellido ?? ''}`) } : null
}

/** A quién y por qué. Una invitación manda el número que cargó el dueño, nunca el que diga la app. */
async function leerPedido(d: Record<string, unknown>): Promise<Destino | { estado: string }> {
  const base = { nombre: nombreSeguro(d.nombre) || null, apellido: nombreSeguro(d.apellido) || null, mail: corto(d.mail, 200), legales: corto(d.legales, 20) }
  const nuevo = nombreSeguro(`${base.nombre ?? ''} ${base.apellido ?? ''}`)
  if (d.motivo === 'invitacion') {
    const token = corto(d.invitacion, 64)
    if (!token) return { estado: 'invitacion-no-sirve' }
    const [i] = await sql<{ celular: string }[]>`select celular from public.invitacion
      where token = ${token} and acceso <> 'whatsapp' and aceptada_at is null and rechazada_at is null and vence_at > now()`
    if (!i) return { estado: 'invitacion-no-sirve' }
    const u = await cuentaDe(i.celular)
    return { ...base, celular: i.celular, motivo: 'invitacion', invitacion: token, cuenta: !!u, quien: u?.quien || nuevo }
  }
  const celular = String(d.celular ?? '').replace(/\D/g, '')
  if (!/^549\d{10}$/.test(celular) || (d.motivo !== 'alta' && d.motivo !== 'recuperar')) return { estado: 'mal-pedido' }
  const u = await cuentaDe(celular)
  if (d.motivo === 'alta' && u) return { estado: 'ya-tiene-cuenta' }
  if (d.motivo === 'recuperar' && !u) return { estado: 'sin-cuenta' }
  if (d.motivo === 'alta' && !base.nombre) return { estado: 'mal-pedido' }
  return { ...base, celular, motivo: d.motivo, invitacion: null, cuenta: !!u, quien: u?.quien || nuevo }
}

async function pedir(d: Record<string, unknown>, ip: string): Promise<Response> {
  const p = await leerPedido(d)
  if ('estado' in p) return json(p, p.estado === 'mal-pedido' ? 400 : 200)
  const plantilla = Deno.env.get(p.cuenta ? 'WA_PLANTILLA_CONFIRMAR' : 'WA_PLANTILLA_ALTA')?.trim()
  const f = plantilla ? await formaAprobada(plantilla).catch((e) => (console.error('[confirmar-celular] plantilla', e instanceof Error ? e.message : e), null)) : null
  if (!plantilla || !f) {
    console.error('[confirmar-celular] falta la plantilla aprobada', JSON.stringify({ cuenta: p.cuenta, plantilla: plantilla ?? null }))
    return json({ estado: 'sin-canal' })
  }
  // La conexión se guarda como huella con sal del servidor: sirve para contar, no para saber quién fue.
  const origen = ip ? await sha256(`${Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? ''}|${ip}`) : null
  const r = await sql.begin(async (tx) => {
    // De a uno: dos pedidos a la vez no pasan los dos por el mismo hueco del tope.
    await tx`select pg_advisory_xact_lock(hashtext('confirmacion_celular'))`
    await tx`delete from interno.confirmacion_celular where creada_at < now() - interval '30 days'`
    const [u] = await tx<{ seg: number | null; numero: number; origen: number; total: number; no_min: number | null }[]>`
      select extract(epoch from now() - max(creada_at) filter (where celular = ${p.celular}))::float8 as seg,
        count(*) filter (where celular = ${p.celular})::int as numero,
        count(*) filter (where origen_hash = ${origen} and creada_at > now() - interval '1 hour')::int as origen,
        count(*)::int as total,
        (extract(epoch from now() - max(no_at) filter (where celular = ${p.celular})) / 60)::float8 as no_min
      from interno.confirmacion_celular where creada_at > now() - interval '24 hours'`
    const alto = freno({ segundosDelUltimo: u!.seg, numero24h: u!.numero, origen1h: u!.origen, total24h: u!.total, minutosDesdeNo: u!.no_min })
    if (alto) return alto
    const [n] = await tx<{ id: string }[]>`
      insert into interno.confirmacion_celular (celular, motivo, nombre, apellido, mail, legales, invitacion_token, origen_hash)
      values (${p.celular}, ${p.motivo}, ${p.nombre}, ${p.apellido}, ${p.mail}, ${p.legales}, ${p.invitacion}, ${origen}) returning id`
    return { id: n!.id }
  })
  if ('estado' in r) {
    if (r.estado === 'limite') console.warn('[confirmar-celular] tope alcanzado', `…${p.celular.slice(-4)}`)
    return json(r)
  }
  try {
    const { wamid } = await enviarCuerpo(payloadConfirmar(p.celular, plantilla, f, r.id, { nombre: p.quien, cuando: new Date() }))
    await sql`update interno.confirmacion_celular set enviada_at = now() where id = ${r.id}`
    // El mismo registro que los demás mensajes del bot: así se ve si llegó.
    await sql`insert into public.wa_mensaje (wamid, direccion, telefono, tipo, cuerpo, estado, estado_at)
      values (${wamid}, 'saliente', ${p.celular}, 'template', ${sql.json({ type: 'template', template: { name: plantilla } })}, 'sent', now())
      on conflict (wamid) do nothing`.catch((e) => console.error('[confirmar-celular] registro', e instanceof Error ? e.message : e))
    return json({ estado: 'enviado', id: r.id, celular: p.celular, boton: f.boton })
  } catch (e) {
    console.error('[confirmar-celular] Meta', e instanceof Error ? e.message : e)
    // No salió nada: que pueda probar de nuevo enseguida.
    await sql`delete from interno.confirmacion_celular where id = ${r.id}`
    return json({ estado: 'no-salio' })
  }
}

async function estado(d: Record<string, unknown>): Promise<Response> {
  if (!esUuid(d.id)) return json({ estado: 'vencido' })
  const [p] = await sql<{ usada: boolean; no: boolean; si: boolean; claveVencida: boolean; vencido: boolean }[]>`
    select usada_at is not null as usada, no_at is not null as no, si_at is not null as si,
      coalesce(clave_vence_at <= now(), false) as "claveVencida", vence_at <= now() as vencido
    from interno.confirmacion_celular where id = ${d.id}`
  return json({ estado: p ? estadoPedido(p) : 'vencido' })
}

async function ver(d: Record<string, unknown>): Promise<Response> {
  if (!esToken(d.token)) return json({ estado: 'vencido' })
  const [p] = await sql<{ celular: string; motivo: Motivo; usada: boolean; vale: boolean }[]>`
    select celular, motivo, usada_at is not null as usada, clave_vence_at > now() as vale
    from interno.confirmacion_celular where clave_hash = ${await sha256(d.token)}`
  if (!p) return json({ estado: 'vencido' })
  return json(p.usada ? { estado: 'usado', celular: p.celular } : p.vale ? { estado: 'vale', celular: p.celular, motivo: p.motivo } : { estado: 'vencido' })
}

async function admin(ruta: string, metodo: 'POST' | 'PUT', cuerpo: unknown): Promise<{ ok: true } | { ok: false; status: number; codigo: string }> {
  const clave = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? ''
  const res = await fetch(`${Deno.env.get('SUPABASE_URL')}/auth/v1/admin/users${ruta}`, {
    method: metodo, headers: { apikey: clave, Authorization: `Bearer ${clave}`, 'Content-Type': 'application/json' },
    body: JSON.stringify(cuerpo), signal: AbortSignal.timeout(15_000),
  })
  if (res.ok) return { ok: true }
  const e = (await res.json().catch(() => ({}))) as { error_code?: string; msg?: string }
  return { ok: false, status: res.status, codigo: e.error_code ?? e.msg ?? '' }
}

async function elegir(d: Record<string, unknown>): Promise<Response> {
  if (!esToken(d.token)) return json({ estado: 'vencido' })
  const contrasena = typeof d.contrasena === 'string' ? d.contrasena : ''
  const hash = await sha256(d.token)
  const [previa] = await sql<{ celular: string }[]>`select celular from interno.confirmacion_celular where clave_hash = ${hash}`
  if (!previa) return json({ estado: 'vencido' })
  const falta = faltaEnContrasena(contrasena, previa.celular)
  if (falta) return json({ estado: 'floja', mensaje: falta })
  // Se toma antes de tocar la cuenta: dos envíos a la vez no usan el mismo link.
  const [p] = await sql<Pedido[]>`
    update interno.confirmacion_celular set usada_at = now()
    where clave_hash = ${hash} and usada_at is null and si_at is not null and clave_vence_at > now()
    returning celular, motivo, nombre, apellido, mail, legales, invitacion_token as invitacion`
  if (!p) return json({ estado: 'vencido' })
  try {
    const [u] = await sql<{ id: string; confirmado: boolean }[]>`
      select id, phone_confirmed_at is not null as confirmado from auth.users where phone = ${p.celular} and deleted_at is null`
    const elegida = { contrasena_elegida_at: new Date().toISOString() }
    // Datos de la cuenta nueva. Si alguien había dejado una sin confirmar con este número, se pisan los suyos.
    const datos = { nombre: p.nombre ?? '', apellido: p.apellido ?? '', celular: `+${p.celular}`, ...(p.mail ? { mail: p.mail } : {}), ...(p.legales ? { acepto_legales: p.legales } : {}) }
    const r = !u
      ? await admin('', 'POST', { phone: p.celular, phone_confirm: true, password: contrasena, user_metadata: { ...datos, ...elegida } })
      : await admin(`/${u.id}`, 'PUT', { phone_confirm: true, password: contrasena, user_metadata: u.confirmado ? elegida : { ...datos, ...elegida } })
    if (!r.ok) {
      await sql`update interno.confirmacion_celular set usada_at = null where clave_hash = ${hash}`
      if (r.codigo === 'weak_password') return json({ estado: 'floja', mensaje: 'Esa contraseña apareció en listas robadas de otros sitios. Elegí otra.' })
      console.error('[confirmar-celular] cuenta', r.status, r.codigo)
      return json({ estado: 'error' }, 502)
    }
    // Los otros links pendientes de ese número dejan de valer.
    await sql`update interno.confirmacion_celular set vence_at = now(), clave_vence_at = case when clave_hash is null then null else now() end
      where celular = ${p.celular} and usada_at is null and vence_at > now() - interval '1 hour'`
    return json({ estado: 'listo', celular: p.celular, motivo: p.motivo, invitacion: p.invitacion })
  } catch (e) {
    await sql`update interno.confirmacion_celular set usada_at = null where clave_hash = ${hash}`.catch(() => {})
    throw e
  }
}

/** Desde qué conexión llega. El primer valor de x-forwarded-for lo puede inventar quien llama y saltearse el tope; el de Cloudflare, no. */
const conexion = (h: Headers) => (h.get('cf-connecting-ip') ?? h.get('x-forwarded-for')?.split(',')[0] ?? '').trim()

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors })
  if (req.method !== 'POST') return json({ estado: 'mal-pedido' }, 405)
  const crudo = await req.text()
  if (crudo.length > 2000) return json({ estado: 'mal-pedido' }, 413)
  let d: Record<string, unknown>
  try {
    d = JSON.parse(crudo) as Record<string, unknown>
  } catch {
    return json({ estado: 'mal-pedido' }, 400)
  }
  try {
    if (d?.accion === 'pedir') return await pedir(d, conexion(req.headers))
    if (d?.accion === 'estado') return await estado(d)
    if (d?.accion === 'ver') return await ver(d)
    if (d?.accion === 'elegir') return await elegir(d)
    return json({ estado: 'mal-pedido' }, 400)
  } catch (e) {
    console.error('[confirmar-celular]', e instanceof Error ? e.message : e)
    return json({ estado: 'error' }, 500)
  }
})
