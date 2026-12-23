import type { MovimientoConDetalle, Pendiente } from '@/features/analitica/api'
import type { Database } from '@/lib/supabase/types'

type Actividad = Database['public']['Enums']['actividad_movimiento']

export const actividadLabel: Record<Actividad, string> = {
  cria: 'Cría',
  invernada: 'Invernada',
  agricultura: 'Agricultura',
  estructura: 'Estructura',
}

export type Modo = 'devengado' | 'caja'
export type Resumen = { ingresos: number; gastos: number; resultado: number }
export type LineaMonto = { nombre: string; monto: number }

/**
 * Las dos verdades de D6:
 *  - devengado: economía real (todo lo no anulado, por fecha de devengo).
 *  - caja: plata que se movió de verdad (solo liquidado, con fecha de cobro/pago).
 */
function entra(m: MovimientoConDetalle, modo: Modo): boolean {
  if (m.estado === 'anulado') return false
  if (modo === 'caja') return m.estado === 'liquidado' && !!m.fecha_cobro_pago
  return true
}

export function resumen(movs: MovimientoConDetalle[], modo: Modo): Resumen {
  let ingresos = 0
  let gastos = 0
  for (const m of movs) {
    if (!entra(m, modo)) continue
    if (m.tipo === 'ingreso') ingresos += Number(m.monto)
    else gastos += Number(m.monto)
  }
  return { ingresos, gastos, resultado: ingresos - gastos }
}

export type LineaCampo = {
  campoId: string
  nombre: string
  ingresos: number
  gastos: number
  resultado: number
}

/** Su campo, o el eliminado del que quedó la plata: dos eliminados no se mezclan. */
export const claveDeCampo = (m: Pick<MovimientoConDetalle, 'campo_id' | 'campo_eliminado'>) => m.campo_id ?? `eliminado:${m.campo_eliminado ?? ''}`

/** Ingresos, gastos y resultado por campo. */
export function porCampo(
  movs: MovimientoConDetalle[],
  modo: Modo,
): LineaCampo[] {
  const map = new Map<string, LineaCampo>()
  for (const m of movs) {
    if (!entra(m, modo)) continue
    const id = claveDeCampo(m)
    const prev = map.get(id) ?? {
      campoId: id,
      nombre: m.campo?.nombre ?? 'Sin campo',
      ingresos: 0,
      gastos: 0,
      resultado: 0,
    }
    if (m.tipo === 'ingreso') prev.ingresos += Number(m.monto)
    else prev.gastos += Number(m.monto)
    prev.resultado = prev.ingresos - prev.gastos
    map.set(id, prev)
  }
  return [...map.values()].sort((a, b) => b.resultado - a.resultado)
}

export type LineaMes = { mes: string; resultado: number }

/** Resultado neto por mes (para el gráfico de barras). Usa la fecha que
 *  corresponde al modo: devengo en 'devengado', cobro/pago en 'caja'. */
export function resultadoPorMes(
  movs: MovimientoConDetalle[],
  modo: Modo,
): LineaMes[] {
  const map = new Map<string, number>()
  for (const m of movs) {
    if (!entra(m, modo)) continue
    const fecha = modo === 'caja' ? m.fecha_cobro_pago : m.fecha_devengo
    if (!fecha) continue
    const mes = fecha.slice(0, 7) // YYYY-MM
    const delta = m.tipo === 'ingreso' ? Number(m.monto) : -Number(m.monto)
    map.set(mes, (map.get(mes) ?? 0) + delta)
  }
  return [...map.entries()]
    .map(([mes, resultado]) => ({ mes, resultado }))
    .sort((a, b) => a.mes.localeCompare(b.mes))
}

/** Monto agrupado por categoría para un tipo (ingreso/gasto), mayor a menor. */
export function montoPorCategoria(
  movs: MovimientoConDetalle[],
  modo: Modo,
  tipo: 'ingreso' | 'gasto',
): LineaMonto[] {
  const map = new Map<string, number>()
  for (const m of movs) {
    if (!entra(m, modo) || m.tipo !== tipo) continue
    const nombre = m.categoria?.nombre ?? 'Sin categoría'
    map.set(nombre, (map.get(nombre) ?? 0) + Number(m.monto))
  }
  return [...map.entries()]
    .map(([nombre, monto]) => ({ nombre, monto }))
    .sort((a, b) => b.monto - a.monto)
}

export const gastosPorCategoria = (m: MovimientoConDetalle[], modo: Modo) =>
  montoPorCategoria(m, modo, 'gasto')
