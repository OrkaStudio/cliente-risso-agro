// La lluvia de la zona para el resumen semanal (Open-Meteo, el mismo modelo que la app y el resumen del campo): los 7
// días de la semana, el total de la anterior y el pronóstico de los 7 que empiezan. Si no responde, null y la sección de
// lluvia sale sólo con el pluviómetro (o no sale): nunca un valor a mano.
import { sumarDias } from './texto.ts'

export type ClimaSemana = { semana: number[]; antes: number; pronostico: number[] }
type Punto = { lat: number; lon: number }

/** El centro del contorno dibujado o, si no hay, la ubicación cargada del campo. */
export function puntoCampo(c: { contorno?: unknown; lat?: number | null; lon?: number | null }): Punto | null {
  if (Array.isArray(c.contorno) && c.contorno.length >= 3) {
    const ok = (c.contorno as unknown[]).filter((p): p is number[] => Array.isArray(p) && p.length >= 2 && p.every(Number.isFinite))
    if (ok.length >= 3) return { lat: ok.reduce((a, p) => a + p[0], 0) / ok.length, lon: ok.reduce((a, p) => a + p[1], 0) / ok.length }
  }
  return Number.isFinite(c.lat) && Number.isFinite(c.lon) ? { lat: c.lat as number, lon: c.lon as number } : null
}

/** Ordena la respuesta diaria en semana / anterior / pronóstico. null si falta algún día. */
export function leerClima(d: { time: string[]; mm: (number | null)[] }, corte: string): ClimaSemana | null {
  const mm = new Map(d.time.map((f, i) => [f, d.mm[i]]))
  const dias = (desde: number, n: number) => Array.from({ length: n }, (_, i) => mm.get(sumarDias(corte, desde + i)))
  const semana = dias(-7, 7), antes = dias(-14, 7), pronostico = dias(0, 7)
  if ([...semana, ...antes, ...pronostico].some((x) => x == null || !Number.isFinite(x))) return null
  const r = (x: number | null | undefined) => Math.round((x as number) * 10) / 10
  return { semana: semana.map(r), antes: antes.reduce((a: number, x) => a + (x as number), 0), pronostico: pronostico.map(r) }
}

export async function climaSemana(p: Punto, corte: string, fetcher: typeof fetch = fetch): Promise<ClimaSemana | null> {
  const url = `https://api.open-meteo.com/v1/forecast?latitude=${p.lat.toFixed(4)}&longitude=${p.lon.toFixed(4)}` +
    `&daily=precipitation_sum&past_days=14&forecast_days=8&timezone=America/Argentina/Buenos_Aires`
  for (let intento = 0; intento < 2; intento++) {
    try {
      const r = await fetcher(url, { signal: AbortSignal.timeout(3000) })
      if (!r.ok) continue
      const j = (await r.json()) as { daily?: { time?: string[]; precipitation_sum?: (number | null)[] } }
      const c = leerClima({ time: j.daily?.time ?? [], mm: j.daily?.precipitation_sum ?? [] }, corte)
      if (c) return c
    } catch { /* otro intento */ }
  }
  return null
}
