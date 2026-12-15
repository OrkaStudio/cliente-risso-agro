import { describe, expect, it } from 'vitest'
import type { MovimientoConDetalle, Pendiente } from '@/features/analitica/api'
import { aCsv, avisosParaMejorar, campanas, coincide, comparacionCorta, dondeCoincide, contraDe, delPeriodoTexto, mesAMes, periodoEntre, periodos, dolarDel, enRango, rangoDePeriodo, mesMasApretado, proximos, textoRango, ultimoAnio, type DolarDia } from './plata'

const mov = (x: Partial<MovimientoConDetalle>): MovimientoConDetalle =>
  ({
    id: crypto.randomUUID(),
    tipo: 'gasto',
    estado: 'liquidado',
    monto: 100,
    fecha_devengo: '2026-10-01',
    fecha_cobro_pago: '2026-10-01',
    categoria: null,
    campo: null,
    potrero: null,
    ...x,
  }) as MovimientoConDetalle
const pend = (x: Partial<Pendiente>): Pendiente => ({ id: crypto.randomUUID(), campoId: null, descripcion: '', tipo: 'gasto', monto: 100, fechaVencimiento: '2026-11-10', diasParaVencer: 0, ...x })

const SERIE: DolarDia[] = [
  { fecha: '2025-01-01', venta: 1000 },
  { fecha: '2026-01-01', venta: 1250 },
]

describe('el rango en palabras (24/11)', () => {
  it('dice siempre qué fechas se miran', () => {
    expect(textoRango('2025-11-25', '2026-11-24', '2026-11-24')).toBe('Del 25 nov 2025 a hoy')
    expect(textoRango('2025-07-01', '2026-06-30', '2026-11-24')).toBe('Del 1 jul 2025 al 30 jun 2026')
    expect(textoRango('2026-09-01', '2026-09-30', '2026-11-24')).toBe('Del 1 al 30 sep 2026')
    expect(textoRango('2026-02-01', '2026-09-30', '2026-11-24')).toBe('Del 1 feb al 30 sep 2026')
    const p = periodoEntre('2026-09-01', '2026-09-30', '2026-11-24')
    expect([p.antesDesde, p.antesHasta, p.enCurso]).toEqual(['2025-09-01', '2025-09-30', false])
    expect(contraDe(p)).toBe('que las mismas fechas del año anterior')
    expect(delPeriodoTexto(p)).toBe('del 1 al 30 sep 2026')
  })
})

