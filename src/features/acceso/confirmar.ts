// Lo que la app le pide a la función confirmar-celular (canal «boton»). Las reglas viven en el servidor
// (supabase/functions/_shared/acceso/confirmar.ts); acá sólo se traduce lo que contesta a lo que muestra cada pantalla.
import { VERSION_LEGALES } from '@/features/legales/textos'
import { avisarError } from '@/lib/errores'
import { supabase } from '@/lib/supabase/client'
import type { ErrorAlPedir } from './reglas'

export type Motivo = 'alta' | 'invitacion' | 'recuperar'
export type DatosPedido = { motivo: Motivo; celular: string; nombre?: string; apellido?: string; mail?: string; invitacion?: string }

async function llamar(cuerpo: Record<string, unknown>): Promise<Record<string, unknown> | 'sin-senal' | null> {
  const { data, error } = await supabase.functions.invoke('confirmar-celular', { body: cuerpo })
  if (error) {
    avisarError('acceso', error)
    return error.name === 'FunctionsFetchError' ? 'sin-senal' : null
  }
  const r = data as Record<string, unknown>
  if (r?.estado === 'error') avisarError('acceso', { message: `confirmar-celular no pudo (${String(cuerpo.accion)})` })
  return r
}

/** Traduce la respuesta de «pedir». */
export function resultadoDePedir(r: Record<string, unknown> | 'sin-senal' | null): { ok: true; id: string; boton?: string } | { ok: false; error: ErrorAlPedir } {
  const falla = (error: ErrorAlPedir) => ({ ok: false as const, error })
  if (r === 'sin-senal') return falla({ tipo: 'sin-senal' })
  switch (r?.estado) {
    case 'enviado':
      return { ok: true, id: String(r.id), boton: typeof r.boton === 'string' ? r.boton : undefined }
    case 'sin-cuenta':
      return falla({ tipo: 'sin-cuenta' })
    case 'ya-tiene-cuenta':
      return falla({ tipo: 'ya-tiene-cuenta' })
    case 'esperar':
      return falla({ tipo: 'esperar', segundos: Number(r.segundos) || 60 })
    case 'limite':
      return falla({ tipo: 'otro', mensaje: 'Ya salieron varios mensajes. Esperá una hora y probá de nuevo, o escribinos.' })
    case 'invitacion-no-sirve':
      return falla({ tipo: 'otro', mensaje: 'Esta invitación ya no sirve. Pedile al dueño que te mande una nueva.' })
    default:
      return falla({ tipo: 'otro', mensaje: 'No pudimos mandar el WhatsApp. Probá de nuevo en un rato.' })
  }
}

/** Manda el WhatsApp con el botón que confirma; `boton` es lo que dice, según la plantilla que aprobó Meta. */
export async function pedirConfirmacion(p: DatosPedido) {
  return resultadoDePedir(await llamar({ accion: 'pedir', ...p, ...(p.motivo === 'recuperar' ? {} : { legales: VERSION_LEGALES }) }))
}

export type EstadoPedido = 'esperando' | 'tocado' | 'listo' | 'rechazado' | 'vencido'
/** En qué anda el pedido. null: no se pudo saber (se vuelve a preguntar). */
export async function estadoDelPedido(id: string): Promise<EstadoPedido | null> {
  const r = await llamar({ accion: 'estado', id })
  return r && r !== 'sin-senal' && typeof r.estado === 'string' && r.estado !== 'error' ? (r.estado as EstadoPedido) : null
}

export type Link = { tipo: 'vale'; celular: string; motivo: Motivo } | { tipo: 'usado'; celular: string } | { tipo: 'vencido' } | { tipo: 'sin-senal' }
/** ¿El link para elegir la contraseña todavía vale? */
export async function verLink(token: string): Promise<Link> {
  const r = await llamar({ accion: 'ver', token })
  if (r === 'sin-senal' || !r) return { tipo: 'sin-senal' }
  if (r.estado === 'vale') return { tipo: 'vale', celular: `+${String(r.celular)}`, motivo: r.motivo as Motivo }
  if (r.estado === 'usado') return { tipo: 'usado', celular: `+${String(r.celular)}` }
  return r.estado === 'vencido' ? { tipo: 'vencido' } : { tipo: 'sin-senal' }
}

/** Guarda la contraseña con el link del WhatsApp. */
export async function elegirConLink(token: string, contrasena: string): Promise<
  { tipo: 'listo'; celular: string; motivo: Motivo; invitacion: string | null } | { tipo: 'vencido' } | { tipo: 'fallo'; mensaje: string }
> {
  const r = await llamar({ accion: 'elegir', token, contrasena })
  if (r === 'sin-senal') return { tipo: 'fallo', mensaje: 'Sin señal. Probá de nuevo cuando tengas conexión.' }
  if (r?.estado === 'listo') return { tipo: 'listo', celular: `+${String(r.celular)}`, motivo: r.motivo as Motivo, invitacion: (r.invitacion as string | null) ?? null }
  if (r?.estado === 'vencido') return { tipo: 'vencido' }
  if (r?.estado === 'floja') return { tipo: 'fallo', mensaje: String(r.mensaje) }
  return { tipo: 'fallo', mensaje: 'No pudimos guardar la contraseña. Probá de nuevo en un rato.' }
}
