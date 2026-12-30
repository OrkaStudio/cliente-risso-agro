/**
 * Reglas del cobro que no dependen de la red (COB-03, TRO-96; Lau, 14/12).
 *
 * El estado lo decide la base (`estado_cuenta`, COB-01): acá sólo se usa.
 */

export type EstadoCuenta = 'baja' | 'exenta' | 'al_dia' | 'por_vencer' | 'en_revision' | 'pago_pendiente' | 'prueba' | 'sin_fecha' | 'pausada'

/**
 * Con la cuenta pausada se puede entrar a Configuración (para pagar, ver Tu
 * cuenta o darse de baja). Los legales están afuera de la app y no pasan por acá.
 */
const ABIERTO_PAUSADA = [/^\/configuracion$/, /^\/campo\/configuracion$/]

export const abiertoPausada = (ruta: string) => ABIERTO_PAUSADA.some((r) => r.test(ruta))

const DIA = 24 * 60 * 60 * 1000

/** Días que le quedan a la prueba, contando el de hoy si queda un rato. Null si no hay fecha. */
export function diasQueQuedan(pruebaHasta: string | null | undefined, ahora: Date = new Date()): number | null {
  if (!pruebaHasta) return null
  const fin = new Date(pruebaHasta).getTime()
  if (Number.isNaN(fin)) return null
  return Math.max(0, Math.ceil((fin - ahora.getTime()) / DIA))
}

/** Los días para pagar cuando algo no salió (los mismos que `dias_de_gracia()` en la base). */
export const DIAS_DE_GRACIA = 5

/** Desde cuántos días antes del final se avisa arriba de todo. */
export const AVISO_DESDE_DIAS = 7

/** «Te quedan 3 días de prueba gratis» / «Hoy termina tu prueba gratis». */
export function textoDiasQueQuedan(dias: number): string {
  if (dias <= 0) return 'Hoy termina tu prueba gratis'
  return dias === 1 ? 'Te queda 1 día de prueba gratis' : `Te quedan ${dias} días de prueba gratis`
}

/** «Tenés 3 cosas guardadas en el celular sin subir…» (lo cargado sin señal). */
export function textoSinSubirPausada(cuantas: number): string | null {
  if (cuantas <= 0) return null
  const que = cuantas === 1 ? 'Tenés 1 cosa guardada' : `Tenés ${cuantas} cosas guardadas`
  return `${que} en el celular sin subir. No se pierde: se sube sola cuando la cuenta vuelva a estar activa.`
}

/** «$32.900». */
export function pesos(n: number | null | undefined): string {
  if (n === null || n === undefined || Number.isNaN(n)) return '—'
  return `$${Math.round(n).toLocaleString('es-AR')}`
}

/** Hasta cuándo hay tiempo para que se pague un cobro que no salió (lo pago + la gracia). */
export function finDeLaGracia(desde: string | null | undefined, diasGracia = DIAS_DE_GRACIA): Date | null {
  if (!desde) return null
  const d = new Date(desde)
  if (Number.isNaN(d.getTime())) return null
  return new Date(d.getTime() + diasGracia * DIA)
}

/** Cómo se lee el estado de un cobro de Mercado Pago en «Tus pagos». */
export function estadoDelPago(estado: string): { texto: string; tono: 'bien' | 'problema' | 'neutro' } {
  if (estado === 'approved') return { texto: 'Pagado', tono: 'bien' }
  if (estado === 'rejected' || estado === 'cancelled') return { texto: 'No salió', tono: 'problema' }
  if (estado === 'recycling') return { texto: 'Mercado Pago lo reintenta', tono: 'problema' }
  if (estado === 'refunded' || estado === 'charged_back') return { texto: 'Devuelto', tono: 'neutro' }
  return { texto: 'Pendiente', tono: 'neutro' }
}
