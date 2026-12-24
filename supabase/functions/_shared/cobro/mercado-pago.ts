/**
 * Piezas de Mercado Pago que no dependen de la red (COB-05, COB-06; rehecho el 24/12, TASK-083).
 *
 * Por mes: un plan de suscripción por cada intento, con su propio link. Así no hace falta el mail
 * (si no coincide con el de su cuenta de Mercado Pago, rechaza el pago) y los días que ya tiene
 * gratis o pagos van como prueba gratis del plan: el primer cobro sale cuando terminan.
 * Por año: un pago único con la orden como referencia.
 *
 * Docs: https://www.mercadopago.com.ar/developers/es/reference/online-payments/subscriptions/create-preapproval-plan/post
 */

export const API_MP = 'https://api.mercadopago.com'

/** Lo que ve el productor en Mercado Pago. El tope son 60 letras: más largo, lo rechaza. */
export function motivo(nombre: string): string {
  const limpio = nombre.replace(/\s+/g, ' ').trim()
  return (limpio ? `Troppero · ${limpio}` : 'Troppero').slice(0, 60).trim()
}

const vuelta = (appUrl: string, volvio: boolean) => `${appUrl.replace(/\/+$/, '')}/configuracion?tab=plan${volvio ? '&volvio=1' : ''}`

/** Días hasta esa fecha, para arriba: nunca se cobra antes de lo que ya tiene. */
export function diasSinCobrar(desde: string | null, ahora: Date): number {
  const ms = desde ? new Date(desde).getTime() - ahora.getTime() : 0
  return ms > 60_000 ? Math.ceil(ms / 86_400_000) : 0
}

/** El cuerpo de POST /preapproval_plan. `cobraDesde`: hasta cuándo ya tiene la cuenta gratis o paga. */
export function armarPlan(d: { empresaId: string; nombre: string; monto: number; cobraDesde: string | null; ahora: Date; appUrl: string }) {
  const dias = diasSinCobrar(d.cobraDesde, d.ahora)
  return {
    reason: motivo(d.nombre),
    // Sólo el id de la cuenta: Mercado Pago no acepta datos personales acá.
    external_reference: d.empresaId,
    auto_recurring: {
      frequency: 1,
      frequency_type: 'months',
      transaction_amount: Math.round(d.monto),
      currency_id: 'ARS',
      ...(dias ? { free_trial: { frequency: dias, frequency_type: 'days' } } : {}),
    },
    back_url: vuelta(d.appUrl, true),
  }
}

/** El cuerpo de POST /checkout/preferences: el año, de una vez. Sin efectivo: tarda días y el precio vale 48 horas. */
export function armarPagoDelAnio(d: { orden: string; nombre: string; monto: number; vence: string; appUrl: string }) {
  return {
    items: [{ id: 'plan-anual', title: motivo(d.nombre), description: 'Plan anual de Troppero', quantity: 1, currency_id: 'ARS', unit_price: Math.round(d.monto) }],
    external_reference: d.orden,
    // Si lo rechaza vuelve a la pantalla de pago, sin «estamos confirmando».
    back_urls: { success: vuelta(d.appUrl, true), pending: vuelta(d.appUrl, true), failure: vuelta(d.appUrl, false) },
    auto_return: 'approved',
    payment_methods: { excluded_payment_types: [{ id: 'ticket' }, { id: 'atm' }] },
    statement_descriptor: 'TROPPERO',
    expires: true,
    expiration_date_to: new Date(d.vence).toISOString(),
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
