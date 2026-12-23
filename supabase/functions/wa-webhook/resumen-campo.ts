// «¿Cómo viene el campo?» armado por el servidor, al instante y sin modelo (TASK-077, ronda 2 del 30/11).
// Lau: «lo que devolvió es largo, desordenado y no está dividido por campos… breves, específicos y con detalles
// que diferencien cada campo, por ejemplo los colores de la app»; «dice que no hay nada nuevo en 24 potreros,
// debería decir en ningún campo». Sólo datos registrados; la lluvia, de la API del clima (la misma de la app).
import type { Mensaje } from '../_shared/wa/tipos.ts'
import { climaSemana } from '../_shared/wa/clima-semana.ts'
import { textoLluvia, type LluviaCampo } from '../_shared/wa/respuesta-lluvia.ts'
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

/** mm de los últimos días cerrados en la zona (Open-Meteo, ECMWF 9 km como la app). */
async function lluviaZona(p: { lat: number; lon: number }, hoy: string, fetcher: typeof fetch): Promise<number | null> {
  const d = await climaDiario(p, hoy, fetcher)
  if (!d) return null
  const dias = d.time.map((f, i) => ({ f, mm: d.mm[i] })).filter((x) => x.f < hoy)
  if (!dias.length || dias.some((x) => x.mm == null)) return null
  return Math.round(dias.reduce((a, x) => a + (x.mm as number), 0))
}

const fecha = (f: string) => `${f.slice(8, 10)}/${f.slice(5, 7)}`

