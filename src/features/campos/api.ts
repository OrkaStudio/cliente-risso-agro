import { supabase } from '@/lib/supabase/client'
import type {
  Database,
  Json,
  TablesInsert,
  TablesUpdate,
} from '@/lib/supabase/types'
import type { PotreroCardData } from '@/features/potrero/potrero-card'
import { ordenNaturalPotreros } from '@/features/potrero/orden'
import { errorDeBase } from '@/lib/error-de-base'
import { haRedondo, hectareasDe } from '@/features/mapa/reglas'

type TipoCampo = Database['public']['Enums']['tipo_campo']
type EstadoCiclo = Database['public']['Enums']['estado_ciclo_potrero']
type Categoria = Database['public']['Enums']['categoria_animal']
export type Campo = Database['public']['Tables']['campo']['Row']
export type Potrero = Database['public']['Tables']['potrero']['Row']
export type Infraestructura =
  Database['public']['Tables']['infraestructura']['Row']
export type TipoInfraestructura =
  Database['public']['Enums']['tipo_infraestructura']
export type Lote = Database['public']['Tables']['lote']['Row']
/** Anillo geográfico como array de [lat, lng] (columna jsonb). */
export type LatLng = [number, number]

export type ActividadCampo = Database['public']['Enums']['actividad_campo']

/**
 * Dónde ESTÁ el campo (no dónde vive el dueño). `localidad`/`provincia` son
 * lo que el productor eligió; `lat`/`lon` el centro para el clima — con
 * contorno, su centroide (más exacto); si no, la localidad geocodificada.
 */
export type UbicacionCampo = {
  provincia: string | null
  localidad: string | null
  lat: number | null
  lon: number | null
}

export type CampoConPotreros = {
  id: string
  nombre: string
  tipo: TipoCampo
  hectareas: number | null
  actividad: ActividadCampo | null
  ubicacion: UbicacionCampo
  /** Índice de color/letra estable (por orden de creación). Ver colorDeCampo. */
  color_idx: number
  potreros: PotreroCardData[]
  totalCabezas: number
  /** Superficie sumada de los potreros (ha). */
  totalHa: number
  /** Nombres de los potreros SIN polígono dibujado. Sin dibujo no hay croquis,
   *  y el croquis es como el productor se ubica en Modo Campo — Oficina avisa
   *  porque es acá donde se puede resolver. */
  sinDibujar: string[]
}

/**
 * Campos con sus potreros enriquecidos (cabezas + composición por categoría
 * + campaña agrícola). Para el rediseño de la sección Campos.
 */
