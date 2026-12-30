import { useQuery } from '@tanstack/react-query'
import { categoriaNombre } from '@/features/hacienda/labels'
import { supabase } from '@/lib/supabase/client'
import { avisosDeObservacion, HASTA_ATENDER, type Aviso, type Nivel } from './avisos-de-observacion'

export { nivelDe, type Aviso, type Nivel, type TipoSenal } from './avisos-de-observacion'

/* Umbrales de la sección (ajustables): una observación más vieja que esto ya
 * no es "estado actual" (el aviso pasa a ser "hace N días sin recorrer");
 * las novedades son notas de diario y caducan antes. */
const OBS_VIGENTE_DIAS = 30
const RECORRER_CADA_DIAS = 7
/* Nacimientos anotados en la recorrida: el aviso vive hasta que se caravanean
 * en la manga, pero no para siempre. Dos semanas es lo que tarda una marcada. */
const NACIMIENTO_VIGENTE_DIAS = 14

const MS_DIA = 86400000
/**
 * Días entre una fecha (AAAA-MM-DD) y hoy, contando días de calendario. Antes restaba la hora actual a la medianoche
 * de esa fecha y redondeaba: desde el mediodía, lo de hoy decía «ayer» (contrato del bot, TASK-080).
 */
export const diasDesde = (fecha: string, ahora = new Date()): number => {
  const [y, m, d] = fecha.split('-').map(Number)
  const hoy = new Date(ahora.getFullYear(), ahora.getMonth(), ahora.getDate())
  return Math.max(0, Math.round((hoy.getTime() - new Date(y, m - 1, d).getTime()) / MS_DIA))
}
/** La fecha local (AAAA-MM-DD) de un instante: un created_at de las 22 h de Argentina ya es «mañana» en UTC. */
const fechaLocal = (iso: string): string => {
  const t = new Date(iso)
  return `${t.getFullYear()}-${String(t.getMonth() + 1).padStart(2, '0')}-${String(t.getDate()).padStart(2, '0')}`
}
export const haceLabel = (d: number): string =>
  d === 0 ? 'hoy' : d === 1 ? 'ayer' : `hace ${d} días`

/**
 * Un POTRERO que pide atención, con todas sus señales adentro.
 * La fila es el lugar al que hay que ir, no cada cosa que pasa ahí: un potrero
 * con aguada seca + pelado + eléctrico cortado es UN viaje, no tres avisos.
 */
export type PotreroAtencion = {
  key: string
  /** La observación vigente. Es contra ella que se marca resuelto. */
  observacionId: string
  /** "3B" */
  potrero: string
  campo: string
  campoId: string
  /** Cabezas en el potrero (0 = vacío, no se muestra). */
  cabezas: number
  /** Ordenados por urgencia: el primero manda ícono, color y posición. */
  avisos: Aviso[]
  nivel: Nivel
  urgencia: number
  hace: number
  to: string
}

/** Un campo que hace rato no se recorre. No es un problema del potrero. */
export type CampoSinRecorrer = {
  key: string
  campo: string
  campoId: string
  cabezas: number
  /** null = nunca se recorrió. */
  hace: number | null
  to: string
}

/** Un día de nacimientos en un potrero. NO es un aviso: es una novedad. */
export type Nacimientos = {
  key: string
  potrero: string
  campo: string
  campoId: string
  total: number
  /** "2 terneros y 1 ternera" */
  detalle: string
  /** Fecha EXACTA del hecho, dd/mm. Un "hace N días" acá era engañoso: la
   *  fecha viene del campo y envejece sola en pantalla. */
  fecha: string
  /** Para ordenar por recencia. */
  orden: string
}

export type ParaAtenderData = {
  potreros: PotreroAtencion[]
  /** Aparte: "hace 12 días sin recorrer" no se arregla yendo a un potrero. */
  sinRecorrer: CampoSinRecorrer[]
  /** Aparte de los avisos: en la lista ordenada por urgencia quedaban últimos
   *  y cortados, o sea invisibles. Un nacimiento no compite con "aguada seca". */
  nacimientos: Nacimientos[]
  /** Días desde la última recorrida de la empresa (null = nunca hubo). */
  ultimaRecorridaHace: number | null
  /** Días desde la última recorrida de cada campo (por id); sin entrada = nunca. */
  ultimaPorCampo: Record<string, number>
}

export const peso: Record<Nivel, number> = { atender: 0, prevenir: 1, nota: 2 }

/**
 * Junta la última observación de cada potrero (recorridas del Modo Campo) y
 * la traduce a avisos accionables, AGRUPADOS POR POTRERO: qué falta, qué
 * prevenir, qué atender.
 */
