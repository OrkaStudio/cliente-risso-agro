// Inicio · «Lo que se cargó» (TASK-080, Fase 2; Lau eligió la muestra C el 07/12): lo que entró a la cuenta en los
// últimos días, por el bot o por la app, con quién lo cargó, cuándo y por dónde. Al lado de «Para atender hoy»:
// a la izquierda lo que te necesita, a la derecha lo que pasó. Puro: las filas que lee cada tabla entran ya crudas.

import { enLugarDelMonto, sinContrato } from '@/features/agenda/tropero/agenda'
import type { NombreIcono } from '@/components/tropero/icono'
import { hoyLocal } from '@/lib/fecha'

const PLURAL: Record<string, string> = { vaca: 'vacas', vaquillona: 'vaquillonas', ternero: 'terneros', ternera: 'terneras', novillo: 'novillos', novillito: 'novillitos', toro: 'toros', oveja: 'ovejas', cordero: 'corderos', cordera: 'corderas', carnero: 'carneros', capon: 'capones', yegua: 'yeguas', caballo: 'caballos' }
const cuantos = (n: number, c: string) => `${n} ${n === 1 ? c : (PLURAL[c] ?? `${c}s`)}`
const pesos = (n: number) => `$${Math.round(Math.abs(n)).toLocaleString('es-AR')}`
const PASTO: Record<string, string> = { abundante: 'pasto abundante', normal: 'pasto normal', escaso: 'pasto escaso', pelado: 'pasto pelado' }
const AGUA: Record<string, string> = { llena: 'agua llena', normal: 'agua normal', baja: 'agua baja', seca: 'agua seca' }
const LABOR: Record<string, string> = { laboreo: 'Laboreo', siembra: 'Siembra', fertilizacion: 'Fertilización', fumigacion: 'Fumigación', corte_forraje: 'Corte de forraje', cosecha: 'Cosecha' }

/** Adónde lleva cada fila: la compu y el celular tienen pantallas distintas (Lau, 17/11), cada uno traduce. */
export type Destino =
  | { a: 'animal'; id: string }
  | { a: 'potrero'; id: string; campoId: string | null }
  | { a: 'pago'; id: string }
  | { a: 'movimiento'; texto: string }
  | { a: 'clima' }

export type Tono = 'hacienda' | 'mal' | 'plata' | 'lluvia' | 'campo'

export type Cargado = {
  key: string
  /** created_at: cuándo se cargó (no la fecha del hecho). */
  cuando: string
  icono: NombreIcono
  tono: Tono
  titulo: string
  /** El monto, aparte, para mostrarlo en cifra: `mas` es plata que entra. */
  monto: { texto: string; mas: boolean } | null
  detalle: string | null
  createdBy: string | null
  canal: string
  campoId: string | null
  destino: Destino
  /** Si es plata, el movimiento: al abrir la fila se ve su ficha (Lau, 15/12). */
  movId?: string
}

// ===== Las filas crudas que lee cada tabla =====
export type EventoCrudo = { id: string; tipo: string; datos: Record<string, unknown> | null; nota: string | null; created_at: string; created_by: string | null; canal: string; animal_id: string; categoria: string; potreroId: string | null; potrero: string | null; campoId: string | null }
export type ObservacionCrudo = { id: string; created_at: string; created_by: string | null; canal: string; pasto: string | null; agua: string | null; electrico: string | null; novedad: string | null; potreroId: string; potrero: string; campoId: string | null }
export type LluviaCrudo = { id: string; created_at: string; created_by: string | null; canal: string; mm: number; campoId: string | null; campo: string | null }
export type MovimientoCrudo = { id: string; created_at: string; created_by: string | null; canal: string; tipo: string; estado: string; monto: number; descripcion: string | null; contraparte: string | null; fecha_vencimiento: string | null; campoId: string | null }
export type LaborCrudo = { id: string; created_at: string; created_by: string | null; canal: string; tipo: string; cultivo: string | null; potreroId: string; potrero: string; campoId: string | null }

