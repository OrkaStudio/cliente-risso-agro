import type { Vencimiento } from '@/features/agenda/api'
import { nombreMes, pendiente } from './agenda'

// El alquiler en pesos que se va actualizando (Grancar, 22/12): el monto nuevo se pone una vez y vale para los
// pagos que siguen. Lo pagado no se toca, y lo pactado en kilos o dólares tampoco: ésos ya van sin pesos.

const pesos = (n: number) => `$${Math.round(n).toLocaleString('es-AR')}`
const fecha = (f: string) => `${Number(f.slice(8, 10))} de ${nombreMes(f)} de ${f.slice(0, 4)}`

export const seActualiza = (v: Vencimiento): boolean => pendiente(v) && v.monto > 0 && !!v.serieId && v.categoria === 'Alquiler de campo'

/** Los pagos del mismo alquiler que vienen después de éste y todavía faltan, del más cercano al último. */
export function losQueSiguen(v: Vencimiento, todos: Vencimiento[]): Vencimiento[] {
  if (!seActualiza(v)) return []
  return todos
    .filter((x) => x.serieId === v.serieId && seActualiza(x) && x.fechaVencimiento! > v.fechaVencimiento!)
    .sort((a, b) => a.fechaVencimiento!.localeCompare(b.fechaVencimiento!))
}

/** «de $100 a $120»; si no tenían todos el mismo, sólo a cuánto pasan. */
function deA(xs: Vencimiento[], monto: number): string {
  const iguales = xs.every((x) => Math.round(x.monto) === Math.round(xs[0]!.monto))
  return `${iguales ? `de ${pesos(xs[0]!.monto)} ` : ''}a ${pesos(monto)}`
}
const pasan = (n: number) => (n === 1 ? 'pasa' : 'pasan')

/** «Esto va a pasar», antes de confirmar. */
export function loQueVaAPasar({ v, siguen, monto, todos, pagando }: { v: Vencimiento; siguen: Vencimiento[]; monto: number; todos: boolean; pagando: boolean }): string {
  const n = siguen.length
  const desde = n ? fecha(siguen[0]!.fechaVencimiento!) : ''
  if (pagando) {
    const este = `Éste queda pagado en ${pesos(monto)}.`
    if (!n) return este
    if (!todos) return `${este} ${n === 1 ? 'El que sigue no cambia' : `Los ${n} que siguen no cambian`}.`
    return `${este} ${n === 1 ? `El que sigue, del ${desde},` : `Los ${n} que siguen, desde el ${desde},`} ${pasan(n)} ${deA(siguen, monto)}.`
  }
  if (!todos || !n) return `El del ${fecha(v.fechaVencimiento!)} pasa ${deA([v], monto)}.${n ? ` ${n === 1 ? 'El que sigue no cambia' : `Los ${n} que siguen no cambian`}.` : ''}`
  return `Los ${n + 1} pagos, desde el ${fecha(v.fechaVencimiento!)}, pasan ${deA([v, ...siguen], monto)}.`
}

/**
 * La descripción sin el monto viejo: «Alquiler Ferretti · $ 100 · hasta 31/07/2030 (cuota 2/15)» con el pago ya en
 * $120 dice «Alquiler Ferretti · hasta…». Si el monto sigue siendo el pactado, queda igual.
 */
export function descripcionAlDia(descripcion: string, monto: number | string | null): string {
  const m = / · \$ ?([\d.]+(?:,\d+)?)[^·]*(?=(?: · desde \d{2}\/\d{2}\/\d{4})? · hasta \d{2}\/\d{2}\/\d{4})/.exec(descripcion)
  if (!m) return descripcion
  const pactado = Number(m[1]!.replace(/\./g, '').replace(',', '.'))
  return Math.abs(pactado - Number(monto ?? 0)) < 1 ? descripcion : descripcion.replace(m[0], '')
}
