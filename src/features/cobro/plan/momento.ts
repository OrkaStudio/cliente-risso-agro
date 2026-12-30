/**
 * En qué momento está el productor con su plan y qué números ve (TASK-083, Lau 22/12).
 * Cada momento tiene un propósito y una pantalla. El estado lo decide la base (`mi_plan`);
 * acá sólo se traduce, sin red ni React.
 */
import type { Database } from '@/lib/supabase/types'
import { AVISO_DESDE_DIAS, DIAS_DE_GRACIA, diasQueQuedan } from '../reglas'

export type MiPlan = Database['public']['Functions']['mi_plan']['Returns'][number]
export type Periodo = 'anio' | 'mes'

export type Momento =
  | 'sin_cargo' // piloto, exenta o sin fecha: no paga
  | 'prueba' // que use la app, sin apuro
  | 'ultimos_dias' // que pague tranquilo
  | 'en_revision' // que se quede tranquilo
  | 'suscripto' // dejó la tarjeta en la prueba: que sepa cuándo paga
  | 'al_dia_mes' // sin sorpresas, y que pase al año
  | 'al_dia_anio' // que se olvide del pago
  | 'por_vencer' // que renueve a tiempo
  | 'dejo_de_pagar' // le queda lo pago: que pueda volver
  | 'no_salio' // el cobro mensual no entró: que lo resuelva hoy
  | 'vencido' // terminó el año sin renovar: le quedan los días de gracia
  | 'pausada' // que vuelva en un paso
  | 'baja'

/** Desde cuándo la base dice que el año está por vencer. */
const DIAS_POR_VENCER = 15

type ParaMomento = Pick<MiPlan, 'estado' | 'plan' | 'metodo' | 'mp_estado' | 'prueba_hasta' | 'pagado_hasta'>

export function momentoDelPlan(p: ParaMomento, ahora: Date = new Date()): Momento {
  const porAnio = p.plan === 'anual' || p.metodo === 'manual'
  switch (p.estado) {
    case 'baja':
    case 'en_revision':
    case 'por_vencer':
    case 'pausada':
      return p.estado
    case 'prueba': {
      if (p.mp_estado === 'authorized') return 'suscripto'
      const dias = diasQueQuedan(p.prueba_hasta, ahora)
      return dias !== null && dias <= AVISO_DESDE_DIAS ? 'ultimos_dias' : 'prueba'
    }
    case 'al_dia':
      // Puso la tarjeta para seguir por mes cuando termine el año: Mercado Pago le va a cobrar, así que ve el próximo
      // cobro y puede cancelar. En esos últimos 15 días la base no dice `por_vencer` justo por eso (estado_de_cuenta).
      if (porAnio && !(p.mp_estado === 'authorized' && p.pagado_hasta && new Date(p.pagado_hasta).getTime() <= ahora.getTime() + DIAS_POR_VENCER * 86_400_000)) return 'al_dia_anio'
      return p.mp_estado === 'cancelled' ? 'dejo_de_pagar' : 'al_dia_mes'
    case 'pago_pendiente':
      return porAnio ? 'vencido' : 'no_salio'
    default:
      return 'sin_cargo'
  }
}

/** Los momentos en que la pantalla es para pagar. Toda la prueba incluida: el que paga antes no pierde días (Lau, 28/12). */
export const PARA_PAGAR: Momento[] = ['prueba', 'ultimos_dias', 'por_vencer', 'dejo_de_pagar', 'no_salio', 'vencido', 'pausada']

export type Numeros = {
  /** Lo que sale por mes, en pesos. Null si hoy no hay cotización. */
  porMes: number | null
  /** El precio de lista por mes, tachado. Null si paga lo mismo. */
  porMesLista: number | null
  usd: number
  usdLista: number | null
  /** Lo que se le cobra: el año entero o el mes. */
  total: number | null
  /** Contra pagar doce meses de lista. Null si no ahorra. */
  ahorroAnio: number | null
}

type Precios = Pick<MiPlan, 'mensual' | 'mensual_usd' | 'mensual_lista' | 'mensual_lista_usd' | 'anual' | 'anual_usd'>

export function numeros(p: Precios, periodo: Periodo): Numeros {
  const anio = periodo === 'anio'
  const total = anio ? p.anual : p.mensual
  const porMes = total === null ? null : anio ? total / 12 : total
  const usd = anio ? p.anual_usd / 12 : p.mensual_usd
  const masBarato = usd < p.mensual_lista_usd
  const ahorro = porMes === null || p.mensual_lista === null ? 0 : Math.round((p.mensual_lista - porMes) * 12)
  return {
    porMes,
    porMesLista: masBarato ? p.mensual_lista : null,
    usd,
    usdLista: masBarato ? p.mensual_lista_usd : null,
    total,
    ahorroAnio: ahorro > 0 ? ahorro : null,
  }
}