const ddmm = (f: string) => `${f.slice(8, 10)}/${f.slice(5, 7)}`
const en = (potrero: string | null) => (potrero ? ` en el ${potrero}` : '')
const del = (potrero: string | null) => (potrero ? ` del ${potrero}` : '')

/** Las altas, bajas, vacunas y pases de una misma carga (misma hora, mismo tipo) van juntas: «Se vendieron 2 vacas del 2B». */
function deHacienda(evs: EventoCrudo[]): Cargado[] {
  const grupos = new Map<string, { e: EventoCrudo; n: number }>()
  for (const e of evs) {
    const d = e.datos ?? {}
    const k = [e.created_at, e.tipo, e.categoria, d.motivo ?? d.estado ?? '', d.tratamiento ?? '', d.potrero_destino_id ?? '', e.potreroId ?? ''].join('|')
    const g = grupos.get(k)
    if (g) g.n++
    else grupos.set(k, { e, n: 1 })
  }
  const r: Cargado[] = []
  for (const { e, n } of grupos.values()) {
    const d = e.datos ?? {}
    const a = cuantos(n, e.categoria)
    const motivo = String(d.motivo ?? d.estado ?? '')
    let titulo: string
    let tono: Tono = 'hacienda'
    let icono: NombreIcono = 'Vaca'
    let detalle: string | null = null
    if (e.tipo === 'alta') titulo = `${n === 1 ? 'Entró' : 'Entraron'} ${a}${en(e.potrero)}`
    else if (e.tipo === 'baja' && (motivo === 'venta' || motivo === 'vendido')) titulo = `${n === 1 ? 'Se vendió' : 'Se vendieron'} ${a}${del(e.potrero)}`
    else if (e.tipo === 'baja' && (motivo === 'muerte' || motivo === 'muerto')) {
      titulo = `${n === 1 ? 'Murió' : 'Murieron'} ${a}${en(e.potrero)}`
      tono = 'mal'
    } else if (e.tipo === 'baja') titulo = `${n === 1 ? 'Salió' : 'Salieron'} ${a}${del(e.potrero)}`
    else if (e.tipo === 'movimiento') {
      titulo = `${n === 1 ? 'Pasó' : 'Pasaron'} ${a}${d.potrero_origen ? ` del ${d.potrero_origen}${d.campo_eliminado ? ` de ${d.campo_eliminado} (eliminado)` : ''}` : ''}${d.potrero_destino ? ` al ${d.potrero_destino}` : ''}`
    } else if (e.tipo === 'sanidad') {
      titulo = `${String(d.tratamiento ?? 'Sanidad')}: ${a}`
      icono = 'Vacuna'
      detalle = e.nota
    } else continue
    const destinoPotrero = e.tipo === 'movimiento' ? ((d.potrero_destino_id as string) ?? e.potreroId) : e.potreroId
    r.push({
      key: `ev-${e.id}`,
      cuando: e.created_at,
      icono,
      tono,
      titulo,
      monto: null,
      detalle,
      createdBy: e.created_by,
      canal: e.canal,
      campoId: e.campoId,
      // Un solo animal, a su ficha; varios, al potrero donde se ve todo junto.
      destino: n === 1 ? { a: 'animal', id: e.animal_id } : destinoPotrero ? { a: 'potrero', id: destinoPotrero, campoId: e.campoId } : { a: 'animal', id: e.animal_id },
    })
  }
  return r
}

