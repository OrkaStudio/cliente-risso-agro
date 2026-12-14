// Edge function: mp-cancelar (COB-08, TRO-101; 14/12)
//
// Dos usos:
// · El dueño cancela la suscripción desde el Plan, o pide la baja: la app llama
//   acá con la sesión y se cancela la suscripción de su cuenta propia. Sigue
//   andando hasta el final del mes pagado; después la cuenta se pausa.
// · Barrido (con MP_CANCELAR_JOB_TOKEN, desde pg_cron): cancela las suscripciones
//   activas de las cuentas con la baja en curso, por si la llamada de la app no
//   llegó.
//
// Secretos: MP_ACCESS_TOKEN y MP_CANCELAR_JOB_TOKEN.

import postgres from 'npm:postgres@3.4.5'
import { API_MP } from '../_shared/cobro/mercado-pago.ts'
import { cancelarEnMp, quienPide } from '../_shared/cobro/sesion.ts'
import { secretoValido } from '../_shared/wa/servicios.ts'

const sql = postgres(Deno.env.get('SUPABASE_DB_URL')!, { prepare: false, max: 1 })

const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type, x-troppero-cuenta',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
}
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { ...cors, 'Content-Type': 'application/json' } })

async function cancelar(token: string, empresa: string, preapproval: string): Promise<boolean> {
  if (!await cancelarEnMp(API_MP, token, preapproval)) return false
  await sql`select interno.registrar_estado_preapproval(${preapproval}, ${empresa}::uuid, 'cancelled')`
  return true
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors })
  if (req.method !== 'POST') return json({ error: 'Método no permitido' }, 405)
  const token = Deno.env.get('MP_ACCESS_TOKEN')
  if (!token) return json({ error: 'Todavía no podemos cobrar, así que no hay nada que cancelar.' }, 503)

  // Barrido programado.
  const recibido = req.headers.get('authorization')?.replace(/^Bearer /, '') ?? null
  if (secretoValido(Deno.env.get('MP_CANCELAR_JOB_TOKEN'), recibido)) {
    const filas = await sql<{ empresa_id: string; mp_preapproval_id: string }[]>`select * from interno.suscripciones_a_cancelar()`
    let canceladas = 0
    for (const f of filas) if (await cancelar(token, f.empresa_id, f.mp_preapproval_id).catch(() => false)) canceladas++
    return json({ revisadas: filas.length, canceladas })
  }

  const quien = await quienPide(req)
  if (!quien) return json({ error: 'Volvé a entrar a Troppero y probá de nuevo.' }, 401)
  try {
    const [c] = await sql<{ empresa_id: string; mp_preapproval_id: string | null; mp_estado: string | null }[]>`
      select empresa_id, mp_preapproval_id, mp_estado from interno.preparar_suscripcion(${quien.id}::uuid)`
    if (!c?.mp_preapproval_id || c.mp_estado === 'cancelled') return json({ ok: true, nada: true })
    if (!await cancelar(token, c.empresa_id, c.mp_preapproval_id)) return json({ error: 'Mercado Pago no respondió bien. Probá de nuevo en un rato.' }, 502)
    return json({ ok: true })
  } catch (e) {
    const mensaje = e instanceof Error ? e.message : String(e)
    if (mensaje.startsWith('Sólo el dueño')) return json({ error: mensaje }, 403)
    console.error('mp-cancelar', mensaje)
    return json({ error: 'No salió. Probá de nuevo en un rato.' }, 500)
  }
})
