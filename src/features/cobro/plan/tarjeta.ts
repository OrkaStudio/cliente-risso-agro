/** Con qué paga, dicho como lo conoce él (Lau, 31/12): para saber dónde tiene que tener la plata ese día. */
import type { MiPlan } from './momento'

const MARCAS: Record<string, string> = {
  visa: 'Visa', master: 'Mastercard', maestro: 'Maestro', amex: 'American Express', naranja: 'Naranja', cabal: 'Cabal', diners: 'Diners', cencosud: 'Cencosud', argencard: 'Argencard', tarshop: 'Tarjeta Shopping',
}
export type ConQuePaga = { /** «Visa débito» */ nombre: string; /** Los últimos 4. Se saben recién con el primer cobro. */ final: string | null; /** De débito o su saldo: sale ese día de la cuenta. */ sale: 'cuenta' | 'saldo' | 'tarjeta' }

/** Null: Mercado Pago todavía no lo dijo, o no se conoce. No se inventa. */
export function conQuePaga(p: Pick<MiPlan, 'tarjeta_marca' | 'tarjeta_tipo' | 'tarjeta_final' | 'mp_estado'>): ConQuePaga | null {
  if (p.mp_estado !== 'authorized') return null
  const m = p.tarjeta_marca ?? ''
  if (m === 'account_money' || p.tarjeta_tipo === 'account_money') return { nombre: 'Tu saldo de Mercado Pago', final: null, sale: 'saldo' }
  const debito = m.startsWith('deb') || p.tarjeta_tipo === 'debit_card'
  const marca = MARCAS[m.replace(/^deb/, '')]
  if (!marca && !p.tarjeta_final) return null
  return { nombre: `${marca ?? 'Tarjeta'}${debito ? ' débito' : ''}`, final: p.tarjeta_final, sale: debito ? 'cuenta' : 'tarjeta' }
}