/** null si la persona no ve ni Campos ni Hacienda (sigue el asistente con sus permisos). */
export async function resumenDelCampo(v: Vinculo, hoy: string, fetcher: typeof fetch = fetch): Promise<Mensaje | null> {
  const niveles = await conAlcance(v, async (_tx, n) => n)
  const veCampos = veSeccion(niveles, 'campos'), veHacienda = veSeccion(niveles, 'hacienda')
  if (!veCampos && !veHacienda) return null
  const datos = await comoUsuario(v, async (tx) => {
    const campos = await tx<Campo[]>`select id, nombre, (to_jsonb(c)->>'hectareas')::float8 as hectareas, (to_jsonb(c)->>'lat')::float8 as lat,
      (to_jsonb(c)->>'lon')::float8 as lon, to_jsonb(c)->'contorno' as contorno
      from campo c where empresa_id = ${v.empresa_id} order by (to_jsonb(c)->>'color_idx')::int nulls last, nombre`
    const cabezas = veHacienda ? await tx<{ campo_id: string; n: number }[]>`select p.campo_id, count(*)::int as n
      from animal a join potrero p on p.id = a.potrero_id where a.empresa_id = ${v.empresa_id} and a.estado = 'activo' group by p.campo_id` : []
    // Novedades del último mes: observaciones con algo para atender (agua, eléctrico o una nota), y la última recorrida.
    const novedades = veCampos ? await tx<{ campo_id: string; n: number; ultima: string | null }[]>`
      select r.campo_id,
        count(*) filter (where o.agua in ('baja','seca') or o.electrico = 'cortado' or nullif(trim(o.novedad), '') is not null)::int as n,
        max(r.fecha)::text as ultima
      from recorrida r join observacion_potrero o on o.recorrida_id = r.id
      where r.empresa_id = ${v.empresa_id} and r.fecha >= (${hoy}::date - 30) group by r.campo_id` : []
    // Cuáles son (ronda 5, A2: «dice que hay novedades pero no aclara nada»): las del mes, la más reciente de cada potrero.
    const detalle = veCampos ? await tx<{ campo_id: string; potrero: string; agua: string | null; electrico: string | null; novedad: string | null; fecha: string }[]>`
      select distinct on (o.potrero_id) r.campo_id, p.nombre as potrero, o.agua::text as agua, o.electrico::text as electrico, nullif(trim(o.novedad), '') as novedad, r.fecha::text as fecha
      from recorrida r join observacion_potrero o on o.recorrida_id = r.id join potrero p on p.id = o.potrero_id
      where r.empresa_id = ${v.empresa_id} and r.fecha >= (${hoy}::date - 30)
        and (o.agua in ('baja','seca') or o.electrico = 'cortado' or nullif(trim(o.novedad), '') is not null)
      order by o.potrero_id, r.fecha desc, o.created_at desc` : []
    return { campos, cabezas, novedades, detalle }
  })
  if (!datos.campos.length) return null
  const lluvias = veCampos ? await Promise.all(datos.campos.map((c) => { const p = punto(c); return p ? lluviaZona(p, hoy, fetcher) : Promise.resolve(null) })) : []
  // Ronda 3 (A1): sin el círculo de color (se repetía entre campos) y un emoji sólo donde dice algo (⚠️ y 🌧️).
  // Primero lo que pide atención, después los de más hacienda.
  const cab = (c: Campo) => datos.cabezas.find((x) => x.campo_id === c.id)?.n ?? 0
  const nov = (c: Campo) => datos.novedades.find((x) => x.campo_id === c.id)
  const orden = [...datos.campos].sort((a, b) => (nov(b)?.n ?? 0) - (nov(a)?.n ?? 0) || cab(b) - cab(a) || a.nombre.localeCompare(b.nombre))
  const bloques = orden.map((c) => {
    const n = cab(c), o = nov(c)
    const ha = c.hectareas ? ` · ${fmtHa(c.hectareas)} ha` : ''
    const linea = [
      veHacienda ? (n ? `${n} ${n === 1 ? 'cabeza' : 'cabezas'}` : 'Sin hacienda cargada') : '',
      veCampos ? (o?.n ? `${o.n} ${o.n === 1 ? 'novedad' : 'novedades'} este mes` : '🟢 sin novedades este mes') : '',
    ].filter(Boolean).join(' · ')
    const recorrida = veCampos && o?.ultima ? `Última recorrida: ${fecha(o.ultima)}` : ''
    const cuales = datos.detalle.filter((d) => d.campo_id === c.id).map((d) => ({ ...d, g: gravedad(d) })).sort((a, b) => a.g.orden - b.g.orden || b.fecha.localeCompare(a.fecha)).slice(0, 2)
      .map((d) => `${d.g.circulo} ${d.potrero} · ${queFue(d)} (${fecha(d.fecha)})`)
    // Ronda 4 (A2: «muy plana a nivel visual»): cada campo es una cita de WhatsApp, que se ve como una tarjeta.
    return [`*${c.nombre}*${ha}`, linea.charAt(0).toUpperCase() + linea.slice(1), ...cuales, ...(recorrida ? [recorrida.trim()] : [])].map((x) => `> ${x}`).join('\n')
  })
  const conNovedades = orden.filter((c) => nov(c)?.n)
  const intro = !veCampos ? 'Así vienen tus campos:'
    : conNovedades.length === 0 ? 'Así vienen tus campos. No hay novedades en ninguno este mes ✅'
    : `Así vienen tus campos. Hay novedades en ${lista(conNovedades.map((c) => c.nombre))}.`
  // La lluvia es de la zona de cada campo (la API del clima, como la app), no lo que se midió en el campo.
  const mm = orden.map((c) => lluvias[datos.campos.indexOf(c)])
  const lluvia = !mm.some((x) => x != null) ? ''
    : mm.every((x) => x === mm[0]) ? (mm[0] === 0 ? '🌧️ No llovió en la última semana en la zona de tus campos.' : `🌧️ Llovieron ${mm[0]} mm en la última semana en la zona de tus campos.`)
    : `🌧️ Lluvia de la última semana en la zona:\n${orden.map((c, i) => mm[i] == null ? '' : `${c.nombre}: ${mm[i]} mm`).filter(Boolean).join(' · ')}`
  const mapa = veCampos ? opcionesDeMapa(orden) : null
  const texto = [intro, ...bloques, lluvia, mapa ? '¿Querés ver alguno en profundidad?' : ''].filter(Boolean).join('\n\n')
  return { texto, ...(mapa ?? {}) }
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
const queFue = (d: { agua: string | null; electrico: string | null; novedad: string | null }) =>
  d.novedad ? [...d.novedad].slice(0, 40).join('') + (d.novedad.length > 40 ? '…' : '') : d.electrico === 'cortado' ? 'eléctrico cortado' : d.agua === 'seca' ? 'sin agua' : d.agua === 'baja' ? 'agua baja' : 'novedad'

const fmtHa = (x: number) => Math.round(x).toLocaleString('es-AR')
const lista = (xs: string[]) => xs.length < 2 ? xs.join('') : `${xs.slice(0, -1).join(', ')} y ${xs.at(-1)}`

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

/**
 * «¿Cuánto llovió esta semana?»: la zona de cada campo (últimos 7 días y pronóstico) y lo cargado en el pluviómetro.
 * null si la persona no ve Campos o no hay ningún dato: sigue el asistente.
 */
export async function lluviaDeLaSemana(v: Vinculo, hoy: string, fetcher: typeof fetch = fetch): Promise<Mensaje | null> {
  const niveles = await conAlcance(v, async (_tx, n) => n)
  if (!veSeccion(niveles, 'campos')) return null
  const datos = await comoUsuario(v, async (tx) => {
    const campos = await tx<Campo[]>`select id, nombre, null::float8 as hectareas, (to_jsonb(c)->>'lat')::float8 as lat,
      (to_jsonb(c)->>'lon')::float8 as lon, to_jsonb(c)->'contorno' as contorno
      from campo c where empresa_id = ${v.empresa_id} order by (to_jsonb(c)->>'color_idx')::int nulls last, nombre`
    const cargadas = await tx<{ campo: string; fecha: string; mm: number }[]>`select c.nombre as campo, l.fecha::text as fecha, l.mm::float8 as mm
      from lluvia l join campo c on c.id = l.campo_id
      where l.empresa_id = ${v.empresa_id} and l.fuente = 'manual' and l.fecha >= (${hoy}::date - 7) and l.fecha <= ${hoy}::date order by l.fecha`
    return { campos, cargadas }
  })
  const zonas = await Promise.all(datos.campos.slice(0, 10).map(async (c): Promise<LluviaCampo | null> => {
    const p = punto(c)
    const k = p ? await climaSemana(p, hoy, fetcher).catch(() => null) : null
    return k ? { campo: c.nombre, semana: k.semana.reduce((a, x) => a + x, 0), proximos: k.pronostico } : null
  }))
  const texto = textoLluvia(zonas.filter((z): z is LluviaCampo => !!z), datos.cargadas, hoy)
  if (!texto) return null
  return { texto, botones: [{ id: 'waop|Quiero cargar la lluvia', titulo: 'Cargar la lluvia' }] }
}
