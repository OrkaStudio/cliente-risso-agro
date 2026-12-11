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
