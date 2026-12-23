import type { MovimientoConDetalle } from '@/features/analitica/api'

// La plata de un campo antes y después de hoy, para preguntar qué se hace con ella
// al eliminarlo. Sin React ni red.

export type Tramo = {
  cuantos: number
  sale: number
  entra: number
  /** Los pactados en kilos o dólares, que todavía no tienen pesos. */
  sinPesos: number
  vencidos: number
  desde: string | null
  hasta: string | null
}

const vacio = (): Tramo => ({ cuantos: 0, sale: 0, entra: 0, sinPesos: 0, vencidos: 0, desde: null, hasta: null })

/** Lo ya pagado o cobrado, y lo que falta. Lo anulado no cuenta. */
export function plataDelCampo(movs: MovimientoConDetalle[], campoId: string, hoy: string): { pagado: Tramo; falta: Tramo } {
  const pagado = vacio()
  const falta = vacio()
  for (const m of movs) {
    if (m.campo_id !== campoId || m.estado === 'anulado') continue
    const ya = m.estado === 'liquidado'
    const t = ya ? pagado : falta
    const fecha = (ya ? m.fecha_cobro_pago : m.fecha_vencimiento) ?? m.fecha_devengo
    const monto = Number(m.monto)
    t.cuantos++
    if (m.tipo === 'ingreso') t.entra += monto
    else t.sale += monto
    if (!(monto > 0)) t.sinPesos++
    if (!ya && fecha < hoy) t.vencidos++
    if (!t.desde || fecha < t.desde) t.desde = fecha
    if (!t.hasta || fecha > t.hasta) t.hasta = fecha
  }
  return { pagado, falta }
}

const MESES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre']

/** «Junio de 2025»: las puntas de la línea de tiempo. */
export function mesYAnio(f: string): string {
  const m = MESES[Number(f.slice(5, 7)) - 1]!
  return `${m.charAt(0).toUpperCase()}${m.slice(1)} de ${f.slice(0, 4)}`
}

/** «Lo que ya pagaste», «Lo que falta cobrar»…; con las dos, «Lo que ya pasó» y «Lo que falta». */
export function tituloDelTramo(movs: MovimientoConDetalle[], campoId: string, cual: 'pagado' | 'falta'): string {
  const suyos = movs.filter((m) => m.campo_id === campoId && m.estado === (cual === 'pagado' ? 'liquidado' : 'pendiente'))
  const sale = suyos.some((m) => m.tipo !== 'ingreso')
  const entra = suyos.some((m) => m.tipo === 'ingreso')
  if (cual === 'pagado') return sale && entra ? 'Lo que ya pasó' : entra ? 'Lo que ya cobraste' : 'Lo que ya pagaste'
  return sale && entra ? 'Lo que falta' : entra ? 'Lo que falta cobrar' : 'Lo que falta pagar'
}
