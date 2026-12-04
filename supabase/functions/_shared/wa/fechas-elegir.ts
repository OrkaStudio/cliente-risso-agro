// Fechas para elegir con un toque (ronda 7, B3: «el usuario debería poder elegir una fecha específica, decir a fin de
// mes no es lo apropiado»). WhatsApp no tiene un calendario en un mensaje común: va una lista de días concretos, con el
// día de la semana, y «Otra fecha» para escribirla. Cada una dice en cuántos días cae.

const DIA = ['Dom', 'Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb']
const iso = (d: Date) => d.toISOString().slice(0, 10)
const dia = (f: string) => new Date(f + 'T12:00:00Z')
const sumar = (f: string, n: number) => { const d = dia(f); d.setUTCDate(d.getUTCDate() + n); return iso(d) }
const finDeMes = (f: string, meses = 0) => { const d = dia(f); return iso(new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + meses + 1, 0, 12))) }
const delMes = (f: string, n: number, meses = 0) => { const d = dia(f); return iso(new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + meses, n, 12))) }
const proximo = (f: string, diaSemana: number) => { const d = dia(f), n = (diaSemana - d.getUTCDay() + 7) % 7 || 7; return sumar(f, n) }

export type FechaParaElegir = { fecha: string; titulo: string; detalle: string }

/** Hasta `max` días desde mañana: mañana, el viernes y el lunes que vienen, el 15, fin de mes y el mes siguiente. */
export function fechasParaElegir(hoy: string, max = 9): FechaParaElegir[] {
  const manana = sumar(hoy, 1)
  const candidatas: [string, string?][] = [
    [manana, 'mañana'],
    [proximo(hoy, 5)], [proximo(hoy, 1)], [sumar(hoy, 7)],
    [delMes(hoy, 15)], [finDeMes(hoy), 'fin de mes'],
    [delMes(hoy, 10, 1)], [delMes(hoy, 15, 1)], [finDeMes(hoy, 1), 'fin de mes'],
  ]
  const vistas = new Map<string, string | undefined>()
  for (const [f, nota] of candidatas) if (f > hoy && (!vistas.has(f) || nota)) vistas.set(f, nota ?? vistas.get(f))
  return [...vistas.entries()].sort(([a], [b]) => a.localeCompare(b)).slice(0, max).map(([f, nota]) => {
    const d = dia(f), dias = Math.round((d.getTime() - dia(hoy).getTime()) / 86_400_000)
    return { fecha: f, titulo: `${DIA[d.getUTCDay()]} ${f.slice(8, 10)}/${f.slice(5, 7)}${nota ? ` · ${nota}` : ''}`, detalle: dias === 1 ? 'en 1 día' : `en ${dias} días` }
  })
}

/** «Jue 31/12» de una fecha AAAA-MM-DD. */
export const diaConSemana = (f: string) => `${DIA[dia(f).getUTCDay()]} ${f.slice(8, 10)}/${f.slice(5, 7)}`
