import { hoyAR, norm, sumarDias } from './texto.ts'
export { armarResumen, type Resumen } from './semanal-resumen.ts'

export type PeriodoSemana = {
  desde: string; hasta: string; corte: string; vencimientosHasta: string
  /**
   * Pedido a mano (19/12). `en_curso`: del lunes a hoy; `pasada`: terminó antes de ayer, así que lo pendiente y lo que
   * viene no van (la base sólo sabe los de hoy). Sin dato o `cerrada`: terminó ayer, como el envío del lunes.
   */
  modo?: 'en_curso' | 'cerrada' | 'pasada'
  /** El día del pedido, si no es `corte`. */
  hoy?: string
}
/** Siete días completos anteriores al día del envío. El lunes cubre lunes a domingo de la semana anterior. */
export function periodoSemana(ahora = new Date()): PeriodoSemana {
  const corte = hoyAR(ahora)
  return { desde: sumarDias(corte, -7), hasta: sumarDias(corte, -1), corte, vencimientosHasta: sumarDias(corte, 6) }
}

/** 2026-12-01 → 01/12 */
const diaMes = (f: string) => { const [, m, d] = f.split('-'); return `${d}/${m}` }
/** Variables del cuerpo de util_resumen_semanal_v1, en orden: campo, desde, hasta. Meta pide datos de la cuenta para aceptarla como Servicio (03/12). */
export const variablesSemana = (empresa: string, p: PeriodoSemana): string[] => [empresa, diaMes(p.desde), diaMes(p.hasta)]

/**
 * La hora del lunes en que corre el resumen, o null fuera de la ventana. Lau, 03/12: la semana completa, sin molestar
 * temprano; 13/12: a la misma hora que los avisos del día (7, 8, 9 o 10, que cada uno elige). Dentro de cada hora, el
 * cron reintenta seguro.
 */
export function horaSemanal(ahora = new Date()): number | null {
  const parts = new Intl.DateTimeFormat('en-US', { timeZone: 'America/Argentina/Buenos_Aires', weekday: 'short', hour: '2-digit', hourCycle: 'h23' }).formatToParts(ahora)
  const hora = Number(parts.find(p => p.type === 'hour')?.value)
  return parts.find(p => p.type === 'weekday')?.value === 'Mon' && hora >= 7 && hora <= 10 ? hora : null
}
/** ¿Hay ventana del resumen ahora? (lunes de 7 a 10:59, Argentina). */
export const horarioSemanal = (ahora = new Date()): boolean => horaSemanal(ahora) !== null