function deRecorrida(o: ObservacionCrudo): Cargado {
  const cortado = o.electrico === 'cortado'
  const mal = cortado || o.agua === 'seca' || o.pasto === 'pelado'
  const partes = [o.pasto && PASTO[o.pasto], o.agua && AGUA[o.agua], cortado && 'eléctrico cortado'].filter(Boolean) as string[]
  return {
    key: `ob-${o.id}`,
    cuando: o.created_at,
    icono: 'Recorrida',
    tono: mal ? 'mal' : 'campo',
    titulo: cortado ? `Eléctrico cortado en el ${o.potrero}` : `Recorrida del ${o.potrero}`,
    monto: null,
    detalle: [cortado ? partes.filter((p) => p !== 'eléctrico cortado').join(', ') : partes.join(', '), o.novedad && `«${o.novedad}»`].filter(Boolean).join(' · ') || null,
    createdBy: o.created_by,
    canal: o.canal,
    campoId: o.campoId,
    destino: { a: 'potrero', id: o.potreroId, campoId: o.campoId },
  }
}

function deLluvia(l: LluviaCrudo): Cargado {
  return { key: `ll-${l.id}`, cuando: l.created_at, icono: 'Lluvia', tono: 'lluvia', titulo: `Llovieron ${Number(l.mm).toLocaleString('es-AR')} mm${l.campo ? ` en ${l.campo}` : ''}`, monto: null, detalle: 'Tu pluviómetro', createdBy: l.created_by, canal: l.canal, campoId: l.campoId, destino: { a: 'clima' } }
}

const CUOTA = /\s*\(cuota \d+\/\d+\)$/i
/** Lo que se cargó de una vez en varios pagos (un alquiler, un sueldo que se repite) es una sola fila, no veinte (Lau, 21/12). */
function juntarSeries(ms: MovimientoCrudo[]): (MovimientoCrudo & { pagos?: number })[] {
  const series = new Map<string, MovimientoCrudo[]>()
  const r: (MovimientoCrudo & { pagos?: number })[] = []
  for (const m of ms) {
    if (m.estado !== 'pendiente' || !m.fecha_vencimiento || !CUOTA.test(m.descripcion ?? '')) { r.push(m); continue }
    const k = [m.created_at, m.tipo, m.campoId, m.created_by, m.descripcion!.replace(CUOTA, '')].join('|')
    series.set(k, [...(series.get(k) ?? []), m])
  }
  for (const s of series.values()) {
    const [primero] = s.sort((a, b) => a.fecha_vencimiento!.localeCompare(b.fecha_vencimiento!))
    r.push(s.length > 1 ? { ...primero!, pagos: Number(/\/(\d+)\)$/.exec(primero!.descripcion!)?.[1] ?? s.length) } : primero!)
  }
  return r
}

/** Plata: un gasto pagado, una deuda, un cobro o algo a cobrar. Nunca «reintegro» (Lau, plata sin reintegros). */
function dePlata(m: MovimientoCrudo & { pagos?: number }): Cargado {
  const entra = m.tipo === 'ingreso'
  const pendiente = m.estado === 'pendiente'
  const que = entra ? (pendiente ? 'A cobrar' : 'Cobro') : pendiente ? 'Deuda' : 'Gasto'
  const contrato = m.descripcion ? sinContrato(m.descripcion) : null
  const quien = (m.pagos ? contrato?.replace(CUOTA, '') : contrato) || m.contraparte
  const primero = m.pagos ? `${m.pagos} ${entra ? 'cobros' : 'pagos'}, desde` : entra ? 'Se cobra' : 'Vence'
  return {
    key: `mf-${m.id}`,
    cuando: m.created_at,
    icono: 'Plata',
    tono: 'plata',
    titulo: quien ? `${que} · ${quien}` : que,
    monto: enLugarDelMonto(m.monto, m.descripcion) === '' ? null : { texto: enLugarDelMonto(m.monto, m.descripcion) ?? `${entra ? '+' : ''}${pesos(m.monto)}`, mas: entra },
    detalle: pendiente && m.fecha_vencimiento ? `${primero} el ${ddmm(m.fecha_vencimiento)}${m.contraparte && m.descripcion ? ` · ${m.contraparte}` : ''}` : null,
    createdBy: m.created_by,
    canal: m.canal,
    campoId: m.campoId,
    // Lo pendiente se abre sobre el Inicio, en el mismo panel de «Ya lo pagué»; lo hecho, en Movimientos.
    destino: pendiente ? { a: 'pago', id: m.id } : { a: 'movimiento', texto: m.descripcion ?? '' },
    movId: m.id,
  }
}