export const ingresosPorCategoria = (m: MovimientoConDetalle[], modo: Modo) =>
  montoPorCategoria(m, modo, 'ingreso')

/**
 * Cuentas pendientes (independiente del modo): lo que falta cobrar y pagar.
 * Explica la brecha devengado↔caja.
 */
export function cuentasPendientes(movs: MovimientoConDetalle[]): {
  porCobrar: number
  porPagar: number
} {
  let porCobrar = 0
  let porPagar = 0
  for (const m of movs) {
    if (m.estado !== 'pendiente') continue
    if (m.tipo === 'ingreso') porCobrar += Number(m.monto)
    else porPagar += Number(m.monto)
  }
  return { porCobrar, porPagar }
}

// ===== Período (regla madre, Lau 17/07) =====
// Todo lo retrospectivo (resultado, rentabilidades, categorías) muestra SOLO
// lo realizado (modo caja) dentro del período elegido. Lo comprometido vive
// únicamente en la proyección de flujo y la Agenda.

export type Periodo = '12m' | 'anio' | 'todo'

export const periodoLabel: Record<Periodo, string> = {
  '12m': 'Últimos 12 meses',
  anio: 'Este año',
  todo: 'Desde el inicio',
}

// Las fechas de la app son días del calendario del productor (Argentina,
// UTC−3), no instantes. `toISOString()` las pasa por UTC: después de las 21:00
// hora local el día ya cambió allá y el corte del período se corría un día
// —"hasta" pasaba a ser mañana y los "últimos 12 meses" arrancaban el día 2—.
// Por eso acá se formatea y se parsea SIEMPRE en hora local.

/** Date → 'YYYY-MM-DD' en hora local (nunca vía UTC). */
function ymd(d: Date): string {
  const mes = String(d.getMonth() + 1).padStart(2, '0')
  const dia = String(d.getDate()).padStart(2, '0')
  return `${d.getFullYear()}-${mes}-${dia}`
}

/** 'YYYY-MM-DD' → Date a medianoche local (`new Date(s)` la parsearía como UTC). */
function parseYmd(s: string): Date {
  const [a, m, d] = s.split('-').map(Number)
  return new Date(a, m - 1, d)
}

/** [desde, hasta] en YYYY-MM-DD (hasta = hoy). 'todo' → desde null. */
export function rangoPeriodo(p: Periodo, hoy = new Date()): {
  desde: string | null
  hasta: string
} {
  const hasta = ymd(hoy)
  if (p === 'todo') return { desde: null, hasta }
  if (p === 'anio') return { desde: `${hoy.getFullYear()}-01-01`, hasta }
  // Se construye por (año, mes, 1) en vez de restarle meses a `hoy`: si hoy es
  // 31, `setMonth` desborda al mes siguiente cuando el destino tiene menos días
  // (31/01 − 11 meses caía en marzo, no en febrero).
  const d = new Date(hoy.getFullYear(), hoy.getMonth() - 11, 1)
  return { desde: ymd(d), hasta }
}

/** Rango equivalente ANTERIOR (para la tendencia vs período previo). */
export function rangoAnterior(p: Periodo, hoy = new Date()): {
  desde: string
  hasta: string
} | null {
  if (p === 'todo') return null
  const { desde, hasta } = rangoPeriodo(p, hoy)
  if (!desde) return null
  const d1 = parseYmd(desde)
  const d2 = parseYmd(hasta)
  const dias = Math.max(1, Math.round((d2.getTime() - d1.getTime()) / 86_400_000))
  const prevHasta = new Date(d1)
  prevHasta.setDate(prevHasta.getDate() - 1)
  const prevDesde = new Date(prevHasta)
  prevDesde.setDate(prevDesde.getDate() - dias)
  return { desde: ymd(prevDesde), hasta: ymd(prevHasta) }
}

/** Fecha efectiva de un movimiento realizado (caja). */
const fechaCaja = (m: MovimientoConDetalle) => m.fecha_cobro_pago ?? null

/** Movimientos REALIZADOS dentro de un rango [desde, hasta]. */
export function realizadosEnRango(
  movs: MovimientoConDetalle[],
  desde: string | null,
  hasta: string,
): MovimientoConDetalle[] {
  return movs.filter((m) => {
    if (!entra(m, 'caja')) return false
    const f = fechaCaja(m)
    if (!f) return false
    if (desde && f < desde) return false
    return f <= hasta
  })
}

