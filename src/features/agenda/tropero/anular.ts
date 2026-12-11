import type { Vencimiento } from '@/features/agenda/api'
import { tituloDe } from './agenda'

/**
 * Anular lo pendiente desde la Agenda (AGE-02, auditoría del 7/12): un pago o un cobro que se
 * anotó por error o que se canceló. Antes sólo se podía «Ya lo pagué», y para sacarlo había que
 * ir a Plata › Movimientos › detalle. Anular no borra: el movimiento pasa a `anulado`, sale de la
 * Agenda y deja de contar en Plata (lo mismo que «Anular este movimiento» en Plata).
 *
 * Sólo lo pendiente: lo ya pagado sigue con «volver a pendiente» y, si hay que anularlo, se hace
 * desde Plata, que es donde cuenta.
 */
export const sePuedeAnular = (v: Vencimiento, carga: boolean): boolean => carga && v.estado === 'pendiente'

/** Lo que dicen el link, la pregunta y el aviso al anular un pendiente. */
export function textosAnular(v: Vencimiento): { boton: string; pregunta: string; listo: string; detalle: string } {
  const cobro = v.tipo === 'ingreso'
  const cosa = cobro ? 'cobro' : 'pago'
  // Una cuota de una serie (el alquiler, una compra en cuotas): se anula sólo esa.
  const cuota = v.serieId ? ' Es sólo esta cuota: las demás siguen en la Agenda.' : ''
  return {
    boton: `Anular este ${cosa}`,
    pregunta: `¿Lo anulás? Sale de la Agenda y no va a contar en Plata.${cuota}`,
    listo: `Listo: anulaste ${tituloDe(v).toLowerCase()}`,
    detalle: 'Ya no está en la Agenda ni cuenta en Plata.',
  }
}