export async function listCamposConPotreros(): Promise<CampoConPotreros[]> {
  const [
    { data: campos, error: eC },
    { data: potreros, error: eP },
    { data: stock, error: eS },
    { data: animales, error: eA },
  ] = await Promise.all([
    // Orden por color_idx = orden de la letra (A, B, C…), coherente con las
    // letras de los potreros (Toimil=C va antes que Los Pampas=D).
    supabase
      .from('campo')
      .select('id, nombre, tipo, hectareas, color_idx, actividad, provincia, localidad, lat, lon')
      .order('color_idx'),
    supabase
      .from('potrero')
      .select(
        'id, nombre, campo_id, estado_ciclo, hectareas, cultivo, fecha_siembra, fecha_cosecha_estimada, destino, poligono',
      )
      .order('nombre'),
    supabase.from('v_stock_potrero').select('potrero_id, cabezas'),
    // Las cabezas por categoría ya sin las salidas sin identificar.
    supabase.from('v_composicion_potrero').select('categoria, potrero_id, cabezas'),
  ])
  if (eC) throw errorDeBase(eC)
  if (eP) throw errorDeBase(eP)
  if (eS) throw errorDeBase(eS)
  if (eA) throw errorDeBase(eA)

  const cab = new Map((stock ?? []).map((s) => [s.potrero_id, s.cabezas ?? 0]))
  const catPorPotrero = new Map<string, Map<Categoria, number>>()
  for (const a of animales ?? []) {
    if (!a.categoria || !a.potrero_id) continue
    const m = catPorPotrero.get(a.potrero_id) ?? new Map<Categoria, number>()
    m.set(a.categoria, (m.get(a.categoria) ?? 0) + (a.cabezas ?? 0))
    catPorPotrero.set(a.potrero_id, m)
  }

  const potrerosPorCampo = new Map<string, PotreroCardData[]>()
  const sinDibujarPorCampo = new Map<string, string[]>()
  for (const p of potreros ?? []) {
    const pts = p.poligono as LatLng[] | null
    if (!pts || pts.length < 3) {
      const sd = sinDibujarPorCampo.get(p.campo_id) ?? []
      sd.push(p.nombre)
      sinDibujarPorCampo.set(p.campo_id, sd)
    }
    const composicion = [...(catPorPotrero.get(p.id)?.entries() ?? [])]
      .map(([categoria, cabezas]) => ({ categoria, cabezas }))
      .sort((x, y) => y.cabezas - x.cabezas)
    const vista: PotreroCardData = {
      id: p.id,
      nombre: p.nombre,
      estadoCiclo: p.estado_ciclo,
      // Sin superficie cargada, la del dibujo (Lau, 13/12: «no coinciden las hectáreas»).
      hectareas: p.hectareas ?? (pts && pts.length >= 3 ? haRedondo(hectareasDe(pts)) : null),
      cabezas: cab.get(p.id) ?? 0,
      porCategoria: composicion,
      cultivo: p.cultivo,
      fechaSiembra: p.fecha_siembra,
      fechaCosechaEstimada: p.fecha_cosecha_estimada,
      destino: p.destino,
    }
    const arr = potrerosPorCampo.get(p.campo_id) ?? []
    arr.push(vista)
    potrerosPorCampo.set(p.campo_id, arr)
  }

  return (campos ?? []).map((c) => {
    // Orden natural por nombre (1A, 2A … 10A) — como los nombra el productor.
    const ps = (potrerosPorCampo.get(c.id) ?? []).sort(ordenNaturalPotreros)
    return {
      id: c.id,
      nombre: c.nombre,
      tipo: c.tipo,
      hectareas: c.hectareas,
      actividad: c.actividad,
      ubicacion: {
        provincia: c.provincia,
        localidad: c.localidad,
        lat: c.lat,
        lon: c.lon,
      },
      color_idx: c.color_idx ?? 0,
      potreros: ps,
      totalCabezas: ps.reduce((s, p) => s + p.cabezas, 0),
      // El total es el del campo (su borde), el mismo que dice la lista; si no lo tiene, la suma de sus potreros.
      totalHa: c.hectareas != null ? Number(c.hectareas) : ps.reduce((s, p) => s + (p.hectareas ?? 0), 0),
      sinDibujar: (sinDibujarPorCampo.get(c.id) ?? [])
        .slice()
        .sort((a, b) => a.localeCompare(b, 'es', { numeric: true })),
    }
  })
}

/** Campos de la empresa con el conteo de potreros de cada uno. */
export async function listCampos() {
  const { data, error } = await supabase
    .from('campo')
    .select('*, potrero(count)')
    .order('nombre')
  if (error) throw errorDeBase(error)
  return data
}

export async function getCampo(id: string): Promise<Campo | null> {
  const { data, error } = await supabase
    .from('campo')
    .select('*')
    .eq('id', id)
    .maybeSingle()
  if (error) throw errorDeBase(error)
  return data
}

export async function crearCampo(input: {
  empresaId: string
  nombre: string
  tipo: TipoCampo
  hectareas?: number | null
  actividad?: ActividadCampo | null
  ubicacion?: Partial<UbicacionCampo>
}): Promise<{ id: string; colorIdx: number }> {
  const { data, error } = await supabase
    .from('campo')
    .insert({
      empresa_id: input.empresaId,
      nombre: input.nombre.trim(),
      tipo: input.tipo,
      hectareas: input.hectareas ?? null,
      actividad: input.actividad ?? null,
      provincia: input.ubicacion?.provincia ?? null,
      localidad: input.ubicacion?.localidad ?? null,
      lat: input.ubicacion?.lat ?? null,
      lon: input.ubicacion?.lon ?? null,
    })
    .select('id, color_idx')
    .single()
  if (error) throw errorDeBase(error)
  // color_idx lo asigna el trigger de la DB (0, 1, 2… por empresa): de ahí
  // salen la letra (A, B, C…) y el color del campo. Ver colorDeCampo.
  return { id: data.id, colorIdx: data.color_idx ?? 0 }
}