/**
 * Serie mensual CONTINUA del neto realizado (para el gráfico del resultado):
 * rellena con 0 los meses sin movimientos — sin saltos de tiempo.
 */
export function serieMensualNeto(
  movs: MovimientoConDetalle[],
  desde: string | null,
  hasta: string,
): { mes: string; valor: number }[] {
  const porMes = new Map<string, number>()
  let minMes: string | null = desde ? desde.slice(0, 7) : null
  // Filtra con el mismo criterio que el resto de la pantalla en vez de confiar
  // en que el caller ya lo hizo: sin esto, un anulado con fecha de cobro sumaba
  // al gráfico y un movimiento anterior a `desde` estiraba el eje hacia atrás.
  for (const m of realizadosEnRango(movs, desde, hasta)) {
    const f = fechaCaja(m)
    if (!f) continue
    const mes = f.slice(0, 7)
    const delta = m.tipo === 'ingreso' ? Number(m.monto) : -Number(m.monto)
    porMes.set(mes, (porMes.get(mes) ?? 0) + delta)
    if (!minMes || mes < minMes) minMes = mes
  }
  if (!minMes) return []
  const out: { mes: string; valor: number }[] = []
  const fin = hasta.slice(0, 7)
  const cursor = new Date(`${minMes}-01T00:00:00`)
  // Tope de seguridad: 10 años de meses.
  for (let i = 0; i < 120; i++) {
    const mes = ymd(cursor).slice(0, 7)
    if (mes > fin) break
    out.push({ mes, valor: porMes.get(mes) ?? 0 })
    cursor.setMonth(cursor.getMonth() + 1)
  }
  return out
}

const fmt = new Intl.NumberFormat('es-AR', {
  style: 'currency',
  currency: 'ARS',
  maximumFractionDigits: 0,
})
export const formatARS = (n: number) => fmt.format(n)

// Formato de la plata (PLA-10, Fran 11/12): abreviado en los resúmenes (totales,
// subtotales del mes, tarjetas: `fmtCompact`) y completo en las listas, donde cada
// fila es un movimiento o un pago (`montoExacto`). Lo abreviado lleva el exacto en
// `title`, para verlo al pasar el mouse.

/** El monto entero, como en una fila: «$157.222», «−$22.222»; con `signo`, «+$9.800.000». */
export function montoExacto(n: number, signo = false): string {
  const s = n < 0 ? '−' : signo && n > 0 ? '+' : ''
  return `${s}$${Math.round(Math.abs(n)).toLocaleString('es-AR')}`
}

/** Monto compacto para ejes/etiquetas: $1,2M / $30k / $50. Signo con −. */
export function fmtCompact(n: number): string {
  const abs = Math.abs(n)
  const sign = n < 0 ? '−' : ''
  // El corte es 999.500 y no 1.000.000: de ahí para arriba `Math.round` sobre
  // los miles daría 1000 y se imprimía "$1000k" en vez de "$1,0M".
  if (abs >= 999_500)
    return `${sign}$${(abs / 1_000_000).toFixed(1).replace('.', ',')}M`
  if (abs >= 1_000) return `${sign}$${Math.round(abs / 1_000)}k`
  return `${sign}$${abs}`
}

// ===== Posición de IVA =====
// Fiscal = siempre devengado (fecha_devengo). IVA débito = de las VENTAS
// (ingresos); IVA crédito = de las COMPRAS (gastos). Posición del período:
// débito − crédito (positivo → a pagar; negativo → saldo a favor, el caso
// crónico del agro por vender al 10,5% y comprar al 21%).

export type LineaIvaMes = {
  mes: string
  debito: number
  credito: number
  posicion: number // débito − crédito
}

export function ivaPorMes(movs: MovimientoConDetalle[]): LineaIvaMes[] {
  const map = new Map<string, { debito: number; credito: number }>()
  for (const m of movs) {
    if (m.estado === 'anulado') continue
    const iva = Number(m.iva_total ?? 0)
    if (!iva) continue
    const mes = (m.fecha_devengo ?? '').slice(0, 7)
    if (!mes) continue
    const cur = map.get(mes) ?? { debito: 0, credito: 0 }
    if (m.tipo === 'ingreso') cur.debito += iva
    else cur.credito += iva
    map.set(mes, cur)
  }
  return [...map.entries()]
    .map(([mes, v]) => ({ mes, ...v, posicion: v.debito - v.credito }))
    .sort((a, b) => a.mes.localeCompare(b.mes))
}

