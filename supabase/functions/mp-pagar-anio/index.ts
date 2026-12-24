// Edge function: mp-pagar-anio (TASK-083, 24/12)
//
// El año de una vez en Mercado Pago. La base arma la orden con el monto fijo por 48 horas y acá se
// crea el link. Se confirma solo cuando Mercado Pago avisa (mp-webhook, tipo «payment»).
//
// Secretos: MP_ACCESS_TOKEN y APP_URL.
import { armarPagoDelAnio } from '../_shared/cobro/mercado-pago.ts'
import { asegurarCotizacion } from '../_shared/cobro/cotizacion.ts'
import { atender, json } from '../_shared/cobro/sesion.ts'
import { base, mp } from '../_shared/cobro/mp.ts'

Deno.serve(atender('mp-pagar-anio', async (quien, token) => {
  const sql = base()
  await asegurarCotizacion(sql)
  const [o] = await sql<{ id: string; monto: string; vence_at: Date; nombre: string }[]>`
    select o.id, o.monto, o.vence_at, e.nombre from interno.crear_orden(${quien.id}::uuid, 'mp_unico') o join public.empresa e on e.id = o.empresa_id`
  const p = await mp<{ init_point: string }>(token, 'POST', '/checkout/preferences', armarPagoDelAnio({
    orden: o.id, nombre: o.nombre, monto: Number(o.monto), vence: new Date(o.vence_at).toISOString(), appUrl: Deno.env.get('APP_URL') ?? 'https://app.troppero.com',
  }))
  return json({ url: p.init_point })
}))
