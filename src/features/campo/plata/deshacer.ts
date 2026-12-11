import type { EstadoPlata } from './db'
import type { TipoMov } from './api'

/**
 * Cómo se deshace lo recién guardado en el celular (auditoría del 7/12, MOV-05): si todavía
 * está en el teléfono (o no pudo subir), se borra de la cola y nunca existió; si ya subió,
 * se anula (deja de contar y queda el rastro, igual que anular en la compu).
 */
export function comoDeshacer(estado: EstadoPlata | undefined): 'borrar' | 'anular' | 'nada' {
  if (estado === 'pendiente' || estado === 'error') return 'borrar'
  if (estado === 'sincronizada') return 'anular'
  return 'nada'
}

const pesos = (n: number) => `$${n.toLocaleString('es-AR')}`

/** El aviso de lo que se acaba de guardar: qué fue, cuánto, en qué, de qué campo y dónde quedó. */
export function textoGuardado(x: { tipo: TipoMov; monto: number; categoria: string; descripcion: string | null; campo: string | null; estado: EstadoPlata }): { titulo: string; monto: string; detalle: string; donde: string } {
  const gasto = x.tipo === 'gasto'
  return {
    titulo: gasto ? 'Gasto guardado' : 'Ingreso guardado',
    monto: `${gasto ? '−' : '+'}${pesos(x.monto)}`,
    detalle: [x.categoria, x.descripcion, x.campo].filter(Boolean).join(' · '),
    donde:
      x.estado === 'sincronizada'
        ? 'Ya está en Plata.'
        : x.estado === 'error'
          ? 'No pudo subir: quedó en la lista de problemas.'
          : 'Quedó en el teléfono: sube solo cuando haya señal.',
  }
}

/** Lo que se dice después de deshacer. */
export function textoDeshecho(como: 'borrar' | 'anular' | 'nada'): string {
  if (como === 'anular') return 'Listo, lo anulaste: ya no cuenta en Plata ni en la Agenda.'
  if (como === 'borrar') return 'Listo, lo deshiciste: no se guardó.'
  return 'Ya no estaba en este teléfono: si hace falta, anulalo desde la lista de movimientos.'
}