async function getParaAtender(): Promise<ParaAtenderData> {
  const [obsRes, recRes, potRes, stockRes, nacRes, marcaRes] = await Promise.all([
    supabase
      .from('observacion_potrero')
      .select(
        'id, potrero_id, pasto, agua, electrico, conteo, conteo_de, conteo_categoria, en_tratamiento, novedad, cultivo, created_at, recorrida:recorrida_id(fecha)',
      )
      .order('created_at', { ascending: false })
      .limit(1000),
    supabase.from('recorrida').select('campo_id, fecha').order('fecha', { ascending: false }),
    supabase.from('potrero').select('id, nombre, campo:campo(id, nombre)'),
    supabase.from('v_stock_potrero').select('potrero_id, cabezas'),
    // Nacimientos declarados en el campo: el evento 'alta' que dejó la
    // recorrida (`origen_ui`), con la categoría real del animal creado.
    supabase
      .from('evento')
      .select('fecha, datos, animal:animal_id(categoria, potrero_id)')
      .eq('tipo', 'alta')
      .contains('datos', { origen_ui: 'recorrida' })
      .order('fecha', { ascending: false })
      .limit(500),
    // Lo que el productor declaró sobre esas señales. Append-only: puede haber
    // varias por señal (la revisó el martes y el jueves) → vale la última.
    supabase
      .from('marca_senal')
      .select('observacion_id, tipo_senal, estado, created_at')
      .order('created_at', { ascending: false })
      .limit(2000),
  ])
  if (obsRes.error) throw new Error(obsRes.error.message)
  if (recRes.error) throw new Error(recRes.error.message)
  if (potRes.error) throw new Error(potRes.error.message)
  if (stockRes.error) throw new Error(stockRes.error.message)
  if (nacRes.error) throw new Error(nacRes.error.message)
  if (marcaRes.error) throw new Error(marcaRes.error.message)

  /* La marca vale SÓLO para la observación contra la que se hizo. Una recorrida
   * posterior genera otra observación, no encuentra marca, y el aviso reaparece
   * solo. Ese es todo el mecanismo. */
  const marcas = new Map<string, { estado: string; hace: number }>()
  for (const m of marcaRes.data ?? []) {
    const k = `${m.observacion_id}-${m.tipo_senal}`
    if (marcas.has(k)) continue // ya vino la más nueva (orden desc)
    marcas.set(k, { estado: m.estado, hace: diasDesde(fechaLocal(m.created_at)) })
  }

  const potreros = new Map(
    (potRes.data ?? []).map((p) => {
      const campo = p.campo as { id: string; nombre: string } | null
      return [
        p.id,
        { nombre: p.nombre, campoId: campo?.id ?? '', campoNombre: campo?.nombre ?? '' },
      ]
    }),
  )
  const stock = new Map(
    (stockRes.data ?? []).map((s) => [s.potrero_id, s.cabezas ?? 0]),
  )

  // ── Avisos por potrero: la última observación conocida de cada uno ──
  const enAtencion: PotreroAtencion[] = []
  const vistos = new Set<string>()
  for (const o of obsRes.data ?? []) {
    if (vistos.has(o.potrero_id)) continue
    vistos.add(o.potrero_id)

    const p = potreros.get(o.potrero_id)
    if (!p) continue
    const fecha = o.recorrida?.fecha ?? fechaLocal(o.created_at)
    const hace = diasDesde(fecha)
    if (hace > OBS_VIGENTE_DIAS) continue // ya no es estado actual

    const cabezas = stock.get(o.potrero_id) ?? 0
    const avisos = avisosDeObservacion(o, { cabezas, hace, clave: o.potrero_id, marca: (tipo) => marcas.get(`${o.id}-${tipo}`) })
    if (avisos.length === 0) continue

    enAtencion.push({
      key: o.potrero_id,
      observacionId: o.id,
      potrero: p.nombre,
      campo: p.campoNombre,
      campoId: p.campoId,
      cabezas,
      avisos,
      nivel: avisos.reduce<Nivel>((peor, a) => (peso[a.nivel] < peso[peor] ? a.nivel : peor), 'nota'),
      urgencia: avisos[0].urgencia,
      hace,
      to: `/campos?potrero=${o.potrero_id}`,
    })
  }

  /* Orden: primero la señal más grave; a igual gravedad, donde hay más animales
   * en juego; y a igual todo, lo que lleva MÁS tiempo sin resolverse (antes se
   * ordenaba al revés y lo viejo —justo lo que se está ignorando— se hundía). */
  enAtencion.sort(
    (a, b) => a.urgencia - b.urgencia || b.cabezas - a.cabezas || b.hace - a.hace,
  )

  // ── Nacimientos anotados en el campo ──
  // Agrupados por potrero y día: al productor le importa "el lunes nacieron 3
  // en el 11B", no tres filas sueltas. Van APARTE de los avisos.
  const porPotreroDia = new Map<
    string,
    { potreroId: string; fecha: string; cats: Map<string, number> }
  >()
  for (const ev of nacRes.data ?? []) {
    const animal = ev.animal as { categoria: string; potrero_id: string | null } | null
    if (!animal?.potrero_id) continue
    if (diasDesde(ev.fecha) > NACIMIENTO_VIGENTE_DIAS) continue
    const k = `${animal.potrero_id}-${ev.fecha}`
    const g =
      porPotreroDia.get(k) ??
      { potreroId: animal.potrero_id, fecha: ev.fecha, cats: new Map<string, number>() }
    g.cats.set(animal.categoria, (g.cats.get(animal.categoria) ?? 0) + 1)
    porPotreroDia.set(k, g)
  }
  const nacimientos: Nacimientos[] = []
  for (const g of porPotreroDia.values()) {
    const p = potreros.get(g.potreroId)
    if (!p) continue
    const [yy, mm, dd] = g.fecha.split('-')
    nacimientos.push({
      key: `${g.potreroId}-nac-${g.fecha}`,
      potrero: p.nombre,
      campo: p.campoNombre,
      campoId: p.campoId,
      total: [...g.cats.values()].reduce((a, b) => a + b, 0),
      detalle: [...g.cats.entries()]
        .map(([cat, n]) => `${n} ${categoriaNombre(cat as never, n).toLocaleLowerCase('es')}`)
        .join(' y '),
      fecha: `${dd}/${mm}/${yy.slice(2)}`,
      orden: g.fecha,
    })
  }
  nacimientos.sort((a, b) => b.orden.localeCompare(a.orden))

  // ── Avisos por campo: hace cuánto no se recorre ──
  const ultimaPorCampo = new Map<string, string>()
  for (const r of recRes.data ?? []) {
    if (r.campo_id && !ultimaPorCampo.has(r.campo_id)) ultimaPorCampo.set(r.campo_id, r.fecha)
  }
  // Campos con hacienda (los vacíos no piden recorrida) + cuánta tienen.
  const camposConHacienda = new Map<string, { nombre: string; cabezas: number }>()
  for (const [id, p] of potreros) {
    const c = stock.get(id) ?? 0
    if (c > 0 && p.campoId) {
      const acc = camposConHacienda.get(p.campoId) ?? { nombre: p.campoNombre, cabezas: 0 }
      acc.cabezas += c
      camposConHacienda.set(p.campoId, acc)
    }
  }
  const sinRecorrer: CampoSinRecorrer[] = []
  for (const [campoId, c] of camposConHacienda) {
    const ultima = ultimaPorCampo.get(campoId)
    const hace = ultima ? diasDesde(ultima) : null
    if (hace != null && hace <= RECORRER_CADA_DIAS) continue
    sinRecorrer.push({
      key: `${campoId}-rec`,
      campo: c.nombre,
      campoId,
      cabezas: c.cabezas,
      hace,
      to: '/campos',
    })
  }
  // Lo que hace más que no se recorre, primero (nunca recorrido va al tope).
  sinRecorrer.sort((a, b) => (b.hace ?? Infinity) - (a.hace ?? Infinity))

  const fechas = (recRes.data ?? []).map((r) => r.fecha)
  return {
    potreros: enAtencion,
    sinRecorrer,
    nacimientos,
    ultimaRecorridaHace: fechas.length ? diasDesde(fechas[0]) : null,
    ultimaPorCampo: Object.fromEntries([...ultimaPorCampo].map(([id, f]) => [id, diasDesde(f)])),
  }
}


/**
 * Una sola consulta compartida por los tres consumidores: la cabecera "Hoy" del
 * Inicio, el panel completo y el contador de la nav. Misma queryKey ⇒ mismo
 * cache, no se pide tres veces.
 */
export const useParaAtender = () =>
  useQuery({ queryKey: ['para-atender-campo'], queryFn: getParaAtender })

/* Qué entra en "Hoy": lo que no puede esperar. Es el mismo corte que usa el
 * contador de la nav, para que nunca digan números distintos. */
export const URGENTE_HASTA = HASTA_ATENDER

export function loUrgente(d: ParaAtenderData | undefined): PotreroAtencion[] {
  return (d?.potreros ?? []).filter((p) => p.urgencia <= URGENTE_HASTA)
}

/** Lo que cuenta la nav y la cabecera: potreros urgentes + campos sin recorrer. */
export function contarHoy(d: ParaAtenderData | undefined): number {
  return loUrgente(d).length + (d?.sinRecorrer.length ?? 0)
}

