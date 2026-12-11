import type { MovimientoConDetalle } from '@/features/analitica/api'
import type { Database } from '@/lib/supabase/types'
import { ymd } from '@/lib/fecha'

type Tipo = Database['public']['Enums']['tipo_movimiento']

/**
 * ¿Ya está anotado? (PLA-03, auditoría del 7/12: «QA dup» de $5.555 se guardó dos veces sin
 * ningún aviso, causa probable de la factura doble de PLA-02). Mismo criterio que el bot de
 * WhatsApp (ronda 7, `wa-webhook/asistente-herramientas.ts`): lo mismo que salió o entró, por el
 * mismo monto y en la misma categoría, con fecha en los 7 días anteriores (o el mismo día).
 * Sólo avisa: nunca bloquea (D13, «sugiere, no impone»).
 */
export const DIAS_REPETIDO = 7

export type Nuevo = { tipo: Tipo; monto: number; categoriaId: string; fecha: string }

const restarDias = (f: string, n: number) => {
  const [y, m, d] = f.split('-').map(Number) as [number, number, number]
  return ymd(new Date(y, m - 1, d - n))
}

/** El más reciente que se parece al nuevo, o null. Lo anulado no cuenta. */
export function buscarRepetido(movs: readonly MovimientoConDetalle[], nuevo: Nuevo): MovimientoConDetalle | null {
  if (!nuevo.fecha || !nuevo.categoriaId || !(nuevo.monto > 0)) return null
  const desde = restarDias(nuevo.fecha, DIAS_REPETIDO)
  let elegido: MovimientoConDetalle | null = null
  for (const m of movs) {
    if (m.estado === 'anulado' || m.tipo !== nuevo.tipo || m.categoria_id !== nuevo.categoriaId) continue
    if (Math.abs(Number(m.monto) - nuevo.monto) >= 0.005) continue
    if (m.fecha_devengo < desde || m.fecha_devengo > nuevo.fecha) continue
    if (!elegido || m.created_at > elegido.created_at) elegido = m
  }
  return elegido
}

/** «hoy a las 17:15», «ayer a las 9:02» o «el 3/12»: cuándo se anotó (hora del teléfono). */
export function cuandoSeAnoto(createdAt: string, ahora: Date = new Date()): string {
  const d = new Date(createdAt)
  if (Number.isNaN(d.getTime())) return 'antes'
  const hora = `${d.getHours()}:${String(d.getMinutes()).padStart(2, '0')}`
  const dia = ymd(d)
  if (dia === ymd(ahora)) return `hoy a las ${hora}`
  if (dia === restarDias(ymd(ahora), 1)) return `ayer a las ${hora}`
  return `el ${d.getDate()}/${d.getMonth() + 1}`
}

/** El aviso: qué hay anotado igual y cómo seguir. */
export function textoRepetido(m: MovimientoConDetalle, ahora: Date = new Date()): string {
  const monto = `$${Math.round(Number(m.monto)).toLocaleString('es-AR')}`
  const en = m.categoria?.nombre ? ` en ${m.categoria.nombre}` : ''
  const lugar = m.campo?.nombre ? `, ${m.campo.nombre}` : ''
  const detalle = m.descripcion?.trim() ? ` («${m.descripcion.trim().split(' · ')[0]}»)` : ''
  return `Ya hay uno igual, anotado ${cuandoSeAnoto(m.created_at, ahora)}: ${monto}${en}${lugar}${detalle}. Si es otro, tocá de nuevo para anotarlo.`
}