export async function actualizarCampo(input: {
  id: string
  nombre: string
  tipo: TipoCampo
  hectareas?: number | null
  actividad?: ActividadCampo | null
  ubicacion?: Partial<UbicacionCampo>
}): Promise<void> {
  const { error } = await supabase
    .from('campo')
    .update({
      nombre: input.nombre.trim(),
      tipo: input.tipo,
      hectareas: input.hectareas ?? null,
      actividad: input.actividad ?? null,
      // La ubicación sólo se pisa si vino: editar el nombre no borra el clima.
      ...(input.ubicacion
        ? {
            provincia: input.ubicacion.provincia ?? null,
            localidad: input.ubicacion.localidad ?? null,
            lat: input.ubicacion.lat ?? null,
            lon: input.ubicacion.lon ?? null,
          }
        : {}),
    })
    .eq('id', input.id)
  if (error) throw errorDeBase(error)
}

/**
 * Sólo la actividad: el onboarding la calcula de lo que hay en cada potrero
 * después de guardarlos, y no tiene por qué reescribir el resto del campo.
 */
export async function actualizarActividadCampo(id: string, actividad: ActividadCampo | null): Promise<void> {
  const { error } = await supabase.from('campo').update({ actividad }).eq('id', id)
  if (error) throw errorDeBase(error)
}

/**
 * Edición del potrero desde el mapa (vista satelital/plano): estado de ciclo,
 * hectáreas y cultivo en una sola escritura. `actualizarPotrero` no toca
 * `cultivo`; este sí, porque el panel del mapa lo edita.
 */
export async function actualizarPotreroMapa(input: {
  id: string
  /** Sólo si cambia: el número con su letra. La letra la fuerza la base, y sólo la cambia el dueño. */
  nombre?: string
  estadoCiclo: EstadoCiclo
  hectareas?: number | null
  cultivo?: string | null
}): Promise<void> {
  const { error } = await supabase
    .from('potrero')
    .update({
      estado_ciclo: input.estadoCiclo,
      hectareas: input.hectareas ?? null,
      cultivo: input.cultivo ?? null,
      ...(input.nombre ? { nombre: input.nombre } : {}),
    })
    .eq('id', input.id)
  if (error) throw error.code === '23505' ? errorDePotrero(error) : errorDeBase(error)
}

export async function listPotreros(campoId: string): Promise<Potrero[]> {
  const { data, error } = await supabase
    .from('potrero')
    .select('*')
    .eq('campo_id', campoId)
    .order('nombre')
  if (error) throw errorDeBase(error)
  return data
}

/**
 * Alta de potrero. Se manda el NÚMERO; la LETRA la pone el trigger de la DB
 * (la del campo: 1A en el campo A, 1B en el B). Devuelve el nombre real.
 */
/** El nombre del potrero es único por campo (uq_potrero_nombre_por_campo). */
function errorDePotrero(error: { code?: string; message: string }): Error {
  return new Error(
    error.code === '23505' ? 'Ya hay un potrero con ese número en este campo. Elegí otro número.' : error.message,
  )
}

export async function crearPotrero(input: {
  empresaId: string
  campoId: string
  nombre: string
  estadoCiclo: EstadoCiclo
  hectareas?: number | null
}): Promise<{ id: string; nombre: string }> {
  const { data, error } = await supabase
    .from('potrero')
    .insert({
      empresa_id: input.empresaId,
      campo_id: input.campoId,
      nombre: input.nombre.trim(),
      estado_ciclo: input.estadoCiclo,
      hectareas: input.hectareas ?? null,
    })
    .select('id, nombre')
    .single()
  if (error) throw errorDePotrero(error)
  return { id: data.id, nombre: data.nombre }
}

/**
 * Borra un potrero recién creado (onboarding, "Volver" a corregir). Sólo
 * para potreros sin historia: los animales quedan sin potrero (SET NULL),
 * las observaciones se van en cascada.
 */
export type QueHacer = 'guardar' | 'borrar'

