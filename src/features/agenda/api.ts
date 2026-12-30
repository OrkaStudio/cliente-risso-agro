import { subirComprobante } from '@/features/analitica/api'
import { supabase } from '@/lib/supabase/client'
import { conInicio } from '@/features/agenda/tropero/agenda'
import type { Database } from '@/lib/supabase/types'
import { errorDeBase } from '@/lib/error-de-base'
import { todasLasFilas } from '@/lib/todas-las-filas'

type TipoMov = Database['public']['Enums']['tipo_movimiento']
type EstadoMov = Database['public']['Enums']['estado_movimiento']
type MedioPago = Database['public']['Enums']['medio_pago']

/**
 * Un ítem de la Agenda = un movimiento que cae en el calendario por su fecha:
 * pendiente (por vencimiento) o ya liquidado (por fecha de cobro/pago). El medio
 * de pago es un atributo (el "cheque" es solo `medio = cheque`).
 */
export type Vencimiento = {
  id: string
  tipo: TipoMov
  estado: EstadoMov
  monto: number
  fechaVencimiento: string | null
  fechaCobroPago: string | null
  medio: MedioPago | null
  esEcheq: boolean
  chequeNumero: string | null
  chequeBanco: string | null
  contraparte: string | null
  descripcion: string | null
  categoria: string | null
  campoId: string | null
  campo: string | null
  serieId: string | null
  /** Ya tiene foto del comprobante. */
  conComprobante: boolean
  /** Quién lo cargó y por dónde, y si es nuevo para quien carga la plata (permisos, entrega 4). */
  createdBy: string | null
  canal: string
  /** Cuándo se cargó (ronda 7, B3: «en el calendario no dice quién lo cargó ni de dónde»). */
  createdAt: string | null
  nuevo: boolean
  /** Quién lo marcó pagado o cobrado, cuándo y por dónde (ronda 9, B3). Null si nació pagado o se marcó antes del 24/12. */
  liquidadoPor?: string | null
  liquidadoCanal?: string | null
  liquidadoAt?: string | null
}

const MEDIO_LABEL: Record<MedioPago, string> = {
  efectivo: 'Efectivo',
  transferencia: 'Transferencia',
  cheque: 'Cheque',
  mercadopago: 'Mercado Pago',
  otro: 'Otro',
}
export function medioLabel(m: MedioPago | null, esEcheq = false): string {
  if (m === 'cheque' && esEcheq) return 'Echeq'
  return m ? MEDIO_LABEL[m] : '—'
}

const SELECT_VENCIMIENTO =
  'id, tipo, estado, monto, fecha_vencimiento, fecha_cobro_pago, medio_pago, es_echeq, cheque_numero, cheque_banco, contraparte, descripcion, serie_id, campo_id, campo_eliminado, comprobante_url, created_by, canal, created_at, revisado_at, liquidado_at, liquidado_por, liquidado_canal, categoria:categoria_movimiento(nombre), campo(nombre)'

type FilaVencimiento = {
  id: string; tipo: TipoMov; estado: EstadoMov; monto: number | string; fecha_vencimiento: string | null; fecha_cobro_pago: string | null
  medio_pago: MedioPago | null; es_echeq: boolean; cheque_numero: string | null; cheque_banco: string | null; contraparte: string | null
  descripcion: string | null; serie_id: string | null; campo_id: string | null; campo_eliminado: string | null; comprobante_url: string | null; created_by: string | null
  canal: string; created_at: string | null; revisado_at: string | null; liquidado_at: string | null; liquidado_por: string | null; liquidado_canal: string | null; categoria: unknown; campo: unknown
}

