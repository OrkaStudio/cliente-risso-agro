// El rastro de lo anulado (auditoría del 7/12, PLA-05). Anular no borra: el movimiento deja de
// contar en Plata y en la Agenda, y queda en Movimientos › Anulados con quién y cuándo lo anuló.
// Quién y cuándo los anota la base al anular (migración 20261211120000); lo anulado antes de
// esa migración no los tiene y se muestra como «Anulado», sin inventarlos.
import { cuandoAR } from '@/components/tropero/autor-datos'

/** Lo mínimo de un movimiento para decir su rastro. Los dos campos pueden faltar antes de la migración. */
type Anulable = {
  fecha_devengo: string
  fecha_cobro_pago: string | null
  anulado_at?: string | null
  anulado_por?: string | null
}

const fechaDe = (m: Anulable) => m.fecha_cobro_pago ?? m.fecha_devengo

/** Lo último que se anuló, primero; lo que no tiene fecha de anulación, al final, por su fecha. */
export function ordenarAnulados<T extends Anulable>(xs: T[]): T[] {
  return [...xs].sort((a, b) => (b.anulado_at ?? '').localeCompare(a.anulado_at ?? '') || fechaDe(b).localeCompare(fechaDe(a)))
}

export type Rastro = { quien: string | null; cuando: string | null; texto: string }

/**
 * Quién lo anuló y cuándo, para la fila y el panel: «Lo anuló Lau el 10/12 a las 21:15».
 * `nombreDe` es el de `useNombres` (siempre el nombre, también lo propio).
 */
export function rastroDeAnulado(m: Anulable, nombreDe: (userId: string) => string): Rastro {
  const quien = m.anulado_por ? nombreDe(m.anulado_por) : null
  const c = cuandoAR(m.anulado_at)
  const cuando = c ? `el ${c.slice(0, 5)} a las ${c.slice(6)}` : null
  const texto = quien && cuando ? `Lo anuló ${quien} ${cuando}` : cuando ? `Anulado ${cuando}` : quien ? `Lo anuló ${quien}` : 'Anulado'
  return { quien, cuando, texto }
}
