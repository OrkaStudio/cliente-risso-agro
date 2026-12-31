import { describe, expect, it } from 'vitest'
import { dudasDelPlan, responderDelPlan } from './asistente-regla'
import type { MiPlan } from './momento'

const AHORA = new Date('2026-12-29T12:00:00-03:00')
const dias = (n: number) => new Date(AHORA.getTime() + n * 86_400_000).toISOString()
const plan = (x: Partial<MiPlan>): MiPlan => ({
  empresa_id: 'e', estado: 'prueba', plan: null, metodo: null, tipo_precio: 'fundador', fundador_numero: null, lugares_libres: 63,
  mensual_usd: 15, mensual: 25_350, mensual_lista_usd: 20, mensual_lista: 33_800, anual_usd: 150, anual: 253_500, anual_lista_usd: 200, anual_lista: 338_000,
  tope_para_pagar: null, transferencia: true, prueba_hasta: null, pagado_hasta: null, mp_estado: null, proximo_monto: null, tarjeta_desde: null, tarjeta_marca: null, tarjeta_tipo: null, tarjeta_final: null, ...x,
})
const MES = { estado: 'al_dia', plan: 'mensual', metodo: 'mp_auto', mp_estado: 'authorized', fundador_numero: 38, pagado_hasta: dias(31) } as const

describe('dudasDelPlan', () => {
  it('no ofrece transferir si no está habilitado', () => {
    expect(dudasDelPlan(plan({ ...MES, estado: 'pago_pendiente', transferencia: false, tope_para_pagar: dias(3) }), AHORA).map((d) => d.id)).toEqual(['rechazo', 'pausa'])
  })
})

describe('responderDelPlan', () => {
  const r = (t: string) => responderDelPlan(t, plan(MES))
  it('contesta lo del plan y deja pasar lo de su plata', () => {
    expect(r('¿Cuánto sale Troppero?')).toMatch(/25\.350/)
    expect(r('cuándo vence mi plan')).toMatch(/29 de enero de 2027/)
    expect(r('quiero cancelar el plan')).toMatch(/sin costo/)
    expect(r('¿Me cobran en dólares?')).toMatch(/pesos/)
    expect(r('¿Cuánto pagué de alquiler?')).toBeNull()
    expect(r('¿cuándo vence el alquiler?')).toBeNull()
  })
})