function aVencimiento(m: FilaVencimiento): Vencimiento {
  return {
    id: m.id,
    tipo: m.tipo,
    estado: m.estado,
    monto: Number(m.monto),
    fechaVencimiento: m.fecha_vencimiento,
    fechaCobroPago: m.fecha_cobro_pago,
    medio: m.medio_pago,
    esEcheq: m.es_echeq,
    chequeNumero: m.cheque_numero,
    chequeBanco: m.cheque_banco,
    contraparte: m.contraparte,
    descripcion: m.descripcion,
    categoria: (m.categoria as { nombre: string } | null)?.nombre ?? null,
    campoId: m.campo_id,
    campo: (m.campo as { nombre: string } | null)?.nombre ?? (m.campo_eliminado ? `${m.campo_eliminado} (eliminado)` : null),
    serieId: m.serie_id,
    conComprobante: !!m.comprobante_url,
    createdBy: m.created_by,
    canal: m.canal,
    createdAt: m.created_at,
    nuevo: !m.revisado_at,
    liquidadoPor: m.liquidado_por,
    liquidadoCanal: m.liquidado_canal,
    liquidadoAt: m.liquidado_at,
  }
}

/** Uno solo, con todo lo que tiene: lo que se ve al abrir una fila de plata en el Inicio y en Hoy (Lau, 15/12). */
export async function getVencimiento(id: string): Promise<Vencimiento | null> {
  const { data, error } = await supabase.from('movimiento_financiero').select(SELECT_VENCIMIENTO).eq('id', id).maybeSingle()
  if (error) throw error
  return data ? aVencimiento(data as FilaVencimiento) : null
}

/**
 * Todos los cobros/pagos que tienen lugar en la agenda: los **pendientes** (con
 * vencimiento) y los **liquidados** (con fecha de cobro/pago). Excluye anulados.
 * Scope por RLS de la empresa.
 */
export async function listVencimientos(): Promise<Vencimiento[]> {
  // Todos, de a tandas: con cuotas y alquileres a futuro se pasa de 1000 y se cortaba.
  const data = await todasLasFilas((desde, hasta) =>
    supabase
      .from('movimiento_financiero')
      .select(
        SELECT_VENCIMIENTO,
      )
      .neq('estado', 'anulado')
      .or('fecha_vencimiento.not.is.null,fecha_cobro_pago.not.is.null')
      .order('fecha_vencimiento', { ascending: true, nullsFirst: false })
      .order('id')
      .range(desde, hasta),
  )
  return data.map(aVencimiento)
}

/**
 * Marca un movimiento como cobrado/pagado: setea la fecha y pasa a liquidado.
 * `monto` (opcional) pone el importe al liquidar — el alquiler en kilos de
 * novillo o en dólares se guarda sin monto y recién sabe cuánto fue el día que
 * se paga.
 */
export async function liquidarMovimiento(
  id: string,
  fecha: string,
  monto?: number,
  extra?: { medio?: MedioPago; /** Lo que escribieron en «Otra». */ otroMedio?: string | null; empresaId?: string; comprobanteImg?: Blob | null },
): Promise<void> {
  // La foto (opcional) sube primero, así el movimiento queda con su comprobante de una.
  const comprobanteUrl = extra?.comprobanteImg && extra.empresaId ? await subirComprobante(extra.empresaId, id, extra.comprobanteImg) : null
  const { error } = await supabase
    .from('movimiento_financiero')
    .update({
      fecha_cobro_pago: fecha,
      estado: 'liquidado',
      ...(monto !== undefined ? { monto } : {}),
      // Con cheque no se toca: ahí está el banco.
      ...(extra?.medio ? { medio_pago: extra.medio, ...(extra.medio !== 'cheque' ? { cheque_banco: extra.otroMedio ?? null } : {}) } : {}),
      ...(comprobanteUrl ? { comprobante_url: comprobanteUrl } : {}),
    })
    .eq('id', id)
  if (error) throw errorDeBase(error)
}

/**
 * Deshace la liquidación: vuelve a pendiente (sin fecha de cobro/pago).
 *
 * Un movimiento cargado directo como pagado (una compra en efectivo) nunca tuvo
 * vencimiento, y la base exige que todo movimiento tenga al menos una fecha de
 * agenda (CHECK `movimiento_tiene_fecha_agenda`). Antes eso hacía que Deshacer
 * fallara siempre en esas filas, con el error crudo de Postgres en pantalla.
 * Ahora el vencimiento pasa a ser el día en que figuraba pagado: el movimiento
 * vuelve a la Agenda como vencido ese día, que es lo que el productor después
 * puede corregir.
 */
