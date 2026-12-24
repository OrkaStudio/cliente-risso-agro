// Edge function: mp-suscribir (COB-05; rehecha el 24/12, TASK-083)
//
// El dueño elige pagar por mes, o cambiar la tarjeta. Crea un plan de Mercado Pago sólo para esta
// cuenta y devuelve su link, donde pone la tarjeta. No pide el mail. La suscripción nace cuando la
// pone (mp-webhook), y recién ahí se corta la anterior: si abandona a mitad, no cambia nada.
//
// Quién pide lo dice Supabase Auth; qué cuenta y cuánto, la base. Nada sale del cuerpo del pedido.
//
// Secretos: MP_ACCESS_TOKEN y APP_URL (https://app.troppero.com).
import { armarPlan } from '../_shared/cobro/mercado-pago.ts'
import { asegurarCotizacion } from '../_shared/cobro/cotizacion.ts'
import { atender, json } from '../_shared/cobro/sesion.ts'
import { base, mp } from '../_shared/cobro/mp.ts'

type Cuenta = { empresa_id: string; nombre: string; monto: string | null; tipo_precio: string; pagado_hasta: Date | null; prueba_hasta: Date | null; mp_estado: string | null; estado: string }

Deno.serve(atender('mp-suscribir', async (quien, token, cuerpo) => {
  const sql = base()
  await asegurarCotizacion(sql)
  const [c] = await sql<Cuenta[]>`select p.*, interno.estado_de_cuenta(p.empresa_id) as estado from interno.preparar_suscripcion(${quien.id}::uuid) p`
  if (c.estado === 'exenta') return json({ error: 'Esta cuenta no paga: no hace falta suscribirse.' }, 409)
  if (c.estado === 'baja') return json({ error: 'La cuenta tiene la baja pedida. Deshacela antes de pagar.' }, 409)
  if (c.estado === 'en_revision') return json({ error: 'Ya estamos revisando tu comprobante.' }, 409)
  if (!c.monto) return json({ error: 'No pudimos calcular el precio en pesos. Probá de nuevo en un rato.' }, 503)
  // Con la suscripción andando, otra sólo si quiere cambiar la tarjeta. Si el cobro no salió, pagar es eso mismo.
  if (c.mp_estado === 'authorized' && c.estado !== 'pago_pendiente' && c.estado !== 'pausada' && cuerpo.cambiarTarjeta !== true)
    return json({ error: 'Ya tenés la suscripción activa.' }, 409)

  // Lo que ya está pago o gratis no se cobra dos veces.
  const hasta = c.pagado_hasta ?? c.prueba_hasta
  const plan = await mp<{ id: string; init_point: string }>(token, 'POST', '/preapproval_plan', armarPlan({
    empresaId: c.empresa_id, nombre: c.nombre, monto: Number(c.monto), cobraDesde: hasta && new Date(hasta).toISOString(),
    ahora: new Date(), appUrl: Deno.env.get('APP_URL') ?? 'https://app.troppero.com',
  }))
  await sql`select interno.guardar_plan_mp(${plan.id}, ${c.empresa_id}::uuid, ${c.monto}, ${c.tipo_precio})`
  return json({ url: plan.init_point })
}))
