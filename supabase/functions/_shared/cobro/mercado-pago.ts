/**
 * Piezas de Mercado Pago que no dependen de la red (COB-05 y COB-06, 14/12).
 *
 * Suscripción «sin plan asociado, con pago pendiente»: Troppero la crea por API
 * con status pending, Mercado Pago devuelve un link (init_point) y el productor
 * pone la tarjeta ahí. No se usa la prueba gratis de Mercado Pago (pide la
 * tarjeta al arrancar): los 30 días los cuenta Troppero (Lau, 14/12).
 *
 * Docs: https://www.mercadopago.com.ar/developers/es/docs/subscriptions/integration-configuration/subscription-no-associated-plan/pending-payments
 */

export const API_MP = 'https://api.mercadopago.com'

export type DatosSuscripcion = {
  empresaId: string
  nombre: string
  email: string
  /** Por mes, en pesos. */
  monto: number
  /** Fin de la prueba gratis, si la hay. */
  pruebaHasta: string | null
  ahora: Date
  /** Base de la app, sin barra final: https://app.troppero.com */
  appUrl: string
}

/** Un mail razonable (Mercado Pago lo valida de verdad). */
export function emailValido(email: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim()) && email.trim().length <= 254
}

/** El motivo que ve el productor en Mercado Pago y en el resumen de la tarjeta. */
export function motivo(nombre: string): string {
  const limpio = nombre.replace(/\s+/g, ' ').trim().slice(0, 60)
  return limpio ? `Troppero · ${limpio}` : 'Troppero'
}

/**
 * El cuerpo de POST /preapproval. Si la prueba sigue, el primer cobro se pide
 * para el día que termina (start_date): así suscribirse antes no le quita días
 * gratis. Hay que confirmar en sandbox que Mercado Pago lo respeta en este modo.
 */
export function armarPreapproval(d: DatosSuscripcion) {
  const fin = d.pruebaHasta ? new Date(d.pruebaHasta) : null
  const empiezaDespues = fin && !Number.isNaN(fin.getTime()) && fin.getTime() > d.ahora.getTime() + 60_000
  return {
    reason: motivo(d.nombre),
    // Sólo el id de la cuenta: Mercado Pago no acepta datos personales acá.
    external_reference: d.empresaId,
    payer_email: d.email.trim(),
    auto_recurring: {
      frequency: 1,
      frequency_type: 'months',
      transaction_amount: Math.round(d.monto),
      currency_id: 'ARS',
      ...(empiezaDespues ? { start_date: fin!.toISOString() } : {}),
    },
    back_url: `${d.appUrl.replace(/\/+$/, '')}/configuracion?tab=plan&volvio=1`,
    status: 'pending',
  }
}

/** Los estados de una suscripción en Mercado Pago, tal como los guarda Troppero. */
export type EstadoMp = 'pending' | 'authorized' | 'paused' | 'cancelled'

export function estadoMp(s: unknown): EstadoMp | null {
  return s === 'pending' || s === 'authorized' || s === 'paused' || s === 'cancelled' ? s : null
}
