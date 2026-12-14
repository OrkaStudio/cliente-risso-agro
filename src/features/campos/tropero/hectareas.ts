// La caja de hectáreas de «Corregir el campo» (CAM-04, auditoría del 7/12).

/** Las hectáreas como se escriben en la caja: «1250,5», vacía si no hay dato. */
export function textoHectareas(n: number | string | null | undefined): string {
  if (n == null || n === '') return ''
  const v = Number(n)
  return Number.isFinite(v) ? String(v).replace('.', ',') : ''
}

/**
 * Lo escrito en la caja de hectáreas: null si está vacía, NaN si no es un número.
 * Se escribe como en la Argentina: coma decimal y punto de miles («1.250,5»).
 * Sin coma, un punto seguido de tres cifras es de miles («1.250» = 1250 ha, no 1,25),
 * y cualquier otro punto es decimal («12.5» = 12,5).
 */
export function leerHectareas(texto: string): number | null {
  const t = texto.trim().replace(/\s/g, '')
  if (t === '') return null
  let limpio: string
  if (t.includes(',')) limpio = t.replace(/\./g, '').replace(',', '.')
  else if (/^\d{1,3}(\.\d{3})+$/.test(t)) limpio = t.replace(/\./g, '')
  else limpio = t
  return /^\d+(\.\d+)?$/.test(limpio) ? Number(limpio) : Number.NaN
}


/** Hectáreas para leer de un vistazo: sin decimales desde 10 ha (60,4 → 60), con uno por debajo (2,7). */
export function haCorta(n: number): string {
  return (Math.abs(n) >= 10 ? Math.round(n) : Math.round(n * 10) / 10).toLocaleString('es-AR', { maximumFractionDigits: 1 })
}

/**
 * Lo que suman los potreros contra el total del campo (TRO-79: manda el total cargado, se cruza con la suma).
 * Corto, como aviso (Lau, 14/12): lo fuerte va en negrita y el detalle al lado.
 */
export function cruceHectareas(
  total: number | null,
  potreros: (number | null)[],
): { tipo: 'coincide' | 'falta' | 'sobra'; fuerte: string; detalle?: string } | null {
  const has = potreros.filter((h): h is number => h != null && h > 0)
  if (total == null || !Number.isFinite(total) || total <= 0 || has.length === 0) return null
  const suma = Math.round(has.reduce((t, h) => t + h, 0) * 10) / 10
  const dif = Math.round((total - suma) * 10) / 10
  const cuantos = has.length === 1 ? 'El potrero suma' : `Los ${has.length} potreros suman`
  if (Math.abs(dif) < 0.5) return { tipo: 'coincide', fuerte: `${cuantos} lo mismo`, detalle: `${haCorta(total)} ha` }
  if (dif > 0) return { tipo: 'falta', fuerte: `${haCorta(dif)} ha sin potrero`, detalle: `los potreros suman ${haCorta(suma)}` }
  return { tipo: 'sobra', fuerte: `Los potreros suman ${haCorta(-dif)} ha de más`, detalle: `${haCorta(suma)} ha` }
}

/**
 * El borde dibujado mide otra cosa que el total cargado: se avisa con lo que mide, para corregir
 * uno de los dos. Hace falta 1 ha y un 2 % de diferencia (los bordes a mano nunca dan exacto).
 */
export function bordeDistinto(total: number | null, borde: number | null): number | null {
  if (total == null || borde == null || !(total > 0) || !(borde > 0)) return null
  const dif = Math.abs(borde - total)
  return dif >= 1 && dif / total >= 0.02 ? Math.round(borde * 10) / 10 : null
}
