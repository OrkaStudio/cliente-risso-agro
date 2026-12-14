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

const ha = (n: number) => n.toLocaleString('es-AR', { maximumFractionDigits: 1 })

/** Lo que suman los potreros contra el total del campo (TRO-79: manda el total cargado, se cruza con la suma). */
export function cruceHectareas(total: number | null, potreros: (number | null)[]): { tipo: 'coincide' | 'falta' | 'sobra'; texto: string } | null {
  const has = potreros.filter((h): h is number => h != null && h > 0)
  if (total == null || !Number.isFinite(total) || total <= 0 || has.length === 0) return null
  const suma = Math.round(has.reduce((t, h) => t + h, 0) * 10) / 10
  const dif = Math.round((total - suma) * 10) / 10
  if (Math.abs(dif) < 0.5)
    return { tipo: 'coincide', texto: has.length <= 6 ? `Coincide con los potreros: ${has.map(ha).join(' + ')} = ${ha(suma)} ha.` : `Coincide con lo que suman los potreros: ${ha(suma)} ha.` }
  if (dif > 0) return { tipo: 'falta', texto: `Los potreros suman ${ha(suma)} ha: ${dif === 1 ? 'queda 1 ha' : `quedan ${ha(dif)} ha`} sin potrero.` }
  return { tipo: 'sobra', texto: `Los potreros suman ${ha(suma)} ha, ${ha(-dif)} más que el campo. Revisá el total o las hectáreas de algún potrero.` }
}