describe('Plata', () => {
  it('el dólar de un día sin cotización es el último anterior', () => {
    expect(dolarDel('2025-06-15', SERIE)).toBe(1000)
    expect(dolarDel('2026-03-01', SERIE)).toBe(1250)
    expect(dolarDel('2024-01-01', SERIE)).toBeNull()
  })

  it('los últimos 12 meses, comparados en dólares con los 12 anteriores', () => {
    const a = ultimoAnio(
      [
        mov({ tipo: 'ingreso', monto: 2_500_000, fecha_cobro_pago: '2026-06-01' }), // US$2.000
        mov({ tipo: 'gasto', monto: 1_250_000, fecha_cobro_pago: '2026-07-01' }), // US$1.000
        mov({ tipo: 'ingreso', monto: 1_000_000, fecha_cobro_pago: '2025-06-01' }), // año anterior: US$1.000
        mov({ tipo: 'gasto', monto: 999_999, estado: 'pendiente', fecha_cobro_pago: null }),
      ],
      '2026-11-03',
      SERIE,
    )
    expect(a).toMatchObject({ entro: 2_500_000, salio: 1_250_000, resultado: 1_250_000 })
    expect(a.variacionUsd).toBeCloseTo(0, 5) // US$1.000 contra US$1.000
  })

  it('sin año anterior no hay comparación', () => {
    expect(ultimoAnio([mov({ fecha_cobro_pago: '2026-10-01' })], '2026-11-03', SERIE).variacionUsd).toBeNull()
  })

  it('el mes más apretado es el que más saca neto, y dice cuándo vuelve a entrar', () => {
    const a = mesMasApretado(
      [pend({ fechaVencimiento: '2026-11-10', monto: 500 }), pend({ fechaVencimiento: '2026-12-05', monto: 5750 }), pend({ tipo: 'ingreso', fechaVencimiento: '2027-01-04', monto: 9000 })],
      '2026-11-03',
    )
    expect(a).toEqual({ mes: '2026-12', sale: 5750, entra: 0, proximoIngreso: '2027-01-04' })
    expect(mesMasApretado([pend({ tipo: 'ingreso' })], '2026-11-03')).toBeNull()
  })

  it('lo vencido cuenta en el mes de hoy; lo próximo, en orden', () => {
    expect(mesMasApretado([pend({ fechaVencimiento: '2026-09-01' })], '2026-11-03')?.mes).toBe('2026-11')
    expect(proximos([pend({ fechaVencimiento: '2026-12-01' }), pend({ fechaVencimiento: '2026-11-05' }), pend({ fechaVencimiento: '2026-10-01' })], '2026-11-03').map((p) => p.fechaVencimiento)).toEqual(['2026-11-05', '2026-12-01'])
  })

  it('el rango y la búsqueda de la lista', () => {
    const m = mov({ fecha_cobro_pago: '2026-11-02', contraparte: 'Shell Deheza S.A.', cuit_contraparte: '30-50672834-1' })
    expect(enRango(m, 'mes', '2026-11-03')).toBe(true)
    expect(enRango(mov({ fecha_cobro_pago: '2026-10-30' }), 'mes', '2026-11-03')).toBe(false)
    // Lo pendiente no «salió» todavía.
    expect(enRango(mov({ estado: 'pendiente', fecha_cobro_pago: null, fecha_devengo: '2026-11-20' }), 'mes', '2026-11-03')).toBe(false)
    // Las campañas, como en Plata (julio a junio).
    expect(enRango(mov({ fecha_cobro_pago: '2026-07-01' }), 'campana', '2026-11-03')).toBe(true)
    expect(enRango(mov({ fecha_cobro_pago: '2026-06-30' }), 'campana', '2026-11-03')).toBe(false)
    expect(enRango(mov({ fecha_cobro_pago: '2026-06-30' }), 'pasada', '2026-11-03')).toBe(true)
    expect(enRango(mov({ fecha_cobro_pago: '2025-06-30' }), 'pasada', '2026-11-03')).toBe(false)
    expect(rangoDePeriodo(periodos('2026-11-03')[0]!)).toBe('12m')
    // Las fechas del calendario viajan a Movimientos y se filtran ahí (24/11).
    expect(rangoDePeriodo(periodoEntre('2026-09-01', '2026-09-30', '2026-11-03'))).toBe('fechas&desde=2026-09-01&hasta=2026-09-30')
    expect(enRango(mov({ fecha_cobro_pago: '2026-09-15' }), 'fechas', '2026-11-03', { desde: '2026-09-01', hasta: '2026-09-30' })).toBe(true)
    expect(enRango(mov({ fecha_cobro_pago: '2026-10-01' }), 'fechas', '2026-11-03', { desde: '2026-09-01', hasta: '2026-09-30' })).toBe(false)
    expect(coincide(m, 'shell')).toBe(true)
    expect(coincide(m, '50672834')).toBe(true)
    expect(coincide(m, 'ypf')).toBe(false)
  })

  it('la búsqueda trae sólo coincidencias reales y dice por dónde (PLA-11)', () => {
    const qa = mov({ descripcion: 'QA futuro', contraparte: null, cuit_contraparte: null })
    const gasoil = mov({ descripcion: 'GASOIL - 1 unidad', contraparte: 'Estación Iraqaín', cuit_contraparte: '30-71234567-9' })
    // «qa» arranca una palabra de «QA futuro»; en «Iraqaín» está en el medio: no cuenta.
    expect(coincide(qa, 'QA')).toBe(true)
    expect(coincide(gasoil, 'QA')).toBe(false)
    expect(coincide(gasoil, 'gasoil')).toBe(true)
    expect(coincide(gasoil, '1 unidad')).toBe(true)
    // Sin tildes ni mayúsculas, y cada palabra en cualquier lado de la fila.
    expect(coincide(gasoil, 'estacion')).toBe(true)
    expect(coincide(gasoil, 'gas estac')).toBe(true)
    // Lo que la fila no muestra, se dice: el proveedor o el CUIT.
    expect(dondeCoincide(gasoil, 'gasoil')).toBe('fila')
    expect(dondeCoincide(gasoil, 'estación')).toBe('proveedor')
    expect(dondeCoincide(gasoil, '71234567')).toBe('cuit')
    expect(dondeCoincide(gasoil, '30-71234567-9')).toBe('cuit')
    expect(dondeCoincide(gasoil, '   ')).toBe('fila')
  })

  it('el CSV para Excel: «;», coma decimal y el signo según entró o salió', () => {
    const csv = aCsv([mov({ descripcion: 'Gasoil; 50 l', monto: 1234.5 })])
    expect(csv.startsWith('﻿')).toBe(true)
    expect(csv).toContain('"Gasoil; 50 l"')
    expect(csv).toContain('-1234,5')
  })
  it('la comparación corta: la diferencia en dólares contra el mismo período de antes', () => {
    const base = { entro: 0, salio: 0, resultado: 0, variacionUsd: null }
    expect(comparacionCorta({ ...base, usd: 16_000, usdAntes: -9_000 })).toEqual({ sube: true, texto: 'US$ 25 mil más' })
    expect(comparacionCorta({ ...base, usd: 3_000, usdAntes: 10_000 })).toEqual({ sube: false, texto: 'US$ 7 mil menos' })
    expect(comparacionCorta({ ...base, usd: 1000, usdAntes: null })).toBeNull()
  })

  it('mes a mes: lo que pasó, y lo anotado que viene (lo vencido cae en este mes)', () => {
    const meses = mesAMes(
      [mov({ tipo: 'ingreso', monto: 500, fecha_cobro_pago: '2026-10-15' }), mov({ monto: 200, fecha_cobro_pago: '2025-10-15' })],
      [pend({ fechaVencimiento: '2026-10-20', monto: 70 }), pend({ tipo: 'ingreso', fechaVencimiento: '2027-02-01', monto: 900 })],
      '2026-11-03',
    )
    expect(meses).toHaveLength(18)
    expect(meses[0]).toMatchObject({ mes: '2025-12', futuro: false })
    expect(meses.find((m) => m.mes === '2026-10')).toMatchObject({ entro: 500, salio: 0 })
    expect(meses.find((m) => m.mes === '2026-11')).toMatchObject({ salio: 70, futuro: false })
    expect(meses.find((m) => m.mes === '2027-02')).toMatchObject({ entro: 900, futuro: true })
  })
  it('los períodos: 12 meses, la campaña en curso (julio a junio) y la pasada, cada uno con su año anterior', () => {
    const [doce, campana, pasada] = periodos('2026-11-03')
    expect(doce).toMatchObject({ desde: '2025-11-04', hasta: '2026-11-03' })
    expect(campana).toMatchObject({ nombre: 'Campaña 26/27', desde: '2026-07-01', antesDesde: '2025-07-01', antesHasta: '2025-11-03' })
    expect(pasada).toMatchObject({ nombre: 'Campaña 25/26', desde: '2025-07-01', hasta: '2026-06-30', antesDesde: '2024-07-01', antesHasta: '2025-06-30' })
    expect(periodos('2026-03-10')[1]!.nombre).toBe('Campaña 25/26')
  })

  it('campaña por campaña: la en curso hasta hoy y las anteriores enteras, en pesos y dólares', () => {
    const filas = campanas(
      [mov({ tipo: 'ingreso', monto: 2500, fecha_cobro_pago: '2026-08-01' }), mov({ monto: 1000, fecha_cobro_pago: '2025-08-01' })],
      '2026-11-03',
      SERIE,
    )
    expect(filas).toEqual([
      { nombre: '26/27', enCurso: true, entro: 2500, salio: 0, resultado: 2500, usd: 2 },
      { nombre: '25/26', enCurso: false, entro: 0, salio: 1000, resultado: -1000, usd: -1 },
    ])
  })

  it('para mejorar: el mes apretado en kilos de gordo, el gasto que subió en dólares y el campo que pierde', () => {
    const avisos = avisosParaMejorar({
      apretado: { mes: '2026-12', sale: 21_000_000, entra: 0, proximoIngreso: '2027-03-18' },
      gordo: 4000,
      gastosAhora: new Map([['Combustible', 13_800], ['Sueldos', 50_000]]),
      gastosAntes: new Map([['Combustible', 10_000], ['Sueldos', 49_000]]),
      campos: [{ campoId: 'c2', nombre: 'La Loma', resultado: -30_000_000, gastos: 30_000_000, ingresos: 0, hectareas: 500 }],
      periodo: periodos('2026-11-03')[0]!,
    })
    expect(avisos.map((a) => a.id)).toEqual(['apretado', 'subio', 'campo'])
    expect(avisos[0]!.detalle).toContain('unos 5.250 kg de gordo')
    expect(avisos[0]!.detalle).not.toMatch(/novillo/)
    expect(avisos[1]!.titulo).toBe('Subió 38 %')
    expect(avisos[1]!.tema).toBe('Combustible')
    expect(avisos[2]!.detalle).toContain('15 kg de gordo por ha')
    // Cada uno lleva a donde se resuelve: la Agenda en ese mes, y el campo elegido en la barra.
    expect(avisos[0]!.accion.a).toBe('/agenda?mes=2026-12')
    expect(avisos[2]!.accion.campoId).toBe('c2')
    expect(avisos[0]!.barras.map((b) => b.texto)).toEqual(['Entra', 'Sale'])
  })

  it('el campo que pierde poco no dice «0 kg de gordo por ha» (PLA-12)', () => {
    const campo = (resultado: number) =>
      avisosParaMejorar({
        apretado: null,
        gordo: 4000,
        gastosAhora: new Map(),
        gastosAntes: new Map(),
        campos: [{ campoId: 'c2', nombre: 'La Loma', resultado, gastos: -resultado, ingresos: 0, hectareas: 500 }],
        periodo: periodos('2026-12-11')[0]!,
      })[0]!.detalle
    // $ 1.000 por ha con el gordo a $ 4.000: no llega a un kilo, va sólo la plata.
    expect(campo(-500_000)).not.toMatch(/kg/)
    expect(campo(-500_000)).toMatch(/por hectárea\.$/)
    expect(campo(-2_000_000)).toContain('cerca de 1 kg de gordo por ha')
    expect(campo(-30_000_000)).toContain('unos 15 kg de gordo por ha')
  })
})