/**
 * Elimina un campo con todo lo suyo (Lau, 23/12). Lo hace la base en una sola
 * operación: o sale todo, o no cambia nada. Si falta decidir algo, falla.
 */
export async function eliminarCampo(x: { id: string; potreroDestino: string | null; borrarAnimales: boolean; pagado: QueHacer | null; pendiente: QueHacer | null }): Promise<void> {
  const { error } = await supabase.rpc('eliminar_campo', {
    p_campo_id: x.id,
    p_potrero_destino: x.potreroDestino ?? undefined,
    p_borrar_animales: x.borrarAnimales,
    p_pagado: x.pagado ?? undefined,
    p_pendiente: x.pendiente ?? undefined,
  })
  if (error) throw errorDeBase(error)
}

/**
 * Elimina un potrero vacío (30/12). Lo controla la base: sólo el dueño, y sólo si no tiene nada cargado
 * ni es el único del campo. Si no se puede, el error dice por qué, escrito para el productor.
 */
export async function eliminarPotreroVacio(id: string): Promise<void> {
  const { error } = await supabase.rpc('eliminar_potrero_vacio', { p_potrero_id: id })
  if (error) throw errorDeBase(error)
}

export async function eliminarPotrero(id: string): Promise<void> {
  const { error } = await supabase.from('potrero').delete().eq('id', id)
  if (error) throw errorDeBase(error)
}

export async function actualizarPotrero(input: {
  id: string
  /** Solo el NÚMERO importa: la LETRA la fuerza el trigger de la DB a la del
   *  campo. Se manda el número (o número+letra) y la letra queda fija. */
  nombre: string
  estadoCiclo: EstadoCiclo
  hectareas?: number | null
}): Promise<void> {
  const { error } = await supabase
    .from('potrero')
    .update({
      nombre: input.nombre.trim(),
      estado_ciclo: input.estadoCiclo,
      hectareas: input.hectareas ?? null,
    })
    .eq('id', input.id)
  if (error) throw errorDePotrero(error)
}

// ===== Datos del mapa de un campo (geometría + uso + stock) =====

export type PotreroMapa = {
  id: string
  nombre: string
  poligono: LatLng[] | null
  estadoCiclo: EstadoCiclo
  hectareas: number | null
  cultivo: string | null
  cabezas: number
}

export type CampoMapa = {
  id: string
  nombre: string
  tipo: TipoCampo
  contorno: LatLng[] | null
  potreros: PotreroMapa[]
}

/** Todo lo que la vista satelital necesita de un campo, desde la base real. */
export async function getCampoMapa(campoId: string): Promise<CampoMapa | null> {
  const [{ data: campo, error: eC }, { data: pots, error: eP }, { data: stock, error: eS }] =
    await Promise.all([
      supabase
        .from('campo')
        .select('id, nombre, tipo, contorno')
        .eq('id', campoId)
        .maybeSingle(),
      supabase
        .from('potrero')
        .select('id, nombre, poligono, estado_ciclo, hectareas, cultivo')
        .eq('campo_id', campoId)
        .order('nombre'),
      supabase.from('v_stock_potrero').select('potrero_id, cabezas'),
    ])
  if (eC) throw errorDeBase(eC)
  if (eP) throw errorDeBase(eP)
  if (eS) throw errorDeBase(eS)
  if (!campo) return null

  const cab = new Map((stock ?? []).map((s) => [s.potrero_id, s.cabezas ?? 0]))
  return {
    id: campo.id,
    nombre: campo.nombre,
    tipo: campo.tipo,
    contorno: (campo.contorno as LatLng[] | null) ?? null,
    potreros: (pots ?? []).map((p) => ({
      id: p.id,
      nombre: p.nombre,
      poligono: (p.poligono as LatLng[] | null) ?? null,
      estadoCiclo: p.estado_ciclo,
      hectareas: p.hectareas,
      cultivo: p.cultivo,
      cabezas: cab.get(p.id) ?? 0,
    })),
  }
}

// ===== Geometría (jsonb de [lat,lng]) =====

