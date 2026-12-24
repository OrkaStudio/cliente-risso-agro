// Edge function: mp-cancelar (COB-08, TRO-101; 14/12)
//
// El dueño deja de pagar desde el Plan, o pide la baja: se corta la suscripción de su cuenta. Sigue
// andando hasta el final de lo pago; después se pausa. Si esta llamada no llega (sin señal, se cerró
// la app), con la baja pedida la corta igual mp-tareas.
//
// Secreto: MP_ACCESS_TOKEN.
import { atender, json } from '../_shared/cobro/sesion.ts'
import { base, cancelar } from '../_shared/cobro/mp.ts'

Deno.serve(atender('mp-cancelar', async (quien, token) => {
  const sql = base()
  const [c] = await sql<{ mp_preapproval_id: string | null; mp_estado: string | null }[]>`select mp_preapproval_id, mp_estado from interno.preparar_suscripcion(${quien.id}::uuid)`
  if (!c.mp_preapproval_id || c.mp_estado === 'cancelled') return json({ ok: true, nada: true })
  await cancelar(sql, token, c.mp_preapproval_id)
  return json({ ok: true })
}))
