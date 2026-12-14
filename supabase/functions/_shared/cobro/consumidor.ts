// Pedidos de arrepentimiento y de baja sin sesión (COB-12). Lo que no depende de Deno,
// para probarlo con vitest.

export type TipoPedido = 'arrepentimiento' | 'baja'

export interface PedidoConsumidor {
  tipo: TipoPedido
  /** +549 y 10 dígitos: la app lo normaliza antes de mandarlo. */
  celular: string
  nombre: string | null
  detalle: string | null
}

const texto = (v: unknown, max: number): string | null =>
  // eslint-disable-next-line no-control-regex -- se sacan los caracteres de control a propósito
  typeof v === 'string' && v.trim() ? v.trim().replace(/[\u0000-\u001f]/g, ' ').slice(0, max) : null

/** Valida el cuerpo que manda la app. Devuelve null si algo no cierra. */
export function leerPedido(d: unknown): PedidoConsumidor | null {
  if (!d || typeof d !== 'object') return null
  const o = d as Record<string, unknown>
  if (o.tipo !== 'arrepentimiento' && o.tipo !== 'baja') return null
  if (typeof o.celular !== 'string' || !/^\+549\d{10}$/.test(o.celular)) return null
  return { tipo: o.tipo, celular: o.celular, nombre: texto(o.nombre, 80), detalle: texto(o.detalle, 500) }
}

/** Orígenes que pueden llamarla: la app y la landing. Se suman otros por variable de entorno. */
export function origenesPermitidos(extra: string | undefined): Set<string> {
  const base = ['https://app.troppero.com', 'https://troppero.com', 'https://www.troppero.com']
  const mas = (extra ?? '').split(',').map((s) => s.trim()).filter((s) => /^https?:\/\/[^\s/]+$/.test(s))
  return new Set([...base, ...mas])
}