function deLabor(l: LaborCrudo): Cargado {
  return { key: `lb-${l.id}`, cuando: l.created_at, icono: 'Campos', tono: 'campo', titulo: `${LABOR[l.tipo] ?? 'Labor'} en el ${l.potrero}`, monto: null, detalle: l.cultivo, createdBy: l.created_by, canal: l.canal, campoId: l.campoId, destino: { a: 'potrero', id: l.potreroId, campoId: l.campoId } }
}

export type Crudo = { eventos: EventoCrudo[]; observaciones: ObservacionCrudo[]; lluvias: LluviaCrudo[]; movimientos: MovimientoCrudo[]; labores: LaborCrudo[] }

/** Todo lo cargado, de lo más nuevo a lo más viejo, del campo elegido (o de todos). */
export function loCargado(c: Crudo, campoId: string | null): Cargado[] {
  return [
    ...deHacienda(c.eventos),
    ...c.observaciones.map(deRecorrida),
    ...c.lluvias.map(deLluvia),
    ...juntarSeries(c.movimientos.filter((m) => m.estado !== 'anulado')).map(dePlata),
    ...c.labores.map(deLabor),
  ]
    // Lo que no es de ningún campo (un gasto general) se ve también con un campo elegido.
    .filter((x) => !campoId || !x.campoId || x.campoId === campoId)
    .sort((a, b) => b.cuando.localeCompare(a.cuando))
}

/** El día en hora argentina de un created_at (AAAA-MM-DD). */
export const diaAR = (iso: string) => new Date(Date.parse(iso) - 3 * 3600_000).toISOString().slice(0, 10)

const DIAS = ['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado']
/** «Hoy», «Ayer», «El jueves» (esta semana) o «El 28/11». */
export function nombreDelDia(dia: string, hoy: string): string {
  const dias = Math.round((Date.parse(hoy) - Date.parse(dia)) / 86_400_000)
  if (dias <= 0) return 'Hoy'
  if (dias === 1) return 'Ayer'
  if (dias < 7) return `El ${DIAS[new Date(`${dia}T12:00:00`).getDay()]}`
  return `El ${ddmm(dia)}`
}

/** Las filas agrupadas por día, en orden. */
export function porDia(xs: Cargado[], hoy: string): { dia: string; nombre: string; filas: Cargado[] }[] {
  const r: { dia: string; nombre: string; filas: Cargado[] }[] = []
  for (const x of xs) {
    const d = diaAR(x.cuando)
    const ultimo = r.at(-1)
    if (ultimo?.dia === d) ultimo.filas.push(x)
    else r.push({ dia: d, nombre: nombreDelDia(d, hoy), filas: [x] })
  }
  return r
}

/** Las nuevas: lo que cargaron otros después de la visita anterior. Lo propio no cuenta como nuevo. */
export function nuevas(xs: Cargado[], desde: string | null, yo: string | null): number {
  return xs.filter((x) => (!desde || x.cuando > desde) && x.createdBy !== yo).length
}

/** «8 nuevas desde ayer», «Nada nuevo desde el jueves» o, sin visita anterior, lo de los últimos días. */
export function bajadaCargado(filas: Cargado[], anterior: string | null, yo: string | null, hoy = hoyLocal()): string {
  if (!filas.length) return 'Nada en los últimos 7 días'
  const n = nuevas(filas, anterior, yo)
  if (!anterior) return 'Los últimos 7 días'
  const desde = nombreDelDia(diaAR(anterior), hoy).toLowerCase()
  const cuando = desde === 'hoy' ? 'hace un rato' : `desde ${desde}`
  return n === 0 ? `Nada nuevo ${cuando}` : `${n === 1 ? '1 nueva' : `${n} nuevas`} ${cuando}`
}
