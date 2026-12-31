/**
 * Sólo en desarrollo: cada momento del plan sin tocar la base, para verlo en la app de verdad.
 * `?muestra=al_dia_mes` lo prende (queda en la pestaña) y `?muestra=no` lo apaga.
 * Se importa detrás de `import.meta.env.DEV`: no viaja a producción.
 */
import type { Pago } from '../api'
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
  tope_para_pagar: null, transferencia: true, prueba_hasta: enDias(23.9), pagado_hasta: null, mp_estado: null, proximo_monto: null, tarjeta_desde: null, tarjeta_marca: null, tarjeta_tipo: null, tarjeta_final: null,
}
const MES: MiPlan = { ...BASE, estado: 'al_dia', plan: 'mensual', metodo: 'mp_auto', mp_estado: 'authorized', tarjeta_marca: 'debvisa', tarjeta_tipo: 'debit_card', tarjeta_final: '4521', fundador_numero: 38, lugares_libres: 62, prueba_hasta: enDias(-20), pagado_hasta: enMeses(1) }
const ANIO: MiPlan = { ...MES, plan: 'anual', metodo: 'manual', mp_estado: null, pagado_hasta: enMeses(12) }

const DE_LISTA: Partial<MiPlan> = { tipo_precio: 'lista', fundador_numero: null, lugares_libres: 0, mensual_usd: 20, mensual: 33_800, anual_usd: 200, anual: 338_000 }

