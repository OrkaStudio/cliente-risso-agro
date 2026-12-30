import { describe, expect, it } from 'vitest'
import { estadoDeCuenta, fundadorHasta, ahorroAlPasarAlAnio, ahorroPorFundador, desgloseDelAhorro, cuantoFalta, cuentaAtras, descuentoFundador, diasHasta, dolares, momentoDelPlan, numeros, primerCobro } from './momento'

const AHORA = new Date('2026-12-22T12:00:00-03:00')
const base = { estado: 'prueba', plan: null, metodo: null, mp_estado: null, prueba_hasta: '2027-01-15T12:00:00-03:00', pagado_hasta: null } as const

describe('momentoDelPlan', () => {
  it('la prueba: sin apuro, últimos 7 días, y con la tarjeta puesta', () => {
    expect(momentoDelPlan(base, AHORA)).toBe('prueba')
    expect(momentoDelPlan({ ...base, prueba_hasta: '2026-12-29T12:00:00-03:00' }, AHORA)).toBe('ultimos_dias')
    expect(momentoDelPlan({ ...base, mp_estado: 'authorized' }, AHORA)).toBe('suscripto')
    // Abrió Mercado Pago y no terminó: no está suscripto.
    expect(momentoDelPlan({ ...base, mp_estado: 'pending' }, AHORA)).toBe('prueba')
  })
  it('al día: por mes, por año o habiendo dejado de pagar', () => {
    const mes = { ...base, estado: 'al_dia', plan: 'mensual', metodo: 'mp_auto', mp_estado: 'authorized' } as const
    expect(momentoDelPlan(mes, AHORA)).toBe('al_dia_mes')
    expect(momentoDelPlan({ ...mes, mp_estado: 'cancelled' }, AHORA)).toBe('dejo_de_pagar')
    // Pasó del mes al año: la suscripción vieja quedó cancelada y sigue siendo anual.
    expect(momentoDelPlan({ ...mes, plan: 'anual', metodo: 'manual', mp_estado: 'cancelled' }, AHORA)).toBe('al_dia_anio')
    // Terminó el año y puso la tarjeta para seguir por mes.
    const deAnioAMes = { ...mes, plan: 'anual', metodo: 'manual' } as const
    expect(momentoDelPlan({ ...deAnioAMes, pagado_hasta: '2027-03-01T12:00:00-03:00' }, AHORA)).toBe('al_dia_anio')
    expect(momentoDelPlan({ ...deAnioAMes, pagado_hasta: '2026-12-22T10:00:00-03:00' }, AHORA)).toBe('al_dia_mes')
  })
  it('sin pagar: al del mes no le salió el cobro, al del año se le venció', () => {
    expect(momentoDelPlan({ ...base, estado: 'pago_pendiente', plan: 'mensual', metodo: 'mp_auto', mp_estado: 'authorized' }, AHORA)).toBe('no_salio')
    expect(momentoDelPlan({ ...base, estado: 'pago_pendiente', plan: 'anual', metodo: 'manual' }, AHORA)).toBe('vencido')
  })
  it('las cuentas que no pagan', () => {
    expect(momentoDelPlan({ ...base, estado: 'exenta' }, AHORA)).toBe('sin_cargo')
    expect(momentoDelPlan({ ...base, estado: 'sin_fecha' }, AHORA)).toBe('sin_cargo')
  })
})

const FUNDADOR = { mensual: 25_350, mensual_usd: 15, mensual_lista: 33_800, mensual_lista_usd: 20, anual: 253_500, anual_usd: 150 }
const LISTA = { ...FUNDADOR, mensual: 33_800, mensual_usd: 20, anual: 338_000, anual_usd: 200 }

