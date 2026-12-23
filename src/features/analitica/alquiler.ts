/** Los pagos de un alquiler: qué días caen y cómo se lee lo pactado. Sin red, para poder probarlo. */

/** Suma meses a 'YYYY-MM-DD'. El 31 cae el último día del mes que no lo tiene, no el 3 del siguiente. */
export function sumarMeses(fecha: string, meses: number): string {
  const [y, m, d] = fecha.split('-').map(Number) as [number, number, number]
  const ultimoDia = new Date(y, m - 1 + meses + 1, 0).getDate()
  const dt = new Date(y, m - 1 + meses, Math.min(d, ultimoDia))
  return `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}-${String(dt.getDate()).padStart(2, '0')}`
}

/** Los días de pago desde el próximo hasta que vence el contrato, inclusive (Lau, 21/12). */
export function fechasDePago(primera: string, cadaMeses: number, vence: string): string[] {
  const fechas: string[] = []
  // Siempre desde el primero: si se sumara de a uno, un 31 quedaría en 28 después de febrero.
  for (let i = 0; ; i++) {
    const f = sumarMeses(primera, i * cadaMeses)
    if (f > vence) return fechas
    fechas.push(f)
  }
}

/** El día anterior a cumplirse N años: un contrato de un año con pago mensual tiene 12 pagos, no 13. */
export function finEnAnios(desde: string, anios: number): string {
  const [y, m, d] = sumarMeses(desde, anios * 12).split('-').map(Number) as [number, number, number]
  const f = new Date(y, m - 1, d - 1)
  return `${f.getFullYear()}-${String(f.getMonth() + 1).padStart(2, '0')}-${String(f.getDate()).padStart(2, '0')}`
}

/** Los atajos de «¿Cuándo vence?»: años enteros contados desde que empezó el contrato, sin los que ya vencieron. */
export function vencimientosPosibles(desde: string, proximoPago: string): { anios: number; vence: string }[] {
  return [1, 2, 3, 5].map((anios) => ({ anios, vence: finEnAnios(desde, anios) })).filter((x) => x.vence >= proximoPago)
}

/** Si el vencimiento era un atajo («5 años»), al cambiar desde cuándo se cuenta sigue siendo de esos años. */
export function mismaDuracion(vence: string, antes: { desde: string; proximoPago: string }, ahora: { desde: string; proximoPago: string }): string {
  const n = vencimientosPosibles(antes.desde, antes.proximoPago).find((x) => x.vence === vence)?.anios
  return n ? (vencimientosPosibles(ahora.desde, ahora.proximoPago).find((x) => x.anios === n)?.vence ?? '') : vence
}
