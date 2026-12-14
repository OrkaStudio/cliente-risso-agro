import { supabase } from '@/lib/supabase/client'

// Botones de arrepentimiento y de baja (COB-12, Disposición 954/2025): sin sesión.

export type TipoPedido = 'arrepentimiento' | 'baja'

export const TEXTOS_PEDIDO: Record<TipoPedido, { titulo: string; bajada: string; boton: string; listo: string }> = {
  arrepentimiento: {
    titulo: 'Botón de arrepentimiento',
    bajada:
      'Si contrataste el plan hace 10 días o menos, podés arrepentirte: cancelamos la suscripción y te devolvemos lo que hayas pagado.',
    boton: 'Arrepentirme de la contratación',
    listo: 'Recibimos tu arrepentimiento.',
  },
  baja: {
    titulo: 'Botón de baja',
    bajada: 'Pedí la baja del servicio sin entrar a la app. Dejamos de cobrarte y la cuenta se cierra.',
    boton: 'Pedir la baja',
    listo: 'Recibimos tu pedido de baja.',
  },
}

export async function mandarPedidoConsumidor(p: {
  tipo: TipoPedido
  celular: string
  nombre?: string
  detalle?: string
}): Promise<{ tramite: number } | { error: string }> {
  const { data, error } = await supabase.functions.invoke('pedido-consumidor', { body: p })
  if (error) {
    const cuerpo = await (error as { context?: Response }).context?.json?.().catch(() => null)
    return { error: cuerpo?.error ?? 'No pudimos mandar el pedido. Probá de nuevo en un rato.' }
  }
  const tramite = Number((data as { tramite?: unknown } | null)?.tramite)
  return Number.isFinite(tramite) && tramite > 0 ? { tramite } : { error: 'No pudimos mandar el pedido. Probá de nuevo en un rato.' }
}