export async function setCampoContorno(
  campoId: string,
  contorno: LatLng[] | null,
  /**
   * Varias partidas (07/12): las partes separadas del mismo campo y los números de
   * partida. Sin esto, el campo queda de una sola parte; sin borde, sin nada.
   */
  extra?: { otrasPartes?: LatLng[][]; partidas?: { partida: string; ha: number }[] },
): Promise<void> {
  const { error } = await supabase
    .from('campo')
    .update({
      contorno,
      // Sin `extra` (ajustar el borde desde otro lado) las partes y partidas quedan como estaban.
      ...(!contorno ? { otras_partes: [], partidas: null } : {}),
      ...(contorno && extra?.otrasPartes ? { otras_partes: extra.otrasPartes } : {}),
      ...(contorno && extra?.partidas ? { partidas: extra.partidas.length ? extra.partidas : null } : {}),
      // El contorno manda sobre la localidad: el clima pasa al centro real.
      ...(centroDelCampo({ lat: null, lon: null, contorno }) ?? {}),
    })
    .eq('id', campoId)
  if (error) throw errorDeBase(error)
}

export async function setPotreroPoligono(
  potreroId: string,
  poligono: LatLng[] | null,
): Promise<void> {
  const { error } = await supabase
    .from('potrero')
    .update({ poligono })
    .eq('id', potreroId)
  if (error) throw errorDeBase(error)
}

// ===== Infraestructura (molino / laguna / tranquera / manga) =====

export async function listInfraestructura(
  campoId: string,
): Promise<Infraestructura[]> {
  const { data, error } = await supabase
    .from('infraestructura')
    .select('*')
    .eq('campo_id', campoId)
  if (error) throw errorDeBase(error)
  return data
}

export async function crearInfraestructura(
  input: TablesInsert<'infraestructura'>,
): Promise<Infraestructura> {
  const { data, error } = await supabase
    .from('infraestructura')
    .insert(input)
    .select('*')
    .single()
  if (error) throw errorDeBase(error)
  return data
}

export async function actualizarInfraestructura(
  id: string,
  patch: TablesUpdate<'infraestructura'>,
): Promise<void> {
  const { error } = await supabase
    .from('infraestructura')
    .update(patch)
    .eq('id', id)
  if (error) throw errorDeBase(error)
}

export async function borrarInfraestructura(id: string): Promise<void> {
  const { error } = await supabase.from('infraestructura').delete().eq('id', id)
  if (error) throw errorDeBase(error)
}

// ===== Lotes (tropa dentro de un potrero) =====

export async function listLotes(campoId: string): Promise<Lote[]> {
  const { data, error } = await supabase
    .from('lote')
    .select('*, potrero!inner(campo_id)')
    .eq('potrero.campo_id', campoId)
  if (error) throw errorDeBase(error)
  // Quitar el join anidado (solo se usó para filtrar por campo).
  return (data ?? []).map((row) => {
    const { potrero, ...lote } = row
    void potrero
    return lote as Lote
  })
}

/** Un lote del campo con su composición (categorías) y dispersión (potreros). */
export type LoteReparto = {
  id: string
  nombre: string
  proposito: string | null
  totalCabezas: number
  composicion: { categoria: Categoria; cabezas: number }[]
  dispersion: { potreroId: string; potreroNombre: string; cabezas: number }[]
}

/**
 * Lotes de un campo con cómo están compuestos (por categoría) y cómo están
 * dispersados (por potrero). El conteo sale de los animales activos; los
 * potreros donde el lote está registrado sin animales (`lote_potrero`) también
 * aparecen, con 0.
 */
