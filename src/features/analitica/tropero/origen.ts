import type { MovimientoConDetalle } from '@/features/analitica/api'
import { fmtCompact } from '@/features/analitica/compute'
import { nombreMes } from './plata'

// Plata transparente (TASK-080; Lau, ronda 8 A2: «los gráficos no dicen de dónde sale
// cada número»). Tocar un número abre debajo los movimientos que lo forman, sin salir
// de Plata (muestra B, elegida el 07/12). Sólo lo pagado o cobrado: lo pendiente vive
// en la Agenda.

/** Un número de Plata y los movimientos que lo forman. */
export type Origen = { clave: string; titulo: string; movs: MovimientoConDetalle[] }

export const esIngreso = (m: MovimientoConDetalle) => m.tipo === 'ingreso'
export const firmado = (m: MovimientoConDetalle) => (esIngreso(m) ? 1 : -1) * Number(m.monto)
export const conSigno = (n: number) => `${n >= 0 ? '+' : '−'}${fmtCompact(Math.abs(n))}`
const mayus = (s: string) => s.replace(/^./, (c) => c.toLocaleUpperCase('es-AR'))

/** Lo más nuevo primero; el mismo día, lo más grande. */
const ordenar = (ms: MovimientoConDetalle[]) => [...ms].sort((a, b) => (b.fecha_cobro_pago ?? '').localeCompare(a.fecha_cobro_pago ?? '') || Number(b.monto) - Number(a.monto))

/**
 * La lista de movimientos de Plata en el celular (MOV-05): lo realizado del período, lo más nuevo
 * primero y, el mismo día, lo último que se anotó arriba (lo recién guardado se ve primero).
 */
export const recientes = (doce: MovimientoConDetalle[]) =>
  [...doce].sort((a, b) => (b.fecha_cobro_pago ?? b.fecha_devengo).localeCompare(a.fecha_cobro_pago ?? a.fecha_devengo) || (b.created_at ?? '').localeCompare(a.created_at ?? ''))

/** Los orígenes de cada número de Plata. `doce` es lo realizado del período (delPeriodo). */
export const origenes = {
  entro: (doce: MovimientoConDetalle[]): Origen => ({ clave: 'entro', titulo: 'Lo que entró', movs: ordenar(doce.filter(esIngreso)) }),
  salio: (doce: MovimientoConDetalle[]): Origen => ({ clave: 'salio', titulo: 'Lo que salió', movs: ordenar(doce.filter((m) => !esIngreso(m))) }),
  resultado: (doce: MovimientoConDetalle[]): Origen => ({ clave: 'resultado', titulo: 'Todo lo que entró y salió', movs: ordenar(doce) }),
  categoria: (doce: MovimientoConDetalle[], nombre: string): Origen => ({
    clave: `cat:${nombre}`,
    titulo: nombre,
    // Igual que gastosPorCategoria: sin categoría se agrupa como «Sin categoría».
    movs: ordenar(doce.filter((m) => !esIngreso(m) && (m.categoria?.nombre ?? 'Sin categoría') === nombre)),
  }),
  campo: (doce: MovimientoConDetalle[], campoId: string, nombre: string): Origen => ({ clave: `campo:${campoId}`, titulo: nombre, movs: ordenar(doce.filter((m) => m.campo_id === campoId)) }),
  actividad: (doce: MovimientoConDetalle[], key: string, nombre: string): Origen => ({ clave: `act:${key}`, titulo: nombre, movs: ordenar(doce.filter((m) => (m.actividad ?? 'sin') === key)) }),
  /** Un mes del gráfico: lo pagado o cobrado ese mes (como mesAMes), sin importar el período elegido. */
  mes: (movs: MovimientoConDetalle[], ym: string): Origen => ({
    clave: `mes:${ym}`,
    titulo: `${mayus(nombreMes(ym))} ${ym.slice(0, 4)}`,
    movs: ordenar(movs.filter((m) => m.estado === 'liquidado' && m.fecha_cobro_pago?.slice(0, 7) === ym)),
  }),
}

/** El total como lo dice el número que se tocó: sin signo si es todo entrada o todo salida; con signo si es un neto. */
export const totalDe = (o: Origen) => {
  const suma = o.movs.reduce((s, m) => s + firmado(m), 0)
  return o.movs.every(esIngreso) || o.movs.every((m) => !esIngreso(m)) ? fmtCompact(Math.abs(suma)) : conSigno(suma)
}

