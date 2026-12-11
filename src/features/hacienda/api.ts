import { supabase } from '@/lib/supabase/client'
import type { Database } from '@/lib/supabase/types'
import { errorDeBase } from '@/lib/error-de-base'
import { todasLasFilas } from '@/lib/todas-las-filas'

type CategoriaAnimal = Database['public']['Enums']['categoria_animal']
type PropositoLote = Database['public']['Enums']['proposito_lote']

export type AnimalConCaravana =
  Database['public']['Views']['v_animal_con_caravana']['Row']
export type Evento = Database['public']['Tables']['evento']['Row']

export async function listAnimales(): Promise<AnimalConCaravana[]> {
  // Todos, de a tandas: un rodeo de más de 1000 cabezas se cortaba en silencio.
  return todasLasFilas((desde, hasta) =>
    supabase
      .from('v_animal_con_caravana')
      .select('*')
      .order('created_at', { ascending: false })
      .order('id')
      .range(desde, hasta),
  )
}

export async function getAnimal(id: string): Promise<AnimalConCaravana | null> {
  const { data, error } = await supabase
    .from('v_animal_con_caravana')
    .select('*')
    .eq('id', id)
    .maybeSingle()
  if (error) throw error
  return data
}

/** Evento del historial con la nota de voz ya firmada (si tiene). */
export type EventoConAudio = Evento & { audioFirmado: string | null }

export async function getEventos(animalId: string): Promise<EventoConAudio[]> {
  const { data, error } = await supabase
    .from('evento')
    .select('*')
    .eq('animal_id', animalId)
    .order('fecha', { ascending: false })
    .order('created_at', { ascending: false })
  if (error) throw error

  // Notas de voz (manga): firmar en lote desde el bucket privado.
  const paths = (data ?? [])
    .map((e) => e.audio_url)
    .filter((p): p is string => !!p)
  const firmadas = new Map<string, string>()
  if (paths.length) {
    const { data: urls } = await supabase.storage
      .from('comprobantes')
      .createSignedUrls(paths, 3600)
    for (const u of urls ?? [])
      if (u.path && u.signedUrl) firmadas.set(u.path, u.signedUrl)
  }
  return (data ?? []).map((e) => ({
    ...e,
    audioFirmado: e.audio_url ? (firmadas.get(e.audio_url) ?? null) : null,
  }))
}

/**
 * Eventos que alimentan las señales del rodeo (tacto/sanidad/pesaje/parto),
 * de TODOS los animales de la empresa (la RLS acota). Livianito: 4 columnas.
 */
export async function listEventosSenales() {
  const { data, error } = await supabase
    .from('evento')
    .select('animal_id, tipo, fecha, datos')
    .in('tipo', ['tacto', 'sanidad', 'pesaje', 'parto'])
    .order('fecha', { ascending: false })
    .limit(5000)
  if (error) throw error
  return data ?? []
}

/** Nombre de la tropa (lote) de un animal, para la ficha. */
export async function getLote(id: string) {
  const { data, error } = await supabase
    .from('lote')
    .select('id, nombre, proposito')
    .eq('id', id)
    .maybeSingle()
  if (error) throw error
  return data
}

export async function listPotreros() {
  const { data, error } = await supabase
    .from('potrero')
    .select('id, nombre, campo_id')
    .order('nombre')
  if (error) throw error
  return data
}

export type StockPotrero = { potrero_id: string | null; nombre: string; cabezas: number }

export async function getStockPorPotrero(): Promise<StockPotrero[]> {
  const [{ data: stock, error: e1 }, { data: potreros, error: e2 }] =
    await Promise.all([
      supabase.from('v_stock_potrero').select('potrero_id, cabezas'),
      supabase.from('potrero').select('id, nombre'),
    ])
  if (e1) throw e1
  if (e2) throw e2
  const nombres = new Map((potreros ?? []).map((p) => [p.id, p.nombre]))
  return (stock ?? []).map((s) => ({
    potrero_id: s.potrero_id,
    nombre: s.potrero_id ? (nombres.get(s.potrero_id) ?? '—') : 'Sin potrero',
    cabezas: s.cabezas ?? 0,
  }))
}

export type NuevoAnimal = {
  empresaId: string
  numeroRfid: string
  numeroVisual?: string
  categoria: CategoriaAnimal
  // sexo NO se carga: lo deriva Postgres desde la categoría (columna generada).
  potreroId?: string | null
  origen?: string
  fechaNacimiento?: string | null
}