/** Alta y baja del envío de los lunes. Pedir un resumen es `pedidoSemana` (semana-pedida.ts). */
export type ComandoSemanal = 'activar' | 'desactivar' | null
export function comandoSemanal(texto: string): ComandoSemanal {
  const t = norm(texto).replace(/[¿?¡!.,«»"'“”‘’]/g, '').trim()
  if (/^(activar|activa|activame|quiero recibir|suscribirme al) (el )?resumen semanal$/.test(t)) return 'activar'
  if (/^(desactivar|desactiva|cancelar|dar de baja|no quiero recibir) (el )?resumen( semanal)?$/.test(t)) return 'desactivar'
  return null
}

/** Un movimiento de plata de la semana (fecha de devengo), sin los anulados. */
export type MovimientoPlata = { tipo: 'ingreso' | 'gasto'; monto: number; descripcion: string | null; contraparte: string | null; categoria: string | null; fecha: string }
/** Un pago o cobro pendiente: los vencidos y los que vencen en los próximos 30 días. */
export type PendientePlata = MovimientoPlata & { id: string; vence: string }

/**
 * Lo que la base sabe de la semana de una cuenta. El resumen (`armarResumen`) sale sólo de esto: nada de afuera
 * salvo la lluvia de la zona, que llega aparte y puede faltar (Lau, 17/12: «sólo lo basado en la información de cada cuenta»).
 */
export type SemanaCampo = {
  empresa: string
  periodo: PeriodoSemana
  /** Qué secciones ve quien lo recibe (permisos, 13/11). Sin dato, todas (el dueño). Lo que no ve no aparece. */
  ve?: { campos: boolean; hacienda: boolean; plata: boolean }
  /** Todos los campos de la cuenta, para nombrar los que no tienen hacienda. */
  campos: string[]
  /** Los animales al cierre de la semana (`cabezas`) y al empezarla (`antes`), por campo (null: sin potrero) y categoría. */
  hacienda: { campo: string | null; categoria: string; cabezas: number; antes: number }[]
  /** Altas, bajas y movimientos de la semana, agrupados. `campo` es el del animal; en un movimiento, el de origen. */
  eventos: { tipo: 'alta' | 'baja' | 'movimiento'; motivo: string | null; categoria: string; campo: string | null; destino: string | null; fecha: string; n: number }[]
  /** Los cobros de venta de hacienda alrededor de la semana, para cruzarlos con las ventas. */
  cobrosVenta: { fecha: string; campo: string | null; /** false: anotado, pero todavía no entró. */ cobrado?: boolean }[]
  /** Lo que se pagó y se cobró en la semana, por la fecha en que se movió la plata. Lo que falta pagar va en `pendientes`. */
  plata: MovimientoPlata[]
  plataAntes: { ingresos: number; gastos: number }
  pendientes: PendientePlata[]
  /** Tareas sin hacer cuyo vencimiento ya pasó. */
  tareas: { id?: string; descripcion: string; campo: string | null; vence: string }[]
  /** Pagos o cobros que parecen cargados dos veces, con la misma cuenta que el chat (y sin los que alguien ya dijo que son distintos). Sin dato, se calculan de `pendientes`. */
  repetidos?: RepetidoSemana[]
  /** Los avisos de potreros sin cerrar, el más urgente primero. */
  avisos?: { potreroId: string; potrero: string; campo: string; texto: string; hace: number }[]
  /** Quién anotó en la semana y por dónde. */
  cargas: { nombre: string; rol: string | null; canal: 'whatsapp' | 'app'; n: number }[]
  /** La lluvia anotada a mano (pluviómetro), por campo. */
  lluviaManual: { campo: string; mm: number; mediciones: number }[]
  /** La lluvia de la zona (Open-Meteo): los días de la semana (en curso, hasta la hora del pedido), el total de los 7 anteriores y el pronóstico de los próximos 7 (vacío en una semana pasada). null si no respondió. */
  clima?: { semana: number[]; antes: number; pronostico: number[] } | null
  /** De qué campo es `clima` y cuánto llovió en cada uno (ronda 9: con varios campos, ningún número de lluvia sin decir dónde). */
  climaCampo?: string | null
  lluviaCampos?: { campo: string; mm: number }[]
}
export type RepetidoSemana = { id: string; misma: boolean; veces: number; gasto: boolean; quien: string | null; monto: number; fecha: string; /** Una ya figura pagada. */ pagada: boolean }

export type EnvioSemanaDeps = {
  reclamar: () => Promise<boolean>
  preparar: () => Promise<void>
  listoParaEnviar: () => Promise<boolean>
  marcarEnviando: () => Promise<boolean>
  enviar: () => Promise<string>
  guardarEnviado: (wamid: string) => Promise<void>
  fallo: (fase: 'preparacion' | 'envio', error: unknown) => Promise<void>
}
/** No se reintenta automáticamente un envío de resultado incierto. */
export async function ejecutarEnvioSemana(d: EnvioSemanaDeps): Promise<'ocupado' | 'enviado' | 'baja' | 'fallo'> {
  if (!(await d.reclamar())) return 'ocupado'
  let fase: 'preparacion' | 'envio' = 'preparacion'
  try {
    await d.preparar()
    if (!(await d.listoParaEnviar())) return 'baja'
    if (!(await d.marcarEnviando())) return 'baja'
    fase = 'envio'
    const wamid = await d.enviar()
    await d.guardarEnviado(wamid)
    return 'enviado'
  } catch (error) {
    await d.fallo(fase, error)
    return 'fallo'
  }
}