describe('numeros', () => {
  it('fundador por año: doce avos, dos meses gratis y el ahorro del año', () => {
    expect(numeros(FUNDADOR, 'anio')).toEqual({ porMes: 21_125, porMesLista: 33_800, usd: 12.5, usdLista: 20, total: 253_500, ahorroAnio: 152_100 })
  })
  it('fundador por mes: el ahorro también se dice por año', () => {
    expect(numeros(FUNDADOR, 'mes')).toEqual({ porMes: 25_350, porMesLista: 33_800, usd: 15, usdLista: 20, total: 25_350, ahorroAnio: 101_400 })
  })
  it('sin lugares: por mes no hay nada tachado ni ahorro; por año siguen los dos meses', () => {
    expect(numeros(LISTA, 'mes')).toMatchObject({ porMesLista: null, usdLista: null, ahorroAnio: null })
    expect(numeros(LISTA, 'anio').ahorroAnio).toBe(67_600)
    expect(descuentoFundador(LISTA)).toBeNull()
    expect(descuentoFundador(FUNDADOR)).toBe(25)
  })
  it('sin cotización del día no inventa pesos', () => {
    const n = numeros({ ...FUNDADOR, mensual: null, mensual_lista: null, anual: null }, 'anio')
    expect(n).toMatchObject({ porMes: null, total: null, ahorroAnio: null, usd: 12.5 })
    expect(ahorroAlPasarAlAnio({ ...FUNDADOR, anual: null })).toBeNull()
  })
  it('ser fundador ahorra contra lo que paga el resto por lo mismo: el año, contra el año', () => {
    expect(ahorroPorFundador({ ...FUNDADOR, anual_lista: 338_000 }, 'anio')).toBe(84_500)
    expect(ahorroPorFundador({ ...FUNDADOR, anual_lista: 338_000 }, 'mes')).toBe(101_400)
    expect(ahorroPorFundador({ ...LISTA, anual_lista: 338_000 }, 'anio')).toBeNull()
    // En el año se suman los dos meses que no paga; en el mes no hay regalo.
    expect(desgloseDelAhorro({ ...FUNDADOR, anual_lista: 338_000 }, 'anio')).toEqual({ total: 152_100, fundador: 84_500, regalo: 2 * 33_800 })
    expect(desgloseDelAhorro({ ...FUNDADOR, anual_lista: 338_000 }, 'mes')).toEqual({ total: 101_400, fundador: 101_400, regalo: 0 })
    expect(desgloseDelAhorro({ ...LISTA, anual_lista: 338_000 }, 'anio')).toBeNull()
  })
  it('pasar al año', () => {
    expect(ahorroAlPasarAlAnio(FUNDADOR)).toEqual({ doce: 304_200, anio: 253_500, ahorro: 50_700 })
  })
  it('dólares', () => {
    expect([dolares(12.5), dolares(15)]).toEqual(['12,50', '15'])
  })
})

describe('fechas, en hora de Argentina', () => {
  it('cuenta días de almanaque, no de 24 horas', () => {
    // 23:30 del 22 en Argentina ya es 23 en UTC.
    const noche = new Date('2026-12-22T23:30:00-03:00')
    expect(diasHasta('2026-12-23T00:10:00-03:00', noche)).toBe(1)
    expect(cuantoFalta('2026-12-23T00:10:00-03:00', noche)).toBe('Es mañana')
    expect(cuantoFalta('2026-12-22T23:50:00-03:00', noche)).toBe('Es hoy')
    expect(cuantoFalta('2027-01-22T10:00:00-03:00', noche)).toBe('Faltan 31 días')
  })
  it('la cuenta atrás aparece recién en la última semana', () => {
    const t = AHORA.getTime()
    expect(cuentaAtras(new Date(t + 57 * 3_600_000 + 39 * 60_000 + 11_000).toISOString(), t)).toEqual([{ n: 2, u: 'días' }, { n: 9, u: 'horas' }, { n: 39, u: 'min' }, { n: 11, u: 'seg' }])
    expect(cuentaAtras(new Date(t + 3_600_000 + 5 * 60_000 + 11_000).toISOString(), t)).toEqual([{ n: 0, u: 'días' }, { n: 1, u: 'hora' }, { n: 5, u: 'min' }, { n: 11, u: 'seg' }])
    expect(cuentaAtras(new Date(t + 8 * 86_400_000).toISOString(), t)).toBeNull()
    expect(cuentaAtras(new Date(t - 1000).toISOString(), t)).toBeNull()
  })
})

describe('primerCobro', () => {
  const hoy = new Date('2026-12-28T12:00:00Z')
  const despues = '2026-12-30T12:00:00Z'
  it('por mes espera a que terminen los días gratis o pagos', () => {
    expect(primerCobro({ prueba_hasta: despues, pagado_hasta: null }, 'mes', hoy)).toBe(despues)
    expect(primerCobro({ prueba_hasta: '2026-11-01T00:00:00Z', pagado_hasta: despues }, 'mes', hoy)).toBe(despues)
  })
  it('sin días a favor, o por año, se cobra hoy', () => {
    expect(primerCobro({ prueba_hasta: '2026-12-20T00:00:00Z', pagado_hasta: null }, 'mes', hoy)).toBeNull()
    expect(primerCobro({ prueba_hasta: despues, pagado_hasta: null }, 'anio', hoy)).toBeNull()
  })
})

