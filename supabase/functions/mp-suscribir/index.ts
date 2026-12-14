// Edge function: mp-suscribir (COB-05, TRO-98; Lau, 14/12)
//
// El dueño toca «Suscribirme» en el Plan. Esta función crea la suscripción en
// Mercado Pago (pendiente, mensual, en pesos) y devuelve el link donde pone la
// tarjeta. La clave de Mercado Pago vive acá, nunca en la app.
//
// Quién pide: lo dice Supabase Auth con el token de la sesión (no se confía en
// el cuerpo). Qué cuenta y cuánto: lo dice la base (interno.preparar_suscripcion),
// siempre la cuenta propia del dueño.
//
// Secretos: MP_ACCESS_TOKEN (de prueba o real) y APP_URL (https://app.troppero.com).
// SUPABASE_URL, SUPABASE_ANON_KEY y SUPABASE_DB_URL los pone Supabase.

import postgres from 'npm:postgres@3.4.5'
import { API_MP, armarPreapproval, emailValido, estadoMp } from '../_shared/cobro/mercado-pago.ts'

const sql = postgres(Deno.env.get('SUPABASE_DB_URL')!, { prepare: false, max: 1 })

const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type, x-troppero-cuenta',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
}
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { ...cors, 'Content-Type': 'application/json' } })

/** La persona de la sesión, según Supabase Auth. */
async function quienPide(req: Request): Promise<{ id: string; email: string | null } | null> {
  const auth = req.headers.get('authorization')
  if (!auth?.startsWith('Bearer ')) return null
  const r = await fetch(`${Deno.env.get('SUPABASE_URL')}/auth/v1/user`, {
    headers: { authorization: auth, apikey: Deno.env.get('SUPABASE_ANON_KEY') ?? '' },
  })
  if (!r.ok) return null
  const u = await r.json() as { id?: string; email?: string | null }
  return u.id ? { id: u.id, email: u.email ?? null } : null
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors })
  if (req.method !== 'POST') return json({ error: 'Método no permitido' }, 405)

  const token = Deno.env.get('MP_ACCESS_TOKEN')
  if (!token) return json({ error: 'Todavía no podemos cobrar. Escribinos y lo resolvemos.' }, 503)

  const quien = await quienPide(req)
  if (!quien) return json({ error: 'Volvé a entrar a Troppero y probá de nuevo.' }, 401)

  const cuerpo = await req.json().catch(() => ({})) as { email?: unknown }
  const email = typeof cuerpo.email === 'string' && cuerpo.email.trim() ? cuerpo.email.trim() : quien.email ?? ''
  if (!emailValido(email)) return json({ error: 'Necesitamos un mail para Mercado Pago.', falta: 'email' }, 400)

  try {
    const [c] = await sql<{ empresa_id: string; nombre: string; monto: string; prueba_hasta: string | null; exenta: boolean; mp_preapproval_id: string | null; mp_estado: string | null }[]>`
      select * from interno.preparar_suscripcion(${quien.id}::uuid)`
    if (!c) return json({ error: 'Sólo el dueño de la cuenta se puede suscribir.' }, 403)
    if (c.exenta) return json({ error: 'Esta cuenta no paga: no hace falta suscribirse.' }, 409)
    if (c.mp_estado === 'authorized') return json({ error: 'Ya tenés la suscripción activa.' }, 409)

    const cuerpoMp = armarPreapproval({
      empresaId: c.empresa_id, nombre: c.nombre, email, monto: Number(c.monto),
      pruebaHasta: c.prueba_hasta, ahora: new Date(), appUrl: Deno.env.get('APP_URL') ?? 'https://app.troppero.com',
    })
    const r = await fetch(`${API_MP}/preapproval`, {
      method: 'POST',
      headers: { authorization: `Bearer ${token}`, 'content-type': 'application/json', 'x-idempotency-key': crypto.randomUUID() },
      body: JSON.stringify(cuerpoMp),
    })
    const mp = await r.json().catch(() => null) as { id?: string; status?: string; init_point?: string; message?: string } | null
    if (!r.ok || !mp?.id || !mp.init_point) {
      console.error('mp-suscribir: Mercado Pago no creó la suscripción', r.status, mp?.message)
      return json({ error: 'Mercado Pago no respondió bien. Probá de nuevo en un rato.' }, 502)
    }

    // Una pendiente anterior (tocó «Suscribirme» y no terminó) se cancela: queda una sola.
    if (c.mp_preapproval_id && c.mp_preapproval_id !== mp.id && c.mp_estado === 'pending') {
      await fetch(`${API_MP}/preapproval/${encodeURIComponent(c.mp_preapproval_id)}`, {
        method: 'PUT',
        headers: { authorization: `Bearer ${token}`, 'content-type': 'application/json' },
        body: JSON.stringify({ status: 'cancelled' }),
      }).catch(() => console.error('mp-suscribir: no se pudo cancelar la pendiente anterior'))
    }

    await sql`select interno.guardar_preapproval(${c.empresa_id}::uuid, ${mp.id}, ${estadoMp(mp.status) ?? 'pending'}, ${email}, ${Number(c.monto)})`
    return json({ url: mp.init_point })
  } catch (e) {
    const mensaje = e instanceof Error ? e.message : String(e)
    if (mensaje.startsWith('Sólo el dueño')) return json({ error: mensaje }, 403)
    console.error('mp-suscribir', mensaje)
    return json({ error: 'No salió. Probá de nuevo en un rato.' }, 500)
  }
})