/**
 * Alta de animal con caravana MANUAL (Bluetooth diferido).
 * Usa la RPC transaccional `crear_animal` (animal + caravana + evento 'alta'
 * en una sola transacción atómica). Devuelve el id del animal.
 */
export async function crearAnimal(input: NuevoAnimal): Promise<string> {
  const { data, error } = await supabase.rpc('crear_animal', {
    p_empresa_id: input.empresaId,
    p_categoria: input.categoria,
    p_numero_rfid: input.numeroRfid.trim(),
    p_numero_visual: input.numeroVisual?.trim() || undefined,
    p_potrero_id: input.potreroId || undefined,
    p_origen: input.origen?.trim() || undefined,
    p_fecha_nacimiento: input.fechaNacimiento || undefined,
  })
  if (error) throw errorDeBase(error)
  return data
}

/** Una fila de la carga: categoría + cuántas cabezas de esa categoría. */
export type ItemCargaMasiva = { categoria: CategoriaAnimal; cantidad: number }

/** Un destino de la carga: un potrero del campo con sus categorías/cantidades.
 *  `potreroId: null` = sin asignar (los animales quedan sin potrero). */
export type BloqueCarga = {
  potreroId: string | null
  items: ItemCargaMasiva[]
}

export type CargaMasiva = {
  empresaId: string
  /** El lote pertenece a este campo (puede estar en varios de sus potreros). */
  campoId?: string | null
  /** Sumar a una tropa YA existente (se ignora loteNombre/loteProposito). */
  loteId?: string
  /** Si se da un nombre de lote (y no loteId), se crea la tropa nueva. */
  loteNombre?: string
  loteProposito?: PropositoLote
  origen?: string
  /** Uno o más potreros con sus cantidades (el mismo lote repartido). */
  bloques: BloqueCarga[]
}

/**
 * Carga masiva por lote SIN caravana, repartida en uno o más potreros del
 * campo, en UNA sola transacción (RPC `crear_lote_repartido`): crea el lote en
 * el campo, lo registra en cada potrero (`lote_potrero`, M:N) y crea los
 * animales distribuidos (el sexo lo deriva Postgres). Atómico: o todo, o nada.
 * Devuelve cuántos animales se crearon. Se caravanean después en la manga.
 */
export async function crearAnimalesMasivo(input: CargaMasiva): Promise<number> {
  // Un bloque por potrero; items sin cantidad se descartan. Los bloques con
  // potrero pero sin animales igual registran el potrero del lote (unificados).
  const bloques = input.bloques.map((b) => ({
    potrero_id: b.potreroId ?? null,
    items: b.items.filter((it) => it.cantidad > 0),
  }))
  const totalItems = bloques.reduce(
    (s, b) => s + b.items.reduce((x, it) => x + it.cantidad, 0),
    0,
  )
  if (totalItems === 0) throw new Error('No hay cantidades para cargar')

  const { data, error } = await supabase.rpc('crear_lote_repartido', {
    p_empresa_id: input.empresaId,
    p_campo_id: input.campoId || undefined,
    p_lote_id: input.loteId || undefined,
    p_lote_nombre: input.loteNombre?.trim() || undefined,
    p_lote_proposito: input.loteProposito || undefined,
    p_origen: input.origen?.trim() || undefined,
    p_bloques: bloques,
  })
  if (error) throw errorDeBase(error)
  const res = data as { lote_id: string | null; total: number }
  return res.total
}

/** Una tropa presente en un potrero, con su composición. `loteId: null` agrupa
 *  los animales sueltos (sin tropa). `sinCaravana` permite avisar en la UI
 *  cuando un movimiento por cantidad va a tocar animales identificados. */
export type TropaDelPotrero = {
  loteId: string | null
  nombre: string | null
  proposito: string | null
  cabezas: number
  composicion: { categoria: CategoriaAnimal; cabezas: number; sinCaravana: number }[]
}