const MOMENTOS: Record<Momento | 'faltan_5' | 'a_mitad' | 'a_mitad_lista' | 'anio_a_mitad' | 'por_cobrar' | 'por_pausarse' | 'sin_lugares' | 'sin_cotizacion' | 'al_dia_lista' | 'al_dia_anio_lista' | 'no_salio_lista' | 'pausada_era_fundador' | 'pausada_sin_lugares' | 'pausada_sin_cotizacion' | 'suscripto_lista' | 'por_vencer_lista' | 'vencido_lista' | 'dejo_de_pagar_lista' | 'en_revision_fundador' | 'prueba_lista' | 'ultimos_dias_lista' | 'en_revision_lista' | 'por_pausarse_lista' | 'por_cobrar_lista', MiPlan> = {
  sin_cargo: { ...BASE, estado: 'sin_fecha', prueba_hasta: null },
  prueba: BASE,
  ultimos_dias: { ...BASE, prueba_hasta: enDias(2.4) },
  en_revision: { ...BASE, estado: 'en_revision', prueba_hasta: enDias(2.4) },
  suscripto: { ...BASE, prueba_hasta: enDias(2), mp_estado: 'authorized', tarjeta_marca: 'debvisa' },
  al_dia_mes: MES,
  al_dia_anio: ANIO,
  por_vencer: { ...ANIO, estado: 'por_vencer', pagado_hasta: enDias(12) },
  dejo_de_pagar: { ...MES, mp_estado: 'cancelled' },
  no_salio: { ...MES, estado: 'pago_pendiente', pagado_hasta: enDias(-2), tope_para_pagar: enDias(3) },
  vencido: { ...ANIO, estado: 'pago_pendiente', pagado_hasta: enDias(-2), tope_para_pagar: enDias(3) },
  pausada: { ...BASE, estado: 'pausada', prueba_hasta: enDias(-1.6) },
  baja: { ...MES, estado: 'baja' },
  suscripto_lista: { ...BASE, ...DE_LISTA, prueba_hasta: enDias(2), mp_estado: 'authorized' },
  por_vencer_lista: { ...ANIO, ...DE_LISTA, estado: 'por_vencer', pagado_hasta: enDias(12) },
  vencido_lista: { ...ANIO, ...DE_LISTA, estado: 'pago_pendiente', pagado_hasta: enDias(-2), tope_para_pagar: enDias(3) },
  dejo_de_pagar_lista: { ...MES, ...DE_LISTA, mp_estado: 'cancelled' },
  en_revision_fundador: { ...ANIO, estado: 'en_revision', pagado_hasta: enDias(5) },
  prueba_lista: { ...BASE, ...DE_LISTA },
  ultimos_dias_lista: { ...BASE, ...DE_LISTA, prueba_hasta: enDias(2.4) },
  en_revision_lista: { ...BASE, ...DE_LISTA, estado: 'en_revision', prueba_hasta: enDias(2.4) },
  por_pausarse_lista: { ...MES, ...DE_LISTA, mp_estado: 'cancelled', pagado_hasta: enDias(2.3) },
  por_cobrar_lista: { ...MES, ...DE_LISTA, pagado_hasta: enDias(3) },
  a_mitad: { ...MES, pagado_hasta: enDias(12) },
  a_mitad_lista: { ...MES, ...DE_LISTA, pagado_hasta: enDias(12) },
  anio_a_mitad: { ...ANIO, pagado_hasta: enDias(150) },
  faltan_5: { ...BASE, prueba_hasta: enDias(4.6) },
  por_cobrar: { ...MES, pagado_hasta: enDias(3) },
  por_pausarse: { ...MES, mp_estado: 'cancelled', pagado_hasta: enDias(2.3) },
  sin_lugares: { ...BASE, prueba_hasta: enDias(5), tipo_precio: 'lista', lugares_libres: 0, mensual_usd: 20, mensual: 33_800, anual_usd: 200, anual: 338_000 },
  al_dia_anio_lista: { ...ANIO, ...DE_LISTA },
  al_dia_lista: { ...MES, ...DE_LISTA },
  no_salio_lista: { ...MES, ...DE_LISTA, estado: 'pago_pendiente', pagado_hasta: enDias(-2), tope_para_pagar: enDias(3) },
  pausada_era_fundador: { ...BASE, estado: 'pausada', prueba_hasta: enDias(-60), pagado_hasta: enDias(-6), tipo_precio: 'lista', mensual_usd: 20, mensual: 33_800, anual_usd: 200, anual: 338_000 },
  pausada_sin_lugares: { ...BASE, estado: 'pausada', prueba_hasta: enDias(-3), tipo_precio: 'lista', lugares_libres: 0, mensual_usd: 20, mensual: 33_800, anual_usd: 200, anual: 338_000 },
  pausada_sin_cotizacion: { ...BASE, estado: 'pausada', prueba_hasta: enDias(-3), mensual: null, mensual_lista: null, anual: null, anual_lista: null },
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
export const transferenciaDeMuestra = () => (cual() === 'rechazada_monto' ? { ...TRANSFERENCIA, monto: 50_000, recibido: 203_500 } : { ...TRANSFERENCIA, monto: planDeMuestra()?.anual ?? TRANSFERENCIA.monto })

export const ultimaTransferencia = () => {
  const m = cual()
  const base = { id: 'muestra', monto: planDeMuestra()?.anual ?? 253_500, usd: planDeMuestra()?.anual_usd ?? 150, comprobante: 'muestra', enviada_at: enDias(-1.5) }
  if (m?.startsWith('en_revision')) return { ...base, estado: 'en_revision' as const, motivo: null, monto_recibido: null, resuelta_at: null }
  // rechazada = no se lee; rechazada_monto, rechazada_no_llego, rechazada_otra_cuenta
  if (m?.startsWith('rechazada')) return { ...base, estado: 'rechazada' as const, motivo: m === 'rechazada' ? 'no_se_lee' : m.slice(10), monto_recibido: m === 'rechazada_monto' ? 203_500 : null, resuelta_at: enDias(-0.5) }
  return null
}

export function pagosDeMuestra(): Pago[] {
  const p = planDeMuestra()
  if (!p?.pagado_hasta) return []
  const de = (id: number, n: number, monto: number, mas: Partial<Pago> = {}): Pago => ({ id, estado: 'approved', monto, usd: p.plan === 'anual' ? p.anual_usd : p.mensual_usd, fecha: enDias(-n), created_at: enDias(-n), origen: 'mp_suscripcion', plan: 'mensual', orden_pago: null, ...mas })
  if (p.plan === 'anual') return [de(1, 0, p.anual ?? 253_500, { plan: 'anual', origen: 'transferencia', orden_pago: { comprobante: 'muestra' } })]
  const mes = p.mensual ?? 25_350, u = p.mensual_usd
  return p.estado === 'pago_pendiente' ? [de(3, 2, mes, { estado: 'rejected' }), de(2, 33, u * 1675), de(1, 63, u * 1652)] : [de(3, 0, mes), de(2, 30, u * 1675), de(1, 61, u * 1652)]
}

export const comprobanteDeMuestra =
  'data:image/svg+xml,' +
  encodeURIComponent(
    '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 420 640" width="840" height="1280" font-family="Helvetica, Arial"><rect width="420" height="640" fill="#fff"/><rect width="420" height="70" fill="#1f3f66"/><text x="28" y="43" font-size="20" font-weight="700" fill="#fff">Banco de ejemplo</text><circle cx="54" cy="122" r="20" fill="#2e8b57"/><path d="m45 122 7 7 13-14" fill="none" stroke="#fff" stroke-width="4"/><text x="88" y="118" font-size="18" font-weight="700" fill="#1c2430">Transferencia realizada</text><text x="88" y="139" font-size="13" fill="#6a7482">29/12/2026 a las 10:42</text><text x="28" y="206" font-size="40" font-weight="700" fill="#1c2430">$253.500,00</text><g stroke="#e3e7ec"><path d="M28 236h364M28 302h364M28 368h364M28 434h364M28 500h364"/></g><g font-size="13" fill="#6a7482"><text x="28" y="262">Para</text><text x="28" y="328">Alias</text><text x="28" y="394">Desde</text><text x="28" y="460">Concepto</text><text x="28" y="526">Número de operación</text></g><g font-size="17" fill="#1c2430"><text x="28" y="286">Titular de ejemplo</text><text x="28" y="352">ALIAS.DE.EJEMPLO</text><text x="28" y="418">Caja de ahorro en pesos</text><text x="28" y="484">Varios</text><text x="28" y="550">0000 0000 0000</text></g><text x="28" y="606" font-size="13" fill="#6a7482">Comprobante de ejemplo</text></svg>',
  )
