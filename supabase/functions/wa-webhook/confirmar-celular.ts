// El toque en «Sí, soy yo» / «No fui yo» de la plantilla que confirma un celular (24/12). Llega firmado por Meta: que
// lo mande ese número prueba que es suyo. Con el «Sí» sale, al mismo WhatsApp, el link para elegir la contraseña.
// Vale para quien todavía no tiene cuenta: se atiende antes de mirar si el número está vinculado.
import { leerBotonConfirmar, leerMensajeAcceso, MAX_POR_MENSAJE, mensajeDelToque, type Respuesta, sha256, tokenNuevo, VALE_MINUTOS } from '../_shared/acceso/confirmar.ts'
import * as db from './db.ts'
import * as meta from './meta.ts'

const app = () => (Deno.env.get('APP_URL')?.trim() || 'https://app.troppero.com').replace(/\/$/, '')

async function anotar(id: string, telefono: string, si: boolean): Promise<Respuesta> {
  return await db.sql.begin(async (tx): Promise<Respuesta> => {
    const [p] = await tx<{ celular: string; usada: boolean; rechazada: boolean; vencido: boolean }[]>`
      select celular, usada_at is not null as usada, no_at is not null as rechazada, vence_at <= now() as vencido
      from interno.confirmacion_celular where id = ${id} for update`
    // El id viaja en el botón: sólo vale si lo toca el número al que se le mandó.
    if (!p || p.celular !== telefono) return { tipo: 'ajeno' }
    if (p.usada) return { tipo: 'usado', app: app() }
    if (!si) {
      // También sirve para arrepentirse de un «Sí»: el link que haya salido deja de valer.
      await tx`update interno.confirmacion_celular set no_at = now(), clave_hash = null, clave_vence_at = null where id = ${id}`
      return { tipo: 'no' }
    }
    if (p.vencido || p.rechazada) return { tipo: 'vencido' }
    const token = tokenNuevo()
    await tx`update interno.confirmacion_celular set si_at = now(), clave_hash = ${await sha256(token)},
      clave_vence_at = now() + ${`${VALE_MINUTOS} minutes`}::interval where id = ${id}`
    return { tipo: 'link', url: `${app()}/login/elegir/${token}`, app: app(), cambio: false }
  })
}

/** Escribió quien ya tiene cuenta: el número es suyo (lo firma Meta) y el link vuelve a ese mismo chat. */
async function porMensaje(telefono: string, motivo: 'recuperar' | 'invitacion'): Promise<Respuesta> {
  return await db.sql.begin(async (tx): Promise<Respuesta> => {
    await tx`select pg_advisory_xact_lock(hashtext('confirmacion_celular'), hashtext(${telefono}))`
    const [u] = await tx`select 1 from auth.users where phone = ${telefono} and phone_confirmed_at is not null and deleted_at is null`
    if (!u) return { tipo: 'sin-cuenta', app: app() }
    const [c] = await tx<{ n: number }[]>`select count(*)::int as n from interno.confirmacion_celular
      where celular = ${telefono} and por_mensaje and creada_at > now() - interval '1 hour'`
    if (c!.n >= MAX_POR_MENSAJE) return { tipo: 'muchos' }
    // Pidió sumarse: la última invitación que le mandaron a ese número. Sin ninguna, sólo elige la contraseña.
    const [i] = motivo === 'invitacion'
      ? await tx<{ token: string }[]>`select token from public.invitacion where celular = ${telefono} and acceso <> 'whatsapp'
          and aceptada_at is null and rechazada_at is null and vence_at > now() order by creada_at desc limit 1`
      : []
    const token = tokenNuevo()
    await tx`insert into interno.confirmacion_celular (celular, motivo, invitacion_token, por_mensaje, si_at, clave_hash, clave_vence_at)
      values (${telefono}, ${i ? 'invitacion' : 'recuperar'}, ${i?.token ?? null}, true, now(), ${await sha256(token)}, now() + ${`${VALE_MINUTOS} minutes`}::interval)`
    return { tipo: 'link', url: `${app()}/login/elegir/${token}`, app: app(), cambio: !i }
  })
}

/** true si el mensaje era ese toque, o quien ya tiene cuenta pidiendo entrar (y ya quedó contestado). */
export async function atenderConfirmacion(m: { from: string; type?: string; text?: { body: string }; button?: { payload: string } }): Promise<boolean> {
  const b = leerBotonConfirmar(m.button?.payload)
  const pide = m.type === 'text' ? leerMensajeAcceso(m.text?.body) : null
  if (!b && !pide) return false
  const r = b ? await anotar(b.id, m.from, b.si) : await porMensaje(m.from, pide!)
  const { wamid, cuerpo } = await meta.enviar(m.from, mensajeDelToque(r))
  // El link no queda guardado en el registro de mensajes.
  const registro = r.tipo === 'link' ? JSON.parse(JSON.stringify(cuerpo).replaceAll(r.url, `${app()}/login/elegir/…`)) as unknown : cuerpo
  await db.guardarSaliente({ wamid, telefono: m.from, vinculo: null, cuerpo: registro })
  return true
}