/** Tropas (y sueltos) que ocupan un potrero, derivadas de los animales activos. */
export async function getTropasDelPotrero(
  potreroId: string,
): Promise<TropaDelPotrero[]> {
  // De a tandas: un potrero grande pasa de 1000 cabezas y la cuenta daba de menos.
  const animales = await todasLasFilas((desde, hasta) =>
    supabase
      .from('v_animal_con_caravana')
      .select('id, lote_id, categoria, caravana_rfid')
      .eq('potrero_id', potreroId)
      .eq('estado', 'activo')
      .order('id')
      .range(desde, hasta),
  )

  const porLote = new Map<
    string | null,
    Map<CategoriaAnimal, { cabezas: number; sinCaravana: number }>
  >()
  for (const a of animales ?? []) {
    if (!a.categoria) continue
    const cats = porLote.get(a.lote_id) ?? new Map()
    const c = cats.get(a.categoria) ?? { cabezas: 0, sinCaravana: 0 }
    c.cabezas += 1
    if (!a.caravana_rfid) c.sinCaravana += 1
    cats.set(a.categoria, c)
    porLote.set(a.lote_id, cats)
  }

  const loteIds = [...porLote.keys()].filter((k): k is string => k !== null)
  const nombres = new Map<string, { nombre: string; proposito: string | null }>()
  if (loteIds.length > 0) {
    const { data: lotes, error: eL } = await supabase
      .from('lote')
      .select('id, nombre, proposito')
      .in('id', loteIds)
    if (eL) throw errorDeBase(eL)
    for (const l of lotes ?? []) nombres.set(l.id, l)
  }

  return [...porLote.entries()]
    .map(([loteId, cats]) => ({
      loteId,
      nombre: loteId ? (nombres.get(loteId)?.nombre ?? '—') : null,
      proposito: loteId ? (nombres.get(loteId)?.proposito ?? null) : null,
      cabezas: [...cats.values()].reduce((s, c) => s + c.cabezas, 0),
      composicion: [...cats.entries()].map(([categoria, c]) => ({
        categoria,
        cabezas: c.cabezas,
        sinCaravana: c.sinCaravana,
      })),
    }))
    .sort((a, b) => (a.nombre ?? 'zzz').localeCompare(b.nombre ?? 'zzz'))
}

/** Tropas de un campo (para elegir tropa destino al mover). */
export async function listTropasCampo(campoId: string) {
  const { data, error } = await supabase
    .from('lote')
    .select('id, nombre, proposito')
    .eq('campo_id', campoId)
    .order('nombre')
  if (error) throw errorDeBase(error)
  return data ?? []
}

export type MoverAnimalesInput = {
  empresaId: string
  operacionId?: string
  /** Requerido salvo cuando se mueven animales puntuales. */
  potreroOrigenId?: string
  potreroDestinoId: string
  /** Tropa de origen (null = animales sueltos). */
  loteId: string | null
  /** Qué se mueve: la tropa entera del potrero, o cantidades por categoría. */
  seleccion: { todo: true } | { items: ItemCargaMasiva[] } | { animalIds: string[] }
  /** A qué tropa llegan. Omitido = conservan la de origen (cruzar de campo
   *  conservando tropa solo vale si se muda entera; lo valida Postgres). */
  destino?: { loteId: string } | { nuevoNombre: string }
}

export type MoverAnimalesResult = {
  movidos: number
  loteDestinoId: string | null
  tropaMudada: boolean
}

/**
 * Mover animales entre potreros (y campos) en UNA transacción (RPC
 * `mover_animales`): update de potrero/tropa + un evento 'movimiento' por
 * animal + `lote_potrero` coherente. Al mover por cantidad elige primero los
 * SIN caravana. Atómico: o todo, o nada.
 */
export async function moverAnimales(
  input: MoverAnimalesInput,
): Promise<MoverAnimalesResult> {
  const { data, error } = await supabase.rpc('mover_animales', {
    p_empresa_id: input.empresaId,
    p_alta_id: input.operacionId,
    p_potrero_destino: input.potreroDestinoId,
    p_potrero_origen: input.potreroOrigenId || undefined,
    p_lote_id: input.loteId ?? undefined,
    ...('todo' in input.seleccion
      ? { p_todo: true }
      : 'animalIds' in input.seleccion
        ? { p_animal_ids: input.seleccion.animalIds }
        : { p_items: input.seleccion.items.filter((it) => it.cantidad > 0) }),
    ...(input.destino && 'loteId' in input.destino
      ? { p_lote_destino: input.destino.loteId }
      : {}),
    ...(input.destino && 'nuevoNombre' in input.destino
      ? { p_lote_nuevo: input.destino.nuevoNombre.trim() }
      : {}),
  })
  if (error) throw errorDeBase(error)
  const res = data as {
    movidos: number
    lote_destino_id: string | null
    tropa_mudada: boolean
  }
  return {
    movidos: res.movidos,
    loteDestinoId: res.lote_destino_id,
    tropaMudada: res.tropa_mudada,
  }
}