export async function getLotesDelCampo(campoId: string): Promise<LoteReparto[]> {
  const [{ data: pots, error: eP }, { data: lotes, error: eL }] = await Promise.all([
    supabase.from('potrero').select('id, nombre').eq('campo_id', campoId).order('nombre'),
    supabase
      .from('lote')
      .select('id, nombre, proposito')
      .eq('campo_id', campoId)
      .order('nombre'),
  ])
  if (eP) throw errorDeBase(eP)
  if (eL) throw errorDeBase(eL)
  const loteList = lotes ?? []
  if (loteList.length === 0) return []

  const potNombre = new Map((pots ?? []).map((p) => [p.id, p.nombre]))
  const loteIds = loteList.map((l) => l.id)

  const [{ data: animales, error: eA }, { data: lp, error: eLP }] = await Promise.all([
    supabase
      .from('v_animal_con_caravana')
      .select('lote_id, categoria, potrero_id, estado')
      .eq('estado', 'activo')
      .in('lote_id', loteIds),
    supabase.from('lote_potrero').select('lote_id, potrero_id').in('lote_id', loteIds),
  ])
  if (eA) throw errorDeBase(eA)
  if (eLP) throw errorDeBase(eLP)

  const catPorLote = new Map<string, Map<Categoria, number>>()
  const potPorLote = new Map<string, Map<string, number>>()
  for (const a of animales ?? []) {
    if (!a.lote_id) continue
    if (a.categoria) {
      const m = catPorLote.get(a.lote_id) ?? new Map<Categoria, number>()
      m.set(a.categoria, (m.get(a.categoria) ?? 0) + 1)
      catPorLote.set(a.lote_id, m)
    }
    if (a.potrero_id) {
      const m = potPorLote.get(a.lote_id) ?? new Map<string, number>()
      m.set(a.potrero_id, (m.get(a.potrero_id) ?? 0) + 1)
      potPorLote.set(a.lote_id, m)
    }
  }
  // Potreros registrados sin animales (unificados / reserva) → aparecen con 0.
  for (const r of lp ?? []) {
    const m = potPorLote.get(r.lote_id) ?? new Map<string, number>()
    if (!m.has(r.potrero_id)) m.set(r.potrero_id, 0)
    potPorLote.set(r.lote_id, m)
  }

  return loteList.map((l) => {
    const composicion = [...(catPorLote.get(l.id)?.entries() ?? [])]
      .map(([categoria, cabezas]) => ({ categoria, cabezas }))
      .sort((a, b) => b.cabezas - a.cabezas)
    const dispersion = [...(potPorLote.get(l.id)?.entries() ?? [])]
      .map(([potreroId, cabezas]) => ({
        potreroId,
        potreroNombre: potNombre.get(potreroId) ?? '—',
        cabezas,
      }))
      .sort((a, b) => b.cabezas - a.cabezas || a.potreroNombre.localeCompare(b.potreroNombre))
    return {
      id: l.id,
      nombre: l.nombre,
      proposito: l.proposito,
      totalCabezas: composicion.reduce((s, c) => s + c.cabezas, 0),
      composicion,
      dispersion,
    }
  })
}

export async function crearLote(input: TablesInsert<'lote'>): Promise<Lote> {
  const { data, error } = await supabase
    .from('lote')
    .insert(input)
    .select('*')
    .single()
  if (error) throw errorDeBase(error)
  return data
}

export async function actualizarLote(
  id: string,
  patch: TablesUpdate<'lote'>,
): Promise<void> {
  const { error } = await supabase.from('lote').update(patch).eq('id', id)
  if (error) throw errorDeBase(error)
}

export async function borrarLote(id: string): Promise<void> {
  const { error } = await supabase.from('lote').delete().eq('id', id)
  if (error) throw errorDeBase(error)
}

/** Asigna (o desasigna con loteId=null) un conjunto de animales a un lote. */
export async function asignarAnimalesALote(
  loteId: string | null,
  animalIds: string[],
): Promise<void> {
  if (animalIds.length === 0) return
  const { error } = await supabase
    .from('animal')
    .update({ lote_id: loteId })
    .in('id', animalIds)
  if (error) throw errorDeBase(error)
}

/**
 * Centro del campo para el pronóstico: el centroide del contorno si lo tiene
 * (más exacto, y es lo que la migración backfilleó), si no la localidad
 * geocodificada (lat/lon), si no nada — y el clima pide cargar la ubicación.
 */
export function centroDelCampo(campo: {
  lat: number | null
  lon: number | null
  contorno?: LatLng[] | Json | null
}): { lat: number; lon: number } | null {
  const c = campo.contorno
  if (Array.isArray(c) && c.length >= 3) {
    const pts = c as LatLng[]
    const lat = pts.reduce((s, p) => s + p[0], 0) / pts.length
    const lon = pts.reduce((s, p) => s + p[1], 0) / pts.length
    if (Number.isFinite(lat) && Number.isFinite(lon)) return { lat, lon }
  }
  if (campo.lat != null && campo.lon != null) return { lat: campo.lat, lon: campo.lon }
  return null
}