/** Lo que gana el que paga por mes si pasa al año: contra doce meses de lo que paga hoy. */
export function ahorroAlPasarAlAnio(p: Precios): { doce: number; anio: number; ahorro: number } | null {
  if (p.mensual === null || p.anual === null) return null
  const doce = p.mensual * 12
  return doce > p.anual ? { doce, anio: p.anual, ahorro: doce - p.anual } : null
}

/** Lo que ahorra en el año sólo por ser fundador: contra lo que paga el resto por la misma opción. */
export function ahorroPorFundador(p: Precios & Pick<MiPlan, 'anual_lista'>, periodo: Periodo): number | null {
  const [suyo, resto, veces] = periodo === 'anio' ? [p.anual, p.anual_lista, 1] : [p.mensual, p.mensual_lista, 12]
  if (suyo === null || resto === null || resto <= suyo) return null
  return Math.round((resto - suyo) * veces)
}

/** El ahorro de un fundador, partido: lo de fundador y, en el año, los 2 meses que no paga (Lau, 23/12). */
export function desgloseDelAhorro(p: Precios & Pick<MiPlan, 'anual_lista'>, periodo: Periodo): { total: number; fundador: number; regalo: number } | null {
  const fundador = ahorroPorFundador(p, periodo)
  if (fundador === null) return null
  const total = periodo === 'anio' ? (numeros(p, 'anio').ahorroAnio ?? fundador) : fundador
  return { total, fundador, regalo: total - fundador }
}

/**
 * Desde cuándo se cobra si paga por mes: lo que ya tiene gratis o pago no se cobra dos veces
 * (mp-suscribir). Null: se cobra hoy. Por año siempre es hoy.
 */
export function primerCobro(p: Pick<MiPlan, 'pagado_hasta' | 'prueba_hasta'>, periodo: Periodo, ahora: Date = new Date()): string | null {
  const hasta = p.pagado_hasta ?? p.prueba_hasta
  return periodo === 'mes' && hasta && new Date(hasta) > ahora ? hasta : null
}

/**
 * En pausa, hasta cuándo puede volver con el precio de fundador: cinco días desde que terminó la
 * prueba o lo pago (Lau, 28/12). Lo hace cumplir la base (`tipo_de_precio`). Null: ya no puede.
 */
export function fundadorHasta(p: Pick<MiPlan, 'estado' | 'tipo_precio' | 'lugares_libres' | 'pagado_hasta' | 'prueba_hasta'>, ahora: Date = new Date()): string | null {
  const fin = p.pagado_hasta ?? p.prueba_hasta
  if (p.estado !== 'pausada' || p.tipo_precio !== 'fundador' || p.lugares_libres <= 0 || !fin) return null
  const hasta = new Date(new Date(fin).getTime() + DIAS_DE_GRACIA * 86_400_000)
  return hasta > ahora ? hasta.toISOString() : null
}

/** «25»: cuánto menos paga un fundador. Null si no hay descuento. */
export function descuentoFundador(p: Precios): number | null {
  const d = Math.round((1 - p.mensual_usd / p.mensual_lista_usd) * 100)
  return d > 0 ? d : null
}

/** «12,50» o «15»: los dólares sin decimales de más. */
export const dolares = (n: number): string =>
  n.toLocaleString('es-AR', { minimumFractionDigits: Number.isInteger(n) ? 0 : 2, maximumFractionDigits: 2 })

const ZONA = 'America/Argentina/Buenos_Aires'
const fmt = (iso: string, o: Intl.DateTimeFormatOptions) => new Date(iso).toLocaleDateString('es-AR', { timeZone: ZONA, ...o }).replace(',', '')

/** La fecha para mostrar, siempre en hora de Argentina. */
export const fecha = {
  /** «24» */ dia: (iso: string) => fmt(iso, { day: 'numeric' }),
  /** «dic» */ mes: (iso: string) => fmt(iso, { month: 'short' }).replace('.', ''),
  /** «diciembre» */ mesLargo: (iso: string) => fmt(iso, { month: 'long' }),
  /** «jueves» */ diaSemana: (iso: string) => fmt(iso, { weekday: 'long' }),
  /** «jueves 24» */ corta: (iso: string) => fmt(iso, { weekday: 'long', day: 'numeric' }),
  /** «22 de enero» */ diaMes: (iso: string) => fmt(iso, { day: 'numeric', month: 'long' }),
  /** «jueves 24» si es en la semana; si no, «22 de enero»: el día solo no diría de qué mes. */ cerca: (iso: string): string => (diasHasta(iso) < 7 ? fecha.corta(iso) : fecha.diaMes(iso)),
  /** «29 ene» */ corto: (iso: string): string => `${fecha.dia(iso)} ${fecha.mes(iso)}`,
  /** «may 2027»: en el año, el mismo día en las dos puntas no diría nada. */ mesAnio: (iso: string): string => `${fecha.mes(iso)} ${fmt(iso, { year: 'numeric' })}`,
  /** «domingo 27 de diciembre» */ conDia: (iso: string) => fmt(iso, { weekday: 'long', day: 'numeric', month: 'long' }),
  /** «22 dic 2027»: en el celular la larga se partía en dos. */ cortoAnio: (iso: string): string => `${fecha.dia(iso)} ${fecha.mesAnio(iso)}`,
  /** «22 de diciembre de 2027» */ larga: (iso: string) => fmt(iso, { day: 'numeric', month: 'long', year: 'numeric' }),
}