export type ResumenIva = {
  debito: number
  credito: number
  /** débito − crédito acumulado (sin arrastre). */
  posicion: number
  meses: LineaIvaMes[]
}

/** Resumen del rango cargado (para el panel de Posición de IVA). */
export function resumenIva(movs: MovimientoConDetalle[]): ResumenIva {
  const meses = ivaPorMes(movs)
  const debito = meses.reduce((s, m) => s + m.debito, 0)
  const credito = meses.reduce((s, m) => s + m.credito, 0)
  return { debito, credito, posicion: debito - credito, meses }
}

// ===== Rentabilidad por potrero =====
// Lo que más le importa al productor: qué potrero rindió y cuál no. Solo entran
// los movimientos imputados a un potrero (los de nivel campo no se prorratean).

export type LineaPotrero = {
  potreroId: string
  nombre: string
  campoId: string
  campoNombre: string
  ingresos: number
  gastos: number
  resultado: number
}

export function porPotrero(
  movs: MovimientoConDetalle[],
  modo: Modo,
): LineaPotrero[] {
  const map = new Map<string, LineaPotrero>()
  for (const m of movs) {
    if (!entra(m, modo) || !m.potrero_id) continue
    const prev = map.get(m.potrero_id) ?? {
      potreroId: m.potrero_id,
      nombre: m.potrero?.nombre ?? 'Potrero',
      campoId: claveDeCampo(m),
      campoNombre: m.campo?.nombre ?? '',
      ingresos: 0,
      gastos: 0,
      resultado: 0,
    }
    if (m.tipo === 'ingreso') prev.ingresos += Number(m.monto)
    else prev.gastos += Number(m.monto)
    prev.resultado = prev.ingresos - prev.gastos
    map.set(m.potrero_id, prev)
  }
  return [...map.values()].sort((a, b) => b.resultado - a.resultado)
}

// ===== Rentabilidad por actividad =====
// La pregunta clave en ganadería (donde la hacienda se mueve entre potreros):
// ¿qué actividad rinde? cría / invernada / agricultura, y estructura como costo.

export type LineaActividad = {
  actividad: Actividad | 'sin'
  ingresos: number
  gastos: number
  resultado: number
}

const ORDEN_ACT: (Actividad | 'sin')[] = [
  'cria',
  'invernada',
  'agricultura',
  'estructura',
  'sin',
]

// ===== Proyección de flujo de fondos =====
// "Lo que va a entrar y salir" (no lo que ya pasó): cobros y pagos PENDIENTES
// agrupados por mes de vencimiento, con saldo acumulado. Las cuotas de las
// series recurrentes ya están materializadas como pendientes → entran solas.

export type LineaFlujo = {
  mes: string // YYYY-MM
  entra: number // cobros pendientes del mes
  sale: number // pagos pendientes del mes
  neto: number // entra − sale
  acumulado: number // saldo proyectado acumulado
}

export function proyeccionFlujo(pendientes: Pendiente[]): LineaFlujo[] {
  const map = new Map<string, { entra: number; sale: number }>()
  for (const p of pendientes) {
    if (!p.fechaVencimiento || p.monto == null) continue
    const mes = p.fechaVencimiento.slice(0, 7)
    const cur = map.get(mes) ?? { entra: 0, sale: 0 }
    if (p.tipo === 'ingreso') cur.entra += p.monto
    else cur.sale += p.monto
    map.set(mes, cur)
  }
  let acumulado = 0
  return [...map.entries()]
    .sort((a, b) => a[0].localeCompare(b[0]))
    .map(([mes, v]) => {
      const neto = v.entra - v.sale
      acumulado += neto
      return { mes, entra: v.entra, sale: v.sale, neto, acumulado }
    })
}

export function porActividad(
  movs: MovimientoConDetalle[],
  modo: Modo,
): LineaActividad[] {
  const map = new Map<Actividad | 'sin', LineaActividad>()
  for (const m of movs) {
    if (!entra(m, modo)) continue
    const key = (m.actividad ?? 'sin') as Actividad | 'sin'
    const prev = map.get(key) ?? {
      actividad: key,
      ingresos: 0,
      gastos: 0,
      resultado: 0,
    }
    if (m.tipo === 'ingreso') prev.ingresos += Number(m.monto)
    else prev.gastos += Number(m.monto)
    prev.resultado = prev.ingresos - prev.gastos
    map.set(key, prev)
  }
  return [...map.values()].sort(
    (a, b) => ORDEN_ACT.indexOf(a.actividad) - ORDEN_ACT.indexOf(b.actividad),
  )
}