describe('fundadorHasta', () => {
  const p: Parameters<typeof fundadorHasta>[0] = { estado: 'pausada', tipo_precio: 'fundador', lugares_libres: 63, pagado_hasta: null, prueba_hasta: '2026-12-26T12:00:00-03:00' }
  const el = (iso: string) => new Date(iso)
  it('cinco días desde que terminó la prueba, o lo pago si pagó', () => {
    expect(fundadorHasta(p, el('2026-12-28T12:00:00-03:00'))).toBe('2026-12-31T15:00:00.000Z')
    expect(fundadorHasta({ ...p, pagado_hasta: '2026-12-27T12:00:00-03:00' }, el('2026-12-28T12:00:00-03:00'))).toBe('2027-01-01T15:00:00.000Z')
  })
  it('sin lugares, con precio de lista, pasado el plazo o sin pausa: no se ofrece', () => {
    const hoy = el('2026-12-28T12:00:00-03:00')
    expect(fundadorHasta({ ...p, lugares_libres: 0 }, hoy)).toBeNull()
    expect(fundadorHasta({ ...p, tipo_precio: 'lista' }, hoy)).toBeNull()
    expect(fundadorHasta({ ...p, estado: 'prueba' }, hoy)).toBeNull()
    expect(fundadorHasta(p, el('2026-12-31T13:00:00-03:00'))).toBeNull()
  })
})

describe('estadoDeCuenta', () => {
  const hoy = new Date('2026-12-28T12:00:00-03:00')
  const p: Parameters<typeof estadoDeCuenta>[0] = { estado: 'al_dia', plan: 'mensual', metodo: 'mp_auto', mp_estado: 'authorized', prueba_hasta: '2026-12-01T12:00:00-03:00', pagado_hasta: '2027-01-20T12:00:00-03:00', tope_para_pagar: null }
  const de = (x: Partial<typeof p>) => estadoDeCuenta({ ...p, ...x }, hoy)
  it('verde si anda, trigo si hay algo por hacer, rojo si está en pausa o por pausarse', () => {
    expect(de({})).toMatchObject({ tono: 'bien', titulo: 'Cuenta activa', texto: 'Plan mensual, se renueva el 20 de enero' })
    expect(de({ plan: 'anual', metodo: 'manual', mp_estado: null, pagado_hasta: '2027-12-20T12:00:00-03:00' }).texto).toBe('Pago hasta el 20 de diciembre de 2027')
    expect(de({ estado: 'prueba', plan: null, metodo: null, pagado_hasta: null, prueba_hasta: '2027-01-15T12:00:00-03:00' }).texto).toBe('Tu plan arranca el 15 de enero')
    expect(de({ mp_estado: 'cancelled', pagado_hasta: '2026-12-29T12:00:00-03:00' })).toMatchObject({ tono: 'atencion', titulo: 'Plan cancelado', texto: 'Se pausa mañana' })
    expect(de({ estado: 'pausada' })).toMatchObject({ tono: 'problema', titulo: 'Cuenta en pausa' })
    expect(de({ estado: 'pago_pendiente', tope_para_pagar: '2026-12-31T12:00:00-03:00' })).toMatchObject({ tono: 'problema', titulo: 'No pudimos cobrar tu plan', texto: 'Se pausa el jueves 31 si no pagás' })
    expect(de({ estado: 'pago_pendiente', tope_para_pagar: '2026-12-28T20:00:00-03:00' }).texto).toBe('Se pausa hoy si no pagás')
    expect(de({ estado: 'baja' }).titulo).toBe('Cuenta cancelada')
  })
})

describe('el que pasa del año al mes', () => {
  const p = { estado: 'al_dia', plan: 'anual', metodo: 'manual', prueba_hasta: null, pagado_hasta: '2027-01-02T12:00:00-03:00' } as const
  it('ya con la tarjeta, ve el próximo cobro y puede cancelar', () => {
    expect(momentoDelPlan({ ...p, mp_estado: 'authorized' }, AHORA)).toBe('al_dia_mes')
  })
  it('con el año recién pago, una suscripción que todavía se está cortando no lo cambia', () => {
    expect(momentoDelPlan({ ...p, mp_estado: 'authorized', pagado_hasta: '2027-12-02T12:00:00-03:00' }, AHORA)).toBe('al_dia_anio')
    expect(momentoDelPlan({ ...p, mp_estado: null }, AHORA)).toBe('al_dia_anio')
  })
})
