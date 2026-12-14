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

// ── Avisos (webhooks) de Mercado Pago (COB-06) ─────────────────────────────

/** Lo que trae el encabezado x-signature: «ts=…,v1=…». */
export function leerFirma(encabezado: string | null): { ts: string; v1: string } | null {
  if (!encabezado) return null
  const partes = Object.fromEntries(
    encabezado.split(',').map((p) => p.trim().split('=', 2) as [string, string]).filter(([k, v]) => k && v),
  )
  return partes.ts && partes.v1 ? { ts: partes.ts, v1: partes.v1 } : null
}

/**
 * El texto que firma Mercado Pago: «id:<data.id>;request-id:<x-request-id>;ts:<ts>;».
 * El id va en minúsculas si es alfanumérico, y la parte que falta no va.
 * Confirmar con el primer aviso de sandbox: si la firma no da, revisar esto.
 */
export function textoFirmado(dataId: string | null, requestId: string | null, ts: string): string {
  const id = dataId && /^[a-z0-9]+$/i.test(dataId) ? dataId.toLowerCase() : dataId
  return `${id ? `id:${id};` : ''}${requestId ? `request-id:${requestId};` : ''}ts:${ts};`
}

const hex = (b: ArrayBuffer) => [...new Uint8Array(b)].map((x) => x.toString(16).padStart(2, '0')).join('')

export async function hmacHex(secreto: string, texto: string): Promise<string> {
  const enc = new TextEncoder()
  const clave = await crypto.subtle.importKey('raw', enc.encode(secreto), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign'])
  return hex(await crypto.subtle.sign('HMAC', clave, enc.encode(texto)))
}

/** Compara sin cortar en el primer carácter distinto. */
function iguales(a: string, b: string): boolean {
  if (a.length !== b.length) return false
  let d = 0
  for (let i = 0; i < a.length; i++) d |= a.charCodeAt(i) ^ b.charCodeAt(i)
  return d === 0
}

/** ¿El aviso lo firmó Mercado Pago con nuestra clave? */
export async function firmaValida(d: { encabezado: string | null; requestId: string | null; dataId: string | null; secreto: string }): Promise<boolean> {
  const f = leerFirma(d.encabezado)
  if (!f || !d.secreto) return false
  return iguales(await hmacHex(d.secreto, textoFirmado(d.dataId, d.requestId, f.ts)), f.v1.toLowerCase())
}

/** Un cobro de la suscripción, como lo devuelve GET /authorized_payments/{id}. */
export type CobroMp = {
  id: number | string
  preapproval_id: string
  status?: string
  transaction_amount?: number
  debit_date?: string
  date_created?: string
  payment?: { id?: number | string; status?: string } | null
}

/** Lo que la base necesita de un cobro (interno.registrar_cobro). */
export function leerCobro(c: CobroMp) {
  const estadoPago = c.payment?.status ?? null
  return {
    cobro: String(c.id),
    preapproval: c.preapproval_id,
    payment: c.payment?.id != null ? String(c.payment.id) : null,
    // El estado del pago si lo hay (approved, rejected…); si no, el del cobro (scheduled, recycling…).
    estado: estadoPago ?? c.status ?? 'desconocido',
    aprobado: estadoPago === 'approved',
    monto: typeof c.transaction_amount === 'number' ? c.transaction_amount : null,
    fecha: c.debit_date ?? c.date_created ?? null,
  }
}
