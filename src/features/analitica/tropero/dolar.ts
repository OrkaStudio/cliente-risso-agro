import { useQuery } from '@tanstack/react-query'
import type { DolarDia } from './plata'

const GUARDADO = 'troppero.dolar-blue.v1'
const VIGENCIA = 6 * 3_600_000

type Guardado = { en: number; serie: DolarDia[] }

/** Lo que quedó guardado en este navegador de la última vez (pesa ~0,5 MB bajarlo). */
function guardado(): Guardado | undefined {
  try {
    const g = JSON.parse(localStorage.getItem(GUARDADO) ?? 'null') as Guardado | null
    return g && Array.isArray(g.serie) && g.serie.length ? g : undefined
  } catch {
    return undefined
  }
}

async function bajar(): Promise<DolarDia[]> {
  const r = await fetch('https://api.argentinadatos.com/v1/cotizaciones/dolares/blue')
  if (!r.ok) throw new Error(`argentinadatos ${r.status}`)
  const j = (await r.json()) as { fecha: string; venta: number }[]
  const serie = j.map((x) => ({ fecha: x.fecha, venta: x.venta })).sort((a, b) => a.fecha.localeCompare(b.fecha))
  try {
    localStorage.setItem(GUARDADO, JSON.stringify({ en: Date.now(), serie } satisfies Guardado))
  } catch {
    /* sin lugar: se vuelve a bajar la próxima */
  }
  return serie
}

/**
 * El blue de cada día desde 2011 (argentinadatos.com, público). Para comparar años en dólares.
 * Plata espera esta serie para mostrarse: se guarda en el navegador y se usa al instante la
 * próxima vez (se renueva atrás si tiene más de 6 h). Se pide una sola vez más si falla.
 */
export const consultaDolarHistorico = () => ({
  queryKey: ['dolar-historico'] as const,
  queryFn: bajar,
  staleTime: VIGENCIA,
  retry: 1,
  // Funciones: React Query las llama una sola vez, al crear la consulta (no en cada render).
  initialData: () => guardado()?.serie,
  initialDataUpdatedAt: () => guardado()?.en,
})

export function useDolarHistorico() {
  return useQuery(consultaDolarHistorico())
}