/** Dar de baja (vendido/muerto) + dejar el evento en el historial (RPC). */
export async function darBaja(input: {
  animalId: string
  estado: 'vendido' | 'muerto'
  motivo?: string
  fecha?: string
}): Promise<void> {
  const { error } = await supabase.rpc('dar_baja_animal', {
    p_animal_id: input.animalId,
    p_estado: input.estado,
    p_motivo: input.motivo?.trim() || undefined,
    p_fecha: input.fecha || undefined,
  })
  if (error) throw errorDeBase(error)
}

/** Tipos de evento que se cargan a mano (alta/baja/cambio_caravana son automáticos). */
export const TIPOS_EVENTO_MANUAL = [
  'sanidad',
  'parto',
  'pesaje',
  'servicio',
  'tacto',
  'destete',
  'castracion',
  'movimiento',
  'nota',
] as const
export type TipoEventoManual = (typeof TIPOS_EVENTO_MANUAL)[number]

/** Registrar un evento en el historial append-only del animal (insert directo).
 *  `datos` lleva el detalle estructurado según el tipo (ver senales.ts):
 *  pesaje {kg} · tacto {resultado, meses} · sanidad {tratamiento, retiro_hasta}. */
export async function registrarEvento(input: {
  empresaId: string
  animalId: string
  tipo: TipoEventoManual
  fecha: string
  nota?: string
  datos?: Record<string, unknown>
}): Promise<void> {
  const { error } = await supabase.from('evento').insert({
    empresa_id: input.empresaId,
    animal_id: input.animalId,
    tipo: input.tipo,
    fecha: input.fecha,
    nota: input.nota?.trim() || null,
    datos: (input.datos ?? {}) as Database['public']['Tables']['evento']['Insert']['datos'],
  })
  if (error) throw errorDeBase(error)
}

/**
 * Deshace un alta del onboarding para volver a cargarla: borra los
 * animales activos de esos potreros que entraron con origen 'onboarding'.
 * Caravanas y eventos se van en cascada; no toca nada cargado por otro
 * camino.
 */
export async function borrarAltaOnboarding(potreroIds: string[]): Promise<void> {
  if (potreroIds.length === 0) return
  const { error } = await supabase
    .from('animal')
    .delete()
    .in('potrero_id', potreroIds)
    .eq('origen', 'onboarding')
  if (error) throw errorDeBase(error)
}

/** Igual que la anterior, para la hacienda cargada sin potrero (campo entero). */
export async function borrarAltaOnboardingSinPotrero(empresaId: string): Promise<void> {
  const { error } = await supabase
    .from('animal')
    .delete()
    .eq('empresa_id', empresaId)
    .is('potrero_id', null)
    .eq('origen', 'onboarding')
  if (error) throw errorDeBase(error)
}

export type MotivoSalida = 'venta' | 'muerte' | 'correccion'

/**
 * Salieron, por cantidad (RPC `salida_por_cantidad`): «vendí 12 terneros del
 * 11B» sin leer caravanas. Da de baja primero los sin caravana; los
 * caravaneados que entran en la cuenta quedan «pendientes de identificar».
 */
export async function salidaPorCantidad(input: {
  empresaId: string
  potreroId: string
  items: ItemCargaMasiva[]
  motivo: MotivoSalida
  fecha?: string
  nota?: string
  /** Las que se sabe que salieron (visible o electrónica). */
  caravanas?: string[]
}): Promise<{ salieron: number; sinIdentificar: number; salidaId: string }> {
  const { data, error } = await supabase.rpc('salida_por_cantidad', {
    p_empresa_id: input.empresaId,
    p_potrero_id: input.potreroId,
    p_items: input.items.filter((it) => it.cantidad > 0),
    p_motivo: input.motivo,
    p_fecha: input.fecha || undefined,
    p_nota: input.nota?.trim() || undefined,
    p_caravanas: input.caravanas?.length ? input.caravanas : undefined,
  })
  if (error) throw errorDeBase(error)
  const r = data as { salieron: number; sin_identificar: number; salida_id: string }
  return { salieron: r.salieron, sinIdentificar: r.sin_identificar, salidaId: r.salida_id }
}

