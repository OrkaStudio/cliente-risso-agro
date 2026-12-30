/** Dónde está hoy entre un pago y el otro. Sin React, para probarlo. */
export type Recorrido = { tramos: number; hechos: number; parte: number; inicio: Date; /** `false`: renovó antes y ese período no arrancó. */ empezo: boolean }

const DIA = 86_400_000

/** Por mes, un tramo por día; por año, uno por mes. `parte`: de 0 (recién pagó) a 1 (hoy se renueva). */
export function recorrido(hasta: string, periodo: 'mes' | 'anio' | 'prueba', ahora: Date = new Date()): Recorrido {
  const fin = new Date(hasta)
  const inicio = new Date(fin)
  if (periodo === 'prueba') inicio.setTime(fin.getTime() - 30 * DIA)
  else {
    // El 31 menos un mes no puede caer en el mes que sigue: se queda en el último día.
    inicio.setMonth(fin.getMonth() - (periodo === 'anio' ? 12 : 1))
    if (inicio.getDate() !== fin.getDate()) inicio.setDate(0)
  }
  const parte = Math.min(1, Math.max(0, (ahora.getTime() - inicio.getTime()) / (fin.getTime() - inicio.getTime())))
  const tramos = periodo === 'anio' ? 12 : Math.round((fin.getTime() - inicio.getTime()) / DIA)
  return { tramos, hechos: Math.floor(parte * tramos + 1e-6), parte, inicio, empezo: inicio <= ahora }
}
