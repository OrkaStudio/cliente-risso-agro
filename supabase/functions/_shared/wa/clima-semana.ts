// La lluvia de la zona para el resumen semanal (Open-Meteo, el mismo modelo que la app y el resumen del campo): los 7
// días de la semana, el total de la anterior y el pronóstico de los 7 que empiezan. Si no responde, null y la sección de
// lluvia sale sólo con el pluviómetro (o no sale): nunca un valor a mano.
import { diasEntre, sumarDias } from './texto.ts'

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

type Diario = { time: string[]; mm: (number | null)[] }
/** La semana pedida a mano: de qué día a cuál, qué día es hoy y hasta qué hora se cuenta lo caído hoy. */
export type TramoClima = { desde: string; hasta: string; hoy: string; hora: number }
const r1 = (x: number) => Math.round(x * 10) / 10

/** Ordena la respuesta diaria en semana / anterior / pronóstico. null si falta algún día. */
export function leerClima(d: Diario, corte: string, t?: TramoClima, horas?: Diario): ClimaSemana | null {
  const mm = new Map(d.time.map((f, i) => [f, d.mm[i]]))
  const desde = t?.desde ?? sumarDias(corte, -7), n = t ? diasEntre(t.desde, t.hasta) + 1 : 7
  const dias = (de: string, k: number) => Array.from({ length: k }, (_, i) => mm.get(sumarDias(de, i)))
  const semana = dias(desde, n), antes = dias(sumarDias(desde, -7), 7), pronostico = t && t.hasta < sumarDias(t.hoy, -1) ? [] : dias(corte, 7)
  if ([...semana, ...antes, ...pronostico].some((x) => x == null || !Number.isFinite(x))) return null
  if (t && t.hasta === t.hoy) {
    // El total de hoy mezcla lo que cayó con lo que se espera: se parte en la hora del pedido (cada hora trae la lluvia
    // de la hora anterior, por eso la de las 00:00 es de ayer).
    const caidas = (horas?.time ?? []).map((f, i) => ({ f, mm: horas!.mm[i] })).filter((x) => x.f.slice(0, 10) === t.hoy && +x.f.slice(11, 13) >= 1 && +x.f.slice(11, 13) <= t.hora)
    if (caidas.length !== t.hora || caidas.some((x) => x.mm == null)) return null
    const cayo = caidas.reduce((a, x) => a + (x.mm as number), 0)
    pronostico[0] = Math.max(0, (semana[n - 1] as number) - cayo)
    semana[n - 1] = cayo
  }
  return { semana: semana.map((x) => r1(x as number)), antes: antes.reduce((a: number, x) => a + (x as number), 0), pronostico: pronostico.map((x) => r1(x as number)) }
}

export async function climaSemana(p: Punto, corte: string, fetcher: typeof fetch = fetch, t?: TramoClima): Promise<ClimaSemana | null> {
  // El servicio guarda 92 días: más atrás no hay dato y la lluvia sale sólo con el pluviómetro.
  const atras = t ? Math.max(14, diasEntre(t.desde, t.hoy) + 7) : 14
  if (atras > 92) return null
  const url = `https://api.open-meteo.com/v1/forecast?latitude=${p.lat.toFixed(4)}&longitude=${p.lon.toFixed(4)}` +
    `&daily=precipitation_sum&past_days=${atras}&forecast_days=8&timezone=America/Argentina/Buenos_Aires` + (t && t.hasta === t.hoy ? '&hourly=precipitation' : '')
  for (let intento = 0; intento < 2; intento++) {
    try {
      const r = await fetcher(url, { signal: AbortSignal.timeout(3000) })
      if (!r.ok) continue
      const j = (await r.json()) as { daily?: { time?: string[]; precipitation_sum?: (number | null)[] }; hourly?: { time?: string[]; precipitation?: (number | null)[] } }
      const c = leerClima({ time: j.daily?.time ?? [], mm: j.daily?.precipitation_sum ?? [] }, corte, t, { time: j.hourly?.time ?? [], mm: j.hourly?.precipitation ?? [] })
      if (c) return c
    } catch { /* otro intento */ }
  }
  return null
}