export type SalidaSinIdentificar = {
  salidaId: string
  potreroId: string
  categoria: CategoriaAnimal
  motivo: 'venta' | 'muerte'
  fecha: string
  pendientes: number
  posibles: number
  /** Los animales que pueden ser los que salieron (estaban ahí y siguen). */
  posiblesIds: string[]
}

/**
 * Las salidas que restaron el número sin decir qué animal fue: una por venta
 * o muerte, con cuántas faltan identificar y sus posibles.
 */
export async function listSalidasSinIdentificar(): Promise<SalidaSinIdentificar[]> {
  // Todas, de a tandas: las posibles son una fila por venta y por animal del potrero, y con
  // unas pocas ventas sin identificar en un potrero grande pasaban de 1000 y se cortaban: la
  // ficha de una vaca posible no preguntaba «¿Fue ésta?» (18/11).
  const [salidas, posibles, animales] = await Promise.all([
    todasLasFilas((desde, hasta) =>
      supabase.from('v_salidas_sin_identificar').select('salida_id, potrero_id, categoria, motivo, fecha, pendientes, posibles').order('created_at').order('salida_id').range(desde, hasta),
    ),
    todasLasFilas((desde, hasta) => supabase.from('v_posibles_salida').select('salida_id, animal_id').order('salida_id').order('animal_id').range(desde, hasta)),
    todasLasFilas((desde, hasta) => supabase.from('v_animal_con_caravana').select('id, categoria, potrero_id').order('id').range(desde, hasta)),
  ])
  const porAnimal = new Map(animales.map((animal) => [animal.id, animal]))
  const porSalida = new Map<string, string[]>()
  for (const { salida_id, animal_id } of posibles) {
    if (!salida_id || !animal_id) continue
    const animal = porAnimal.get(animal_id)
    if (!animal?.categoria || !animal.potrero_id) continue
    const clave = claveSalida({ salidaId: salida_id, categoria: animal.categoria, potreroId: animal.potrero_id })
    const ids = porSalida.get(clave) ?? []
    ids.push(animal_id)
    porSalida.set(clave, ids)
  }
  return salidas.map((s) => {
    const clave = claveSalida({ salidaId: s.salida_id!, categoria: s.categoria!, potreroId: s.potrero_id! })
    const posiblesIds = porSalida.get(clave) ?? []
    return {
      salidaId: s.salida_id!,
      potreroId: s.potrero_id!,
      categoria: s.categoria!,
      motivo: s.motivo === 'muerte' ? 'muerte' : 'venta',
      fecha: s.fecha!,
      pendientes: s.pendientes ?? 0,
      posibles: posiblesIds.length,
      posiblesIds,
    }
  })
}

export function claveSalida(salida: Pick<SalidaSinIdentificar, 'salidaId' | 'categoria' | 'potreroId'>): string {
  return [salida.salidaId, salida.categoria, salida.potreroId].join(':')
}

/** Por caravana (la planilla de la venta, o elegidas de la lista). */
export async function identificarSalida(input: { empresaId: string; caravanas: string[]; salidaId?: string }): Promise<{ identificadas: number }> {
  const { data, error } = await supabase.rpc('identificar_salida', { p_empresa_id: input.empresaId, p_caravanas: input.caravanas, p_salida_id: input.salidaId })
  if (error) throw errorDeBase(error)
  return data as { identificadas: number }
}

/** «Fue ésta»: desde la ficha o la lista. */
export async function identificarAnimal(input: { animalId: string; salidaId?: string }): Promise<void> {
  const { error } = await supabase.rpc('identificar_animal', { p_animal_id: input.animalId, p_salida_id: input.salidaId })
  if (error) throw errorDeBase(error)
}

/** «No sé cuál fue»: sale una cualquiera de las posibles y su ficha lo dice. */
export async function resolverSinSaber(input: { salidaId: string; animalIds: string[] }): Promise<number> {
  const { data, error } = await supabase.rpc('resolver_sin_saber', { p_salida_id: input.salidaId, p_animal_ids: input.animalIds })
  if (error) throw errorDeBase(error)
  return data as number
}

/** «Sigue en el campo»: la que salió sin identificar vuelve y la salida se reabre sin ella. */
export async function reabrirSinSaber(animalId: string): Promise<void> {
  const { error } = await supabase.rpc('reabrir_sin_saber', { p_animal_id: animalId })
  if (error) throw errorDeBase(error)
}

