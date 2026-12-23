/**
 * Sólo en desarrollo: cada momento del plan sin tocar la base, para verlo en la app de verdad.
 * `?muestra=al_dia_mes` lo prende (queda en la pestaña) y `?muestra=no` lo apaga.
 * Se importa detrás de `import.meta.env.DEV`: no viaja a producción.
 */
import type { MiPlan, Momento } from './momento'

const enDias = (n: number) => new Date(Date.now() + n * 86_400_000).toISOString()
const enMeses = (n: number) => {
  const d = new Date()
  d.setMonth(d.getMonth() + n)
  return d.toISOString()
}

const BASE: MiPlan = {
  empresa_id: '', estado: 'prueba', plan: null, metodo: null, tipo_precio: 'fundador', fundador_numero: null, lugares_libres: 63,
  mensual_usd: 15, mensual: 25_350, mensual_lista_usd: 20, mensual_lista: 33_800,
  anual_usd: 150, anual: 253_500, anual_lista_usd: 200, anual_lista: 338_000,
  tope_para_pagar: null, transferencia: true, prueba_hasta: enDias(23.9), pagado_hasta: null, mp_estado: null, payer_email: null,
}
const MES: MiPlan = { ...BASE, estado: 'al_dia', plan: 'mensual', metodo: 'mp_auto', mp_estado: 'authorized', fundador_numero: 38, prueba_hasta: enDias(-20), pagado_hasta: enMeses(1), payer_email: 'muestra@ejemplo.com' }
const ANIO: MiPlan = { ...MES, plan: 'anual', metodo: 'manual', mp_estado: null, pagado_hasta: enMeses(12) }

const MOMENTOS: Record<Momento | 'faltan_5' | 'por_cobrar' | 'por_pausarse' | 'sin_lugares' | 'sin_cotizacion', MiPlan> = {
  sin_cargo: { ...BASE, estado: 'sin_fecha', prueba_hasta: null },
  prueba: BASE,
  ultimos_dias: { ...BASE, prueba_hasta: enDias(2.4) },
  en_revision: { ...BASE, estado: 'en_revision', prueba_hasta: enDias(2.4) },
  suscripto: { ...BASE, prueba_hasta: enDias(2), mp_estado: 'authorized', payer_email: 'muestra@ejemplo.com' },
  al_dia_mes: MES,
  al_dia_anio: ANIO,
  por_vencer: { ...ANIO, estado: 'por_vencer', pagado_hasta: enDias(12) },
  dejo_de_pagar: { ...MES, mp_estado: 'cancelled' },
  no_salio: { ...MES, estado: 'pago_pendiente', pagado_hasta: enDias(-2), tope_para_pagar: enDias(5) },
  vencido: { ...ANIO, estado: 'pago_pendiente', pagado_hasta: enDias(-2), tope_para_pagar: enDias(5) },
  pausada: { ...BASE, estado: 'pausada', prueba_hasta: enDias(-3) },
  baja: { ...MES, estado: 'baja' },
  faltan_5: { ...BASE, prueba_hasta: enDias(4.6) },
  por_cobrar: { ...MES, pagado_hasta: enDias(3) },
  por_pausarse: { ...MES, mp_estado: 'cancelled', pagado_hasta: enDias(2.3) },
  sin_lugares: { ...BASE, prueba_hasta: enDias(5), tipo_precio: 'lista', lugares_libres: 0, mensual_usd: 20, mensual: 33_800, anual_usd: 200, anual: 338_000 },
  sin_cotizacion: { ...BASE, prueba_hasta: enDias(5), mensual: null, mensual_lista: null, anual: null, anual_lista: null },
}

const CLAVE = 'troppero.muestra-plan'

function cual(): string | null {
  const pedida = new URLSearchParams(window.location.search).get('muestra')
  if (pedida === 'no') sessionStorage.removeItem(CLAVE)
  else if (pedida) sessionStorage.setItem(CLAVE, pedida)
  return sessionStorage.getItem(CLAVE)
}

export function planDeMuestra(): MiPlan | null {
  const m = cual()
  if (m?.startsWith('rechazada')) return MOMENTOS.faltan_5
  return m && m in MOMENTOS ? MOMENTOS[m as keyof typeof MOMENTOS] : null
}

const TRANSFERENCIA = { orden_id: 'muestra', monto: 253_500, usd: 150, vence_at: enDias(2), cbu: '0000000000000000000000', alias: 'ALIAS.DE.EJEMPLO', titular: 'Titular de ejemplo', recibido: null as number | null }
export const transferenciaDeMuestra = () => (cual() === 'rechazada_monto' ? { ...TRANSFERENCIA, monto: 50_000, recibido: 203_500 } : TRANSFERENCIA)

export const ultimaTransferencia = () => {
  const m = cual()
  const base = { id: 'muestra', monto: 253_500, comprobante: 'muestra', enviada_at: enDias(-1.5) }
  if (m === 'en_revision') return { ...base, estado: 'en_revision' as const, motivo: null, monto_recibido: null, resuelta_at: null }
  // rechazada = no se lee; rechazada_monto, rechazada_no_llego, rechazada_otra_cuenta
  if (m?.startsWith('rechazada')) return { ...base, estado: 'rechazada' as const, motivo: m === 'rechazada' ? 'no_se_lee' : m.slice(10), monto_recibido: m === 'rechazada_monto' ? 203_500 : null, resuelta_at: enDias(-0.5) }
  return null
}

export function pagosDeMuestra() {
  const p = planDeMuestra()
  if (!p?.pagado_hasta) return []
  const de = (id: number, n: number, monto: number, estado = 'approved') => ({ id, estado, monto, fecha: enDias(-n), created_at: enDias(-n) })
  return p.plan === 'anual' ? [de(1, 0, 253_500)] : [...(p.estado === 'pago_pendiente' ? [de(3, 2, 25_350, 'rejected')] : []), de(2, 1, 25_350), de(1, 31, 24_900)]
}
