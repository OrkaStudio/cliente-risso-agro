/**
 * La fecha de alta en Configuración (CFG-02, auditoría del 7/12).
 *
 * Tu cuenta, Plan y Personas mostraban fechas distintas: Tu cuenta tomaba el alta del
 * usuario en Auth (14/7, antes de que existiera la empresa), Plan la de la empresa y
 * Personas la de cada membresía (las dos del 6/8). Además se formateaban en la zona
 * del navegador: con el navegador en UTC, un alta de la noche se veía al día siguiente
 * (el QA vio «14 de julio» y después «15 de julio»).
 *
 * Ahora las tres leen fechas de la cuenta (empresa o membresía) y se muestran siempre
 * en hora de Argentina, como el día del calendario del productor.
 */

const ZONA = 'America/Argentina/Buenos_Aires'

const MES_CORTO = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic']

/** Día, mes (1-12) y año de un instante, en hora de Argentina. Null si no es una fecha. */
function partes(iso: string): { dia: number; mes: number; anio: number } | null {
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return null
  const p = new Intl.DateTimeFormat('en-US', { timeZone: ZONA, day: 'numeric', month: 'numeric', year: 'numeric' }).formatToParts(d)
  const n = (t: Intl.DateTimeFormatPartTypes) => Number(p.find((x) => x.type === t)?.value)
  return { dia: n('day'), mes: n('month'), anio: n('year') }
}

/** «6 de agosto de 2026». */
export function fechaLarga(iso: string): string | null {
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return null
  return d.toLocaleDateString('es-AR', { timeZone: ZONA, day: 'numeric', month: 'long', year: 'numeric' })
}

/** «desde el 6 de ago». */
export function desdeCorto(iso: string): string | null {
  const p = partes(iso)
  return p ? `desde el ${p.dia} de ${MES_CORTO[p.mes - 1]}` : null
}

/** «6/8»: la fecha corta, para que en el celular entre en el renglón. */
export function desdeNumero(iso: string): string | null {
  const p = partes(iso)
  return p ? `${p.dia}/${p.mes}` : null
}