/** «Me equivoqué al cargarla»: rehace esa categoría con el potrero y la cantidad correctos (0 = no salió). */
export async function corregirSalida(input: { salidaId: string; categoria: CategoriaAnimal; potreroId: string; cantidad: number }): Promise<void> {
  const { error } = await supabase.rpc('corregir_salida', { p_salida_id: input.salidaId, p_categoria: input.categoria, p_potrero_id: input.potreroId, p_cantidad: input.cantidad })
  if (error) throw errorDeBase(error)
}

/** «Fue un error»: la salida entera se deshace. */
export async function anularSalida(salidaId: string): Promise<number> {
  const { data, error } = await supabase.rpc('anular_salida', { p_salida_id: salidaId })
  if (error) throw errorDeBase(error)
  return data as number
}

/** Cabezas por potrero y categoría, ya sin las salidas sin identificar: la fuente de todos los números. */
export async function listComposicion() {
  const { data, error } = await supabase.from('v_composicion_potrero').select('potrero_id, categoria, cabezas')
  if (error) throw errorDeBase(error)
  return data ?? []
}

/** La planilla: caravana para los que se cargaron por categoría. No crea animales. */
/**
 * Pone las caravanas de una planilla, todo o nada: cada número en el animal
 * exacto que eligió el productor, el chip a los que ya tenían la visible y el
 * alta de los que entraron sin cargarse.
 */
export async function asignarCaravanas(input: {
  empresaId: string
  lote: string
  filas: { animalId: string; visual: string | null; rfid: string | null; nacimiento: string | null; raza: string | null }[]
  chips: { animalId: string; rfid: string }[]
  altas: { categoria: CategoriaAnimal; potreroId: string; visual: string | null; rfid: string | null; nacimiento: string | null; raza: string | null }[]
}): Promise<{ asignadas: number; chips: number; altas: number }> {
  const { data, error } = await supabase.rpc('asignar_caravanas', {
    p_empresa_id: input.empresaId,
    p_lote: input.lote,
    p_filas: input.filas.map((f) => ({ animal_id: f.animalId, visual: f.visual, rfid: f.rfid, nacimiento: f.nacimiento, raza: f.raza })),
    p_chips: input.chips.map((c) => ({ animal_id: c.animalId, rfid: c.rfid })),
    p_altas: input.altas.map((a) => ({ categoria: a.categoria, potrero_id: a.potreroId, visual: a.visual, rfid: a.rfid, nacimiento: a.nacimiento, raza: a.raza })),
  })
  if (error) throw errorDeBase(error)
  return data as { asignadas: number; chips: number; altas: number }
}

/** Saca las caravanas de una carga (las que siguen puestas). */
export async function deshacerCaravanas(lote: string): Promise<number> {
  const { data, error } = await supabase.rpc('deshacer_caravanas', { p_lote: lote })
  if (error) throw errorDeBase(error)
  return data as number
}

/** Lo que se cambia desde «Corregir datos»: sólo van las claves que cambiaron. */
export type Correccion = Partial<{ categoria: CategoriaAnimal; fecha_nacimiento: string | null; raza: string | null; pelaje: string | null; visual: string | null; rfid: string | null; potrero_id: string }>

/** Corregir lo que estaba mal cargado, todo o nada; lo de antes queda en su historia (RPC). */
export async function corregirAnimal(input: { animalId: string; cambios: Correccion }): Promise<void> {
  const { error } = await supabase.rpc('corregir_animal', { p_animal_id: input.animalId, p_cambios: input.cambios })
  if (error) throw errorDeBase(error)
}

export type Baja = { animalId: string; fecha: string; estado: string; motivo: string | null; sinIdentificar: boolean }

/** La última baja de cada animal que salió (para la pestaña «Salieron» de Hacienda). */
export async function listBajas(): Promise<Baja[]> {
  const { data, error } = await supabase.from('evento').select('animal_id, fecha, datos, created_at').eq('tipo', 'baja').order('created_at', { ascending: false }).limit(5000)
  if (error) throw errorDeBase(error)
  const vistos = new Set<string>()
  const out: Baja[] = []
  for (const e of data ?? []) {
    if (vistos.has(e.animal_id)) continue
    vistos.add(e.animal_id)
    const d = (e.datos ?? {}) as Record<string, unknown>
    out.push({ animalId: e.animal_id, fecha: e.fecha, estado: String(d.estado ?? ''), motivo: typeof d.motivo === 'string' ? d.motivo : null, sinIdentificar: !!d.sin_identificar })
  }
  return out
}
