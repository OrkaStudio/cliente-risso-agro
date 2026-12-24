import type { Database } from '@/lib/supabase/types'

export type Medio = Database['public']['Enums']['medio_pago']

/** Cómo se paga o se cobra. «Otra» se escribe (Lau, 22/12): canje, tarjeta, compensación… */
export const MEDIOS: { valor: Medio; texto: string }[] = [
  { valor: 'efectivo', texto: 'Efectivo' },
  { valor: 'transferencia', texto: 'Transferencia' },
  { valor: 'cheque', texto: 'Cheque' },
  { valor: 'mercadopago', texto: 'Mercado Pago' },
  { valor: 'otro', texto: 'Otra' },
]
export const LARGO_OTRO_MEDIO = 40

/**
 * Lo que va en `cheque_banco`, la columna del dato que acompaña al medio: el banco si es cheque, y lo que
 * escribieron si es «Otra». Con cualquier otro medio queda vacía.
 */
export const datoDelMedio = (medio: Medio | '' | null | undefined, x: { banco?: string | null; otro?: string | null }): string | null =>
  (medio === 'cheque' ? x.banco : medio === 'otro' ? x.otro : null)?.replace(/\s+/g, ' ').trim() || null
