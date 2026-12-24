import { describe, expect, it } from 'vitest'
import { claveDeCierre, franjaDelInvitado, franjaDelPlan, vaEnTodasLasPantallas } from './franja-regla'
import type { MiPlan } from './momento'
import { queCambio } from './volver-de-pagar'

const AHORA = new Date('2026-12-22T12:00:00-03:00')
const plan = (x: Partial<MiPlan>): MiPlan => ({
  empresa_id: 'e', estado: 'prueba', plan: null, metodo: null, tipo_precio: 'fundador', fundador_numero: null, lugares_libres: 63,
  mensual_usd: 15, mensual: 25_350, mensual_lista_usd: 20, mensual_lista: 33_800, anual_usd: 150, anual: 253_500, anual_lista_usd: 200, anual_lista: 338_000,
  tope_para_pagar: null, transferencia: true, prueba_hasta: null, pagado_hasta: null, mp_estado: null, proximo_monto: null, tarjeta_desde: null, ...x,
})
const MES = { estado: 'al_dia', plan: 'mensual', metodo: 'mp_auto', mp_estado: 'authorized' } as const

const DE_HOY_A = (dias: number) => new Date(AHORA.getTime() + dias * 86_400_000).toISOString()
const ver = (x: Partial<MiPlan>, t?: Parameters<typeof franjaDelPlan>[2]) => franjaDelPlan(plan(x), AHORA, t)

