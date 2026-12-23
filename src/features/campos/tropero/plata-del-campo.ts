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

/** «Diciembre de 2026», «Marzo a diciembre de 2026», «Noviembre de 2026 a mayo de 2030». */
export function rangoDeMeses(desde: string | null, hasta: string | null): string {
  if (!desde || !hasta) return ''
  const mes = (f: string) => MESES[Number(f.slice(5, 7)) - 1]!
  const [a, b] = [desde.slice(0, 4), hasta.slice(0, 4)]
  const t = desde.slice(0, 7) === hasta.slice(0, 7) ? `${mes(desde)} de ${a}` : a === b ? `${mes(desde)} a ${mes(hasta)} de ${a}` : `${mes(desde)} de ${a} a ${mes(hasta)} de ${b}`
  return t.charAt(0).toUpperCase() + t.slice(1)
}

/** «Lo que ya pagaste», «Lo que falta cobrar»…: según haya salidas, entradas o las dos. */
export function tituloDelTramo(movs: MovimientoConDetalle[], campoId: string, cual: 'pagado' | 'falta'): string {
  const suyos = movs.filter((m) => m.campo_id === campoId && m.estado === (cual === 'pagado' ? 'liquidado' : 'pendiente'))
  const sale = suyos.some((m) => m.tipo !== 'ingreso')
  const entra = suyos.some((m) => m.tipo === 'ingreso')
  if (cual === 'pagado') return `Lo que ya ${sale && entra ? 'pagaste y cobraste' : entra ? 'cobraste' : 'pagaste'}`
  return `Lo que falta ${sale && entra ? 'pagar y cobrar' : entra ? 'cobrar' : 'pagar'}`
}
