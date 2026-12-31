/**
 * Un Mercado Pago de mentira, en memoria, con las reglas de su documentación que nos importan
 * (24/12, TASK-083). No sale a la red ni mueve plata. Lo usan la prueba de punta a punta y el
 * servidor local (`servidor-local.ts`).
 */
import { hmacHex, textoFirmado } from '../../functions/_shared/cobro/mercado-pago.ts'

// eslint-disable-next-line @typescript-eslint/no-explicit-any -- lo que contesta Mercado Pago
type Json = any
export type Aviso = { tipo: string; id: string }
const DIA = 86_400_000

export class MercadoPagoFalso {
  planes = new Map<string, Json>()
  suscripciones = new Map<string, Json>()
  cobros = new Map<string, Json>()
  preferencias = new Map<string, Json>()
  pagos = new Map<string, Json>()
  pedidos: string[] = []
  caido = false
  constructor(private publico: string) {}

  /** Lo que contesta api.mercadopago.com. */
  api(metodo: string, ruta: string, cuerpo: Json): Response {
    this.pedidos.push(`${metodo} ${ruta}`)
    const mal = (message: string, status = 400) => Response.json({ message, status }, { status })
    if (this.caido) return mal('internal_error', 500)
    const [, uno, dos, tres] = ruta.split('/')
    if (metodo === 'POST' && uno === 'preapproval_plan') {
      const r = cuerpo?.auto_recurring
      if (!cuerpo?.reason || cuerpo.reason.length > 60) return mal('reason: 1 a 60 letras')
      if (!/^https?:\/\//.test(cuerpo.back_url ?? '')) return mal('back_url is required')
      if (!(r?.transaction_amount > 0) || r.currency_id !== 'ARS' || r.frequency_type !== 'months') return mal('auto_recurring inválido')
      if (r.free_trial && !(Number.isInteger(r.free_trial.frequency) && r.free_trial.frequency > 0)) return mal('free_trial inválido')
      const id = crypto.randomUUID().replaceAll('-', '')
      const p = { ...cuerpo, id, status: 'active', init_point: `${this.publico}/pagar?plan=${id}` }
      this.planes.set(id, p)
      return Response.json(p, { status: 201 })
    }
    if (metodo === 'PUT' && uno === 'preapproval_plan') {
      const p = this.planes.get(dos); if (!p) return mal('not found', 404)
      Object.assign(p, cuerpo); return Response.json(p)
    }
    if (uno === 'preapproval') {
      const s = this.suscripciones.get(dos); if (!s) return mal('not found', 404)
      if (metodo === 'GET') return Response.json(s)
      if (s.status === 'cancelled') return mal('You can not modify a cancelled preapproval.')
      if (cuerpo.auto_recurring) {
        if (s.status === 'paused') return mal('No se puede cambiar el monto de una suscripción pausada')
        Object.assign(s.auto_recurring, cuerpo.auto_recurring)
      }
      if (cuerpo.status) s.status = cuerpo.status
      return Response.json(s)
    }
    if (metodo === 'GET' && uno === 'authorized_payments') { const c = this.cobros.get(dos); return c ? Response.json(c) : mal('not found', 404) }
    if (metodo === 'GET' && uno === 'v1' && dos === 'payments') { const p = this.pagos.get(tres); return p ? Response.json(p) : mal('not found', 404) }
    if (metodo === 'POST' && uno === 'checkout') {
      if (!cuerpo?.items?.length || !(cuerpo.items[0].unit_price > 0)) return mal('items inválidos')
      if (cuerpo.auto_return && !cuerpo.back_urls?.success) return mal('auto_return invalid. back_url.success must be defined')
      const id = crypto.randomUUID()
      const p = { ...cuerpo, id, init_point: `${this.publico}/pagar?anio=${id}` }
      this.preferencias.set(id, p)
      return Response.json(p, { status: 201 })
    }
    return mal(`ruta desconocida: ${metodo} ${ruta}`, 404)
  }

  /** La persona pone la tarjeta en el link del mes. Sin días gratis, cobra en el momento. */
  ponerTarjeta(plan: string, sale = true): { suscripcion: string; avisos: Aviso[] } {
    const p = this.planes.get(plan)
    if (!p || p.status !== 'active') throw new Error('El link ya no sirve')
    const id = crypto.randomUUID().replaceAll('-', ''), gratis = p.auto_recurring.free_trial?.frequency ?? 0
    this.suscripciones.set(id, {
      id, preapproval_plan_id: plan, status: 'authorized', reason: p.reason, external_reference: p.external_reference, back_url: p.back_url,
      card_id: Math.floor(Math.random() * 1e9), payment_method_id: 'debvisa',
      auto_recurring: { ...p.auto_recurring }, next_payment_date: new Date(Date.now() + gratis * DIA).toISOString(),
    })
    const avisos = [{ tipo: 'subscription_preapproval', id }]
    if (!gratis) avisos.push(...this.cobrar(id, sale).avisos)
    return { suscripcion: id, avisos }
  }

  /** Un intento de cobro. Con `cobro` reintenta el mismo. */
  cobrar(suscripcion: string, sale = true, cobro = String(Math.floor(Math.random() * 1e10))): { cobro: string; avisos: Aviso[] } {
    const s = this.suscripciones.get(suscripcion)
    if (s?.status !== 'authorized') throw new Error('No se cobra una suscripción que no está activa')
    const pago = String(Math.floor(Math.random() * 1e11)), estado = sale ? 'approved' : 'rejected'
    this.pagos.set(pago, { id: Number(pago), status: estado, transaction_amount: s.auto_recurring.transaction_amount, external_reference: null, payment_method_id: s.payment_method_id, payment_type_id: 'debit_card', card: { last_four_digits: '4521' } })
    this.cobros.set(cobro, {
      id: Number(cobro), preapproval_id: suscripcion, status: sale ? 'processed' : 'recycling', transaction_amount: s.auto_recurring.transaction_amount,
      debit_date: new Date().toISOString(), payment: { id: Number(pago), status: estado },
    })
    return { cobro, avisos: [{ tipo: 'subscription_authorized_payment', id: cobro }, { tipo: 'payment', id: pago }] }
  }

  pagarAnio(preferencia: string, estado: 'approved' | 'rejected' | 'pending' = 'approved'): { pago: string; avisos: Aviso[] } {
    const p = this.preferencias.get(preferencia)
    if (!p) throw new Error('El link no existe')
    if (p.expires && new Date(p.expiration_date_to) < new Date()) throw new Error('El link venció')
    const id = String(Math.floor(Math.random() * 1e11))
    this.pagos.set(id, { id: Number(id), status: estado, transaction_amount: p.items[0].unit_price, external_reference: p.external_reference })
    return { pago: id, avisos: [{ tipo: 'payment', id }] }
  }
}

/** El aviso como lo manda Mercado Pago, firmado. */
export async function pedidoDeAviso(a: Aviso, secreto: string): Promise<Request> {
  const ts = String(Date.now()), rid = crypto.randomUUID()
  const v1 = await hmacHex(secreto, textoFirmado(a.id, rid, ts))
  return new Request(`http://mp/?data.id=${a.id}&type=${a.tipo}`, {
    method: 'POST', body: JSON.stringify({ type: a.tipo, action: 'updated', data: { id: a.id } }),
    headers: { 'content-type': 'application/json', 'x-request-id': rid, 'x-signature': `ts=${ts},v1=${v1}` },
  })
}

type Manejador = (r: Request) => Response | Promise<Response>
/** Carga funciones reales y devuelve lo que atiende cada una, sin abrir puertos. */
export async function cargar<T extends string>(nombres: readonly T[]): Promise<Record<T, Manejador>> {
  const real = Deno.serve, r = {} as Record<T, Manejador>
  for (const n of nombres) {
    Object.defineProperty(Deno, 'serve', { value: (h: Manejador) => { r[n] = h; return {} }, configurable: true, writable: true })
    await import(new URL(`../../functions/${n}/index.ts`, import.meta.url).href)
  }
  Object.defineProperty(Deno, 'serve', { value: real, configurable: true, writable: true })
  return r
}