describe('franjaDelPlan', () => {
  it('la prueba: nada, después una invitación que se cierra y al final la cuenta atrás', () => {
    expect(ver({ prueba_hasta: DE_HOY_A(8) })).toBeNull()
    expect(ver({ prueba_hasta: DE_HOY_A(5) })).toMatchObject({ forma: 'invitacion', titulo: 'Te quedan 5\u00a0días gratis', texto: 'Quedan 63 lugares de fundador. Obtené tu plan y uno es tuyo.', boton: 'Obtener plan', cierra: 'hasta-manana' })
    expect(ver({ prueba_hasta: DE_HOY_A(3) })).toMatchObject({ forma: 'pausa', titulo: 'Tu cuenta se pausa el viernes 25', cierra: null })
    expect(ver({ prueba_hasta: DE_HOY_A(1) })?.titulo).toBe('Tu cuenta se pausa mañana')
    expect(ver({ prueba_hasta: DE_HOY_A(0.2) })?.titulo).toBe('Tu cuenta se pausa hoy')
  })
  it('sin lugares no ofrece ser fundador', () => {
    const f = ver({ prueba_hasta: DE_HOY_A(5), tipo_precio: 'lista', lugares_libres: 0 })
    expect(f?.texto).not.toMatch(/fundador/)
  })
  it('avisa el cobro del mes 3 días antes, no antes', () => {
    expect(ver({ ...MES, pagado_hasta: DE_HOY_A(4) })).toBeNull()
    expect(ver({ ...MES, pagado_hasta: DE_HOY_A(3) })).toMatchObject({ forma: 'renueva', titulo: 'El viernes 25 se renueva tu plan' })
  })
  it('dejó de pagar: no se le cobra; en la última semana se le avisa que se pausa', () => {
    const x = { ...MES, mp_estado: 'cancelled', fundador_numero: 38 } as const
    expect(ver({ ...x, pagado_hasta: DE_HOY_A(8) })).toBeNull()
    expect(ver({ ...x, pagado_hasta: DE_HOY_A(6) })?.forma).toBe('invitacion')
    expect(ver({ ...x, pagado_hasta: DE_HOY_A(2) })).toMatchObject({ forma: 'pausa', boton: 'Reactivar plan' })
  })
  it('el año por vencer: se puede cerrar hasta la última semana', () => {
    const x = { estado: 'por_vencer', plan: 'anual' } as const
    expect(ver({ ...x, pagado_hasta: DE_HOY_A(12) })).toMatchObject({ titulo: 'Tu año vence el 3 de enero', cierra: 'hasta-manana' })
    expect(ver({ ...x, pagado_hasta: DE_HOY_A(5) })).toMatchObject({ titulo: 'Tu año vence en 5 días', cierra: null })
    expect(ver({ ...x, pagado_hasta: DE_HOY_A(1) })?.titulo).toBe('Tu año vence mañana')
  })
  it('el rojo es sólo para lo que no se pagó, y no se cierra', () => {
    expect(ver({ ...MES, estado: 'pago_pendiente', tope_para_pagar: DE_HOY_A(5) })).toMatchObject({ forma: 'problema', texto: 'Tenés hasta el domingo 27 para pagarlo y que tu cuenta no se pause.', cierra: null })
    expect(ver({ ...MES, estado: 'pago_pendiente', fundador_numero: 38, tope_para_pagar: DE_HOY_A(5) })?.texto).toMatch(/conservar tu lugar de fundador/)
    expect(ver({ estado: 'exenta' })).toBeNull()
  })
  it('una transferencia rechazada va primero, pero no se arrastra', () => {
    const x = { prueba_hasta: DE_HOY_A(5) }
    expect(ver(x, { estado: 'rechazada', resuelta_at: DE_HOY_A(-1) })?.titulo).toBe('No pudimos confirmar tu transferencia')
    // Pagó temprano, con la prueba recién empezada: también se tiene que enterar.
    expect(ver({ prueba_hasta: DE_HOY_A(20) }, { estado: 'rechazada', resuelta_at: DE_HOY_A(-1) })?.abre).toBe('transferencia')
    expect(ver(x, { estado: 'rechazada', resuelta_at: DE_HOY_A(-300) })?.forma).toBe('invitacion')
    expect(ver({ ...MES, pagado_hasta: DE_HOY_A(20) }, { estado: 'rechazada', resuelta_at: DE_HOY_A(-1) })).toBeNull()
  })
  it('nunca habla de plata: eso va en la pantalla de Plan', () => {
    const casos: Partial<MiPlan>[] = [
      { prueba_hasta: DE_HOY_A(5) }, { prueba_hasta: DE_HOY_A(2) }, { prueba_hasta: DE_HOY_A(2), mp_estado: 'authorized' }, { ...MES, pagado_hasta: DE_HOY_A(3) },
      { ...MES, mp_estado: 'cancelled', pagado_hasta: DE_HOY_A(5) }, { estado: 'por_vencer', plan: 'anual', pagado_hasta: DE_HOY_A(12) }, { estado: 'en_revision' },
      { ...MES, estado: 'pago_pendiente', tope_para_pagar: DE_HOY_A(5) }, { estado: 'pago_pendiente', plan: 'anual', tope_para_pagar: DE_HOY_A(5) },
    ]
    for (const c of casos) {
      const f = ver(c)!
      expect(`${f.titulo} ${f.texto} ${f.boton ?? ''}`).not.toMatch(/\$|USD|\d{3}/)
    }
  })
  it('al invitado sólo si hay riesgo, y sin botón de pagar', () => {
    expect(franjaDelInvitado('pago_pendiente')?.boton).toBeNull()
    expect(franjaDelInvitado('prueba')).toBeNull()
    expect(franjaDelInvitado(undefined)).toBeNull()
  })
  it('fuera del Inicio, sólo lo que no puede esperar', () => {
    expect(vaEnTodasLasPantallas(ver({ prueba_hasta: DE_HOY_A(5) })!)).toBe(false)
    expect(vaEnTodasLasPantallas(ver({ prueba_hasta: DE_HOY_A(2) })!)).toBe(true)
  })
  it('«Ahora no» vuelve mañana; el aviso del cobro, recién el mes que viene', () => {
    const manana = new Date(AHORA.getTime() + 86_400_000)
    const invita = ver({ prueba_hasta: DE_HOY_A(6) })!
    expect(claveDeCierre(invita, 'e', manana)).not.toBe(claveDeCierre(invita, 'e', AHORA))
    const cobro = ver({ ...MES, pagado_hasta: DE_HOY_A(3) })!
    expect(claveDeCierre(cobro, 'e', manana)).toBe(claveDeCierre(cobro, 'e', AHORA))
  })
})

describe('queCambio, al volver de Mercado Pago', () => {
  const antes = { pagado_hasta: '2027-01-22', mp_estado: 'authorized', tarjeta_desde: '2026-12-01', fundador_numero: null } as const
  it('no dice «Listo» si volvió sin pagar', () => {
    expect(queCambio(antes, { ...antes })).toBe('nada')
    expect(queCambio(null, antes)).toBe('nada')
  })
  it('distingue el pago de dejar la tarjeta', () => {
    expect(queCambio(antes, { ...antes, pagado_hasta: '2028-01-22' })).toBe('pago')
    expect(queCambio({ pagado_hasta: null, mp_estado: null, tarjeta_desde: null, fundador_numero: null }, { pagado_hasta: null, mp_estado: 'authorized', tarjeta_desde: '2026-12-22', fundador_numero: null })).toBe('tarjeta')
    // La cambió: el estado es el mismo, la fecha no.
    expect(queCambio(antes, { ...antes, tarjeta_desde: '2026-12-22' })).toBe('tarjeta')
  })
})
