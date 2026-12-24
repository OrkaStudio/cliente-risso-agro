// El mapa por campo, la gravedad de una novedad y el clima de la zona de un campo. «¿Cómo viene el campo?» y la lluvia de
// la semana los arma consultas.ts (ronda 9).
import type { Mensaje } from '../_shared/wa/tipos.ts'
import { veSeccion } from '../_shared/wa/permisos.ts'
import { comoUsuario, type Vinculo } from './db.ts'
import { conAlcance } from './asistente-store.ts'

const DIAS_LLUVIA = 7

type Campo = { id: string; nombre: string; hectareas: number | null; lat: number | null; lon: number | null; contorno: [number, number][] | null }

/** El punto del campo para el clima: el centro del contorno dibujado o, si no hay, la localidad del alta. */
function punto(c: Campo): { lat: number; lon: number } | null {
  if (Array.isArray(c.contorno) && c.contorno.length >= 3) {
    const ok = c.contorno.filter((p) => Array.isArray(p) && p.every(Number.isFinite))
    if (ok.length >= 3) return { lat: ok.reduce((a, p) => a + p[0], 0) / ok.length, lon: ok.reduce((a, p) => a + p[1], 0) / ok.length }
  }
  return Number.isFinite(c.lat) && Number.isFinite(c.lon) ? { lat: c.lat!, lon: c.lon! } : null
}

/** La respuesta diaria del clima para un punto, con un reintento y guardada 30 min (ronda 4: un tropiezo de la API dejaba el
 * resumen sin lluvia). null si no responde: nunca un valor a mano. */
const climaGuardado = new Map<string, { hasta: number; d: { time: string[]; mm: (number | null)[] } }>()
async function climaDiario(p: { lat: number; lon: number }, hoy: string, fetcher: typeof fetch): Promise<{ time: string[]; mm: (number | null)[] } | null> {
  const clave = `${p.lat.toFixed(3)},${p.lon.toFixed(3)},${hoy}`
  const g = climaGuardado.get(clave)
  if (g && g.hasta > Date.now()) return g.d
  const url = `https://api.open-meteo.com/v1/forecast?latitude=${p.lat.toFixed(4)}&longitude=${p.lon.toFixed(4)}` +
    `&daily=precipitation_sum&past_days=${DIAS_LLUVIA}&forecast_days=1&timezone=America/Argentina/Buenos_Aires`
  for (let intento = 0; intento < 2; intento++) {
    try {
      const r = await fetcher(url, { signal: AbortSignal.timeout(2000) })
      if (!r.ok) continue
      const j = (await r.json()) as { daily?: { time?: string[]; precipitation_sum?: (number | null)[] } }
      const d = { time: j.daily?.time ?? [], mm: j.daily?.precipitation_sum ?? [] }
      if (!d.time.length) continue
      climaGuardado.set(clave, { hasta: Date.now() + 30 * 60_000, d })
      return d
    } catch { /* otro intento */ }
  }
  return null
}

/**
 * Gravedad de una novedad, el mismo criterio que usa el bot (plan del 01/12): 🔴 urgente (animal caído, herido o muerto;
 * sin agua), 🟡 atención (eléctrico cortado, agua baja, algo roto), ⚪ dato.
 */
export function gravedad(d: { agua: string | null; electrico: string | null; novedad: string | null }): { circulo: string; orden: number } {
  const n = (d.novedad ?? '').toLowerCase()
  if (d.agua === 'seca' || /muri|muert|ca[ií]d|herid|lastim|sin agua|falta(n)? agua|empantan|parto/.test(n)) return { circulo: '🔴', orden: 0 }
  if (d.electrico === 'cortado' || d.agua === 'baja' || /roto|cortad|alambr|tranquer|bebedero|molino|rengu|cojea/.test(n)) return { circulo: '🟡', orden: 1 }
  return { circulo: '⚪', orden: 2 }
}
/** Todos los campos a un toque: botones si son hasta 3, una lista si son más (ronda 3, A1: «son cuatro y ofrece 3»). */
function opcionesDeMapa(campos: { id: string; nombre: string }[]): Pick<Mensaje, 'botones' | 'lista'> {
  if (campos.length <= 3) return { botones: campos.map((c) => ({ id: `wamapa|${c.id}`, titulo: [...`Mapa ${c.nombre}`].slice(0, 20).join('') })) }
  return { lista: { boton: 'Ver un campo', filas: campos.slice(0, 10).map((c) => ({ id: `wamapa|${c.id}`, titulo: [...c.nombre].slice(0, 24).join('') })) } }
}

/** «Ver un mapa»: un botón por campo (hasta 3) o la lista si son más. */
export async function elegirMapa(v: Vinculo): Promise<Mensaje | null> {
  const niveles = await conAlcance(v, async (_tx, n) => n)
  if (!veSeccion(niveles, 'campos')) return null
  const campos = await comoUsuario(v, (tx) => tx<{ id: string; nombre: string }[]>`select id, nombre from campo c where empresa_id = ${v.empresa_id} order by (to_jsonb(c)->>'color_idx')::int nulls last, nombre`)
  if (!campos.length) return null
  return { texto: '¿De qué campo te mando el mapa?', ...opcionesDeMapa(campos) }
}

/**
 * La lluvia de la zona de un campo según el clima (la misma fuente que la app), para cuando no hay lluvia cargada
 * (ronda 4: «¿llovió hoy?» respondía «no tengo medición» sin mirar el clima). null si no responde: nunca un valor a mano.
 */
export async function lluviaDeLaZona(v: Vinculo, campoId: string, hoy: string, fetcher: typeof fetch = fetch): Promise<{ ultimos_7_dias_mm: number; hoy_mm: number | null } | null> {
  const [c] = await comoUsuario(v, (tx) => tx<Campo[]>`select id, nombre, null::float8 as hectareas, (to_jsonb(c)->>'lat')::float8 as lat,
    (to_jsonb(c)->>'lon')::float8 as lon, to_jsonb(c)->'contorno' as contorno from campo c where id = ${campoId} and empresa_id = ${v.empresa_id}`)
  const p = c ? punto(c) : null
  if (!p) return null
  const d = await climaDiario(p, hoy, fetcher)
  if (!d) return null
  const pasados = d.time.map((f, i) => ({ f, mm: d.mm[i] })).filter((x) => x.f < hoy)
  if (!pasados.length || pasados.some((x) => x.mm == null)) return null
  const h = d.mm[d.time.indexOf(hoy)]
  return { ultimos_7_dias_mm: Math.round(pasados.reduce((a, x) => a + (x.mm as number), 0)), hoy_mm: h == null ? null : Math.round(h) }
}