const diaCalendario = (d: Date) => Date.parse(d.toLocaleDateString('en-CA', { timeZone: ZONA }))

/** Días de almanaque hasta esa fecha (hoy = 0), en hora de Argentina. */
export function diasHasta(iso: string, ahora: Date = new Date()): number {
  return Math.max(0, Math.round((diaCalendario(new Date(iso)) - diaCalendario(ahora)) / 86_400_000))
}

/** «Es hoy», «Es mañana», «Faltan 31 días». */
export function cuantoFalta(iso: string, ahora: Date = new Date()): string {
  const d = diasHasta(iso, ahora)
  return d === 0 ? 'Es hoy' : d === 1 ? 'Es mañana' : `Faltan ${d} días`
}

/** Lo que falta para que termine la prueba, en la última semana. Antes, null: alcanza con la fecha. */
export function cuentaAtras(iso: string, ahora: number): { n: number; u: string }[] | null {
  const s = Math.floor((new Date(iso).getTime() - ahora) / 1000)
  if (Number.isNaN(s) || s <= 0 || s > 7 * 86_400) return null
  const dias = Math.floor(s / 86_400)
  const horas = Math.floor((s % 86_400) / 3600)
  return [
    { n: dias, u: dias === 1 ? 'día' : 'días' },
    { n: horas, u: horas === 1 ? 'hora' : 'horas' },
    { n: Math.floor((s % 3600) / 60), u: 'min' },
    { n: s % 60, u: 'seg' },
  ]
}

/** «Los primeros 100 pagan siempre 25% menos», en un renglón (Lau, 28/12: «mientras sigas» no se entendía). */
export function bajadaFundador(p: Precios): string | undefined {
  const d = descuentoFundador(p)
  return d ? `Los primeros 100 pagan siempre ${d}% menos` : undefined
}

export type EstadoDeCuenta = { tono: 'bien' | 'atencion' | 'problema'; dibujo: 'anda' | 'espera' | 'alerta' | 'pausa' | 'cancelada'; titulo: string; texto: string }

/** Lo que dice el banner de arriba: cómo está la cuenta, en dos renglones cortos. */
export function estadoDeCuenta(p: ParaMomento & Pick<MiPlan, 'tope_para_pagar'>, ahora: Date = new Date()): EstadoDeCuenta {
  const activa = (texto: string): EstadoDeCuenta => ({ tono: 'bien', dibujo: 'anda', titulo: 'Cuenta activa', texto })
  const falta = (texto: string, titulo = 'Cuenta activa'): EstadoDeCuenta => ({ tono: 'atencion', dibujo: 'espera', titulo, texto })
  const sePausa = (iso: string | null) => {
    if (!iso) return 'Se pausa pronto'
    const d = diasHasta(iso, ahora)
    return d === 0 ? 'Se pausa hoy' : d === 1 ? 'Se pausa mañana' : `Se pausa el ${d < 7 ? fecha.corta(iso) : fecha.diaMes(iso)}`
  }
  switch (momentoDelPlan(p, ahora)) {
    case 'pausada':
      return { tono: 'problema', dibujo: 'pausa', titulo: 'Cuenta en pausa', texto: 'Pagá para volver a ver y cargar' }
    case 'no_salio':
    case 'vencido':
      return { tono: 'problema', dibujo: 'alerta', titulo: momentoDelPlan(p, ahora) === 'vencido' ? 'Tu año venció' : 'No pudimos cobrar tu plan', texto: `${sePausa(p.tope_para_pagar)} si no pagás` }
    case 'baja':
      return { tono: 'problema', dibujo: 'cancelada', titulo: 'Cuenta cancelada', texto: 'Todavía te podés arrepentir' }
    case 'dejo_de_pagar':
      return falta(sePausa(p.pagado_hasta), 'Plan cancelado')
    case 'ultimos_dias':
      return falta(sePausa(p.prueba_hasta), 'Termina tu prueba')
    case 'por_vencer':
      return activa(p.pagado_hasta ? `Tu plan anual vence el ${fecha.diaMes(p.pagado_hasta)}` : 'Tu plan anual vence pronto')
    case 'en_revision':
      return activa('Estamos revisando tu pago')
    case 'prueba':
      return activa('Prueba gratis')
    case 'suscripto':
      return activa(`Tu plan arranca el ${fecha.diaMes(p.prueba_hasta!)}`)
    case 'al_dia_mes':
      return activa(p.pagado_hasta ? `Plan mensual, se renueva el ${fecha.diaMes(p.pagado_hasta)}` : 'Plan mensual')
    case 'al_dia_anio':
      return activa(p.pagado_hasta ? `Pago hasta el ${fecha.larga(p.pagado_hasta)}` : 'Plan anual')
    default:
      return activa('Sin cargo')
  }
}