export async function revertirLiquidacion(
  id: string,
  fechas: Pick<Vencimiento, 'fechaVencimiento' | 'fechaCobroPago'>,
  /** Lo que se había guardado sin monto (el alquiler en kilos) vuelve a quedar sin monto. */
  sinMonto = false,
  /** Lo que figuraba antes de pagarlo por otro monto: «Deshacer» lo deja como estaba. */
  montoAnterior?: number,
): Promise<void> {
  const { error } = await supabase
    .from('movimiento_financiero')
    .update({
      fecha_cobro_pago: null,
      estado: 'pendiente',
      fecha_vencimiento: fechas.fechaVencimiento ?? fechas.fechaCobroPago,
      ...(sinMonto ? { monto: 0 } : montoAnterior !== undefined ? { monto: montoAnterior } : {}),
    })
    .eq('id', id)
  if (error) throw errorDeBase(error)
}

/** El monto nuevo de un alquiler: para los pagos que faltan desde esa fecha, o para uno solo. De una vez, todos o ninguno. */
export async function ponerMonto(x: { monto: number } & ({ id: string } | { serieId: string; desde: string; incluye: boolean })): Promise<void> {
  // Sólo lo que falta pagar y está en pesos: lo pagado y lo pactado en kilos (sin monto) no se tocan.
  const cambio = supabase.from('movimiento_financiero').update({ monto: x.monto }).eq('estado', 'pendiente').gt('monto', 0)
  const { data, error } = await ('id' in x
    ? cambio.eq('id', x.id)
    : x.incluye
      ? cambio.eq('serie_id', x.serieId).gte('fecha_vencimiento', x.desde)
      : cambio.eq('serie_id', x.serieId).gt('fecha_vencimiento', x.desde)
  ).select('id')
  if (error) throw errorDeBase(error)
  if (!data.length) throw new Error('No se pudo cambiar: fijate si ya está pagado.')
}

/** Vuelve cada pago a lo que tenía, si sigue pendiente y nadie le puso otro monto después. */
export async function volverMontos(antes: Pick<Vencimiento, 'id' | 'monto'>[], montoNuevo: number): Promise<void> {
  const porMonto = new Map<number, string[]>()
  for (const x of antes) porMonto.set(x.monto, [...(porMonto.get(x.monto) ?? []), x.id])
  for (const [monto, ids] of porMonto) {
    // De a 100: los ids van en la dirección del pedido, que tiene un largo máximo.
    for (let i = 0; i < ids.length; i += 100) {
      const { error } = await supabase.from('movimiento_financiero').update({ monto }).in('id', ids.slice(i, i + 100)).eq('estado', 'pendiente').eq('monto', montoNuevo)
      if (error) throw errorDeBase(error)
    }
  }
}

/** Cuándo empezó el contrato del alquiler, en todos sus pagos (también los hechos: es un dato, no toca la plata). */
export async function ponerInicioContrato(serieId: string, inicio: string | null): Promise<void> {
  const { data, error } = await supabase.from('movimiento_financiero').select('id, descripcion').eq('serie_id', serieId).neq('estado', 'anulado')
  if (error) throw errorDeBase(error)
  const cambian = data.map((m) => ({ id: m.id, antes: m.descripcion ?? '', ahora: conInicio(m.descripcion ?? '', inicio) })).filter((m) => m.ahora !== m.antes)
  // Cada pago tiene su texto («cuota 2/15»): van de a uno, en tandas. Si se corta, repetirlo completa los que faltan.
  for (let i = 0; i < cambian.length; i += 10) {
    const tanda = await Promise.all(cambian.slice(i, i + 10).map((m) => supabase.from('movimiento_financiero').update({ descripcion: m.ahora }).eq('id', m.id)))
    const mal = tanda.find((r) => r.error)
    if (mal?.error) throw errorDeBase(mal.error)
  }
}
