import type { Vencimiento } from '@/features/agenda/api'
import { pendiente } from './agenda'

/**
 * Lo vencido sin marcar, separado (AGE-04, auditoría del 7/12): «¿Ya pagaste esto?»
 * lista sólo pagos y «¿Ya cobraste esto?» sólo cobros. Antes un solo panel con el
 * título de pagar mezclaba los dos.
 */
export type QueRevisar = 'pagos' | 'cobros'

/** Lo vencido sin marcar, del más viejo al más nuevo, en pagos y cobros. */
export function vencidosSinMarcar(items: Vencimiento[], hoy: string): Record<QueRevisar, Vencimiento[]> {
  const vencidos = items.filter((v) => pendiente(v) && v.fechaVencimiento! < hoy).sort((a, b) => a.fechaVencimiento!.localeCompare(b.fechaVencimiento!))
  return { pagos: vencidos.filter((v) => v.tipo !== 'ingreso'), cobros: vencidos.filter((v) => v.tipo === 'ingreso') }
}

/**
 * Qué abre `?revisar=` del link: `pagos` o `cobros`; el viejo `1` (o cualquier otro
 * valor) abre los pagos si hay, si no los cobros. Sin el parámetro, nada.
 */
export function queRevisarDe(param: string | null, cuantos: Record<QueRevisar, number>): QueRevisar | null {
  if (param === null) return null
  if (param === 'pagos' || param === 'cobros') return param
  return cuantos.pagos > 0 || cuantos.cobros === 0 ? 'pagos' : 'cobros'
}

/** Los textos de cada panel, para que ninguno hable del otro. */
export function textosRevisar(que: QueRevisar) {
  const pago = que === 'pagos'
  return {
    titulo: pago ? '¿Ya pagaste esto?' : '¿Ya cobraste esto?',
    bajada: pago
      ? 'Vencieron y no los marcaste como pagados. Lo que tildes queda en Plata con la fecha en que vencía.'
      : 'Vencieron y no los marcaste como cobrados. Lo que tildes queda en Plata con la fecha en que vencía.',
    vacio: pago ? 'Listo: no queda ningún pago vencido sin marcar.' : 'Listo: no queda ningún cobro vencido sin marcar.',
    marcar: (n: number) => (pago ? `Sí, ya ${n === 1 ? 'lo pagué' : 'los pagué'}: marcar ${n}` : `Sí, ya ${n === 1 ? 'lo cobré' : 'los cobré'}: marcar ${n}`),
    tildar: pago ? 'Tildá lo que ya pagaste' : 'Tildá lo que ya cobraste',
    listo: (n: number) => (pago ? (n === 1 ? 'marcaste 1 pago vencido' : `marcaste ${n} pagos vencidos`) : n === 1 ? 'marcaste 1 cobro vencido' : `marcaste ${n} cobros vencidos`),
  }
}

/** El botón del encabezado de la Agenda: cuántos hay de cada uno. */
export function avisoVencidos(que: QueRevisar, n: number): string {
  if (que === 'pagos') return n === 1 ? '1 pago vencido sin marcar' : `${n} pagos vencidos sin marcar`
  return n === 1 ? '1 cobro vencido sin marcar' : `${n} cobros vencidos sin marcar`
}

/** Desde un panel, el link al otro cuando también tiene cosas. */
export function avisoDelOtro(que: QueRevisar, n: number): string {
  if (que === 'pagos') return n === 1 ? 'También hay 1 cobro vencido sin marcar' : `También hay ${n} cobros vencidos sin marcar`
  return n === 1 ? 'También hay 1 pago vencido sin marcar' : `También hay ${n} pagos vencidos sin marcar`
}
