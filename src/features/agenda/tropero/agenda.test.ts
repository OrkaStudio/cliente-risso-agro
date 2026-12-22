import { describe, expect, it } from 'vitest'
import type { Vencimiento } from '@/features/agenda/api'
import { ademasDePesos, montoDeLoQueViene, sinContrato, sumaPactada, gastosSinPesos, cheques, contratoHasta, cuandoVence,  enLoPactado, montoConSigno, pactadoDe, proximos30, semanasDelMes, semanasHastaElUltimo, semanasQueVienen, tituloDe } from './agenda'
import type { Tarea } from '@/features/tareas/tareas'

const v = (x: Partial<Vencimiento>): Vencimiento => ({
  id: crypto.randomUUID(),
  tipo: 'gasto',
  estado: 'pendiente',
  monto: 100,
  fechaVencimiento: '2026-11-10',
  fechaCobroPago: null,
  medio: null,
  esEcheq: false,
  chequeNumero: null,
  chequeBanco: null,
  contraparte: null,
  descripcion: null,
  categoria: null,
  campoId: null,
  campo: null,
  serieId: null,
  conComprobante: false,
  createdBy: null,
  canal: 'app',
  createdAt: null,
  nuevo: false,
  ...x,
})
const HOY = '2026-11-05' // jueves

describe('Agenda', () => {
  it('los próximos 30 días cuentan lo vencido y no lo que ya se pagó', () => {
    const r = proximos30(
      [v({ tipo: 'ingreso', monto: 1000, fechaVencimiento: '2026-11-20' }), v({ monto: 300, fechaVencimiento: '2026-10-01' }), v({ monto: 50, fechaVencimiento: '2027-01-01' }), v({ estado: 'liquidado', fechaCobroPago: '2026-11-04' })],
      HOY,
    )
    expect(r).toEqual({ cobra: 1000, paga: 300, queda: 700, vencidas: 1 })
  })

  it('cuándo vence, dicho como se dice', () => {
    expect(cuandoVence('2026-11-03', HOY).texto).toBe('Venció hace 2 días')
    expect(cuandoVence('2026-11-05', HOY).texto).toBe('Vence hoy')
    expect(cuandoVence('2026-11-14', HOY)).toEqual({ texto: 'En 9 días', tono: 'bien' })
  })

  it('el título sin la cuota ni la estimación', () => {
    expect(tituloDe(v({ descripcion: 'Cubiertas (cuota 2/6)' }))).toBe('Cubiertas')
    expect(tituloDe(v({ descripcion: 'echeq venta terneros' }))).toBe('eCheq venta terneros')
    expect(tituloDe(v({ descripcion: 'Alquiler La Loma · 1.552 kg de novillo/mes · est. a $3.937' }))).toBe('Alquiler La Loma')
    expect(pactadoDe(v({ descripcion: 'Alquiler La Loma · 1.552 kg de novillo/mes · est. a $3.937' }))).toBe('1.552 kg de novillo/mes')
    // Sin monto se ve lo pactado, nunca un monto calculado (Lau, 21/12).
    const nuevo = 'Alquiler La Loma · 4.200 kg de novillo (60/ha por semestre) · hasta 31/12/2028 (cuota 1/4)'
    expect(enLoPactado(v({ monto: 0, descripcion: nuevo }))).toBe('4.200 kg')
    expect(contratoHasta(v({ descripcion: nuevo }))).toBe('31/12/2028')
    expect(montoConSigno(v({ monto: 0, descripcion: nuevo }), String)).toBe('−4.200 kg')
    expect(enLoPactado(v({ monto: 0, descripcion: 'Alquiler La Loma · US$ 5.000 · hasta 31/12/2028' }))).toBe('US$ 5.000')
    expect(montoConSigno(v({ monto: 0, descripcion: 'Otra cosa' }), String)).toBe('')
    // Con monto (pactado en pesos, o ya pagado) se muestra el monto.
    expect(enLoPactado(v({ monto: 600_000, descripcion: 'Alquiler La Loma · $ 600.000 · hasta 31/12/2028' }))).toBeNull()
    expect(enLoPactado(v({ estado: 'liquidado', monto: 280_000, fechaCobroPago: '2026-12-21', descripcion: nuevo }))).toBeNull()
    expect(ademasDePesos([v({ monto: 0, descripcion: nuevo }), v({ monto: 0, descripcion: nuevo }), v({ monto: 5 })])).toBe('8.400 kg de novillo')
    expect(ademasDePesos([v({ monto: 0, descripcion: 'Alquiler X · US$ 5.000 · hasta 31/12/2028' }), v({ monto: 0, descripcion: 'Alquiler Y · 70,5 qq de soja · hasta 31/12/2028' })])).toBe('US$ 5.000 y 70,5 qq de soja')
    expect(ademasDePesos([v({ monto: 5 })])).toBeNull()
  })
  it('lo vencido sin pesos falta en los gastos; lo de hoy, lo pagado, lo que tiene monto y lo de otro campo, no', () => {
    const d = 'Alquiler La Loma · 70 kg de novillo · hasta 31/12/2028'
    const x = (id: string, o: Parameters<typeof v>[0] = {}) => v({ id, monto: 0, descripcion: d, tipo: 'gasto', estado: 'pendiente', campoId: 'c1', fechaVencimiento: '2026-12-01', ...o })
    const items = [x('b'), x('a', { fechaVencimiento: '2026-11-01' }), x('hoy', { fechaVencimiento: '2026-12-21' }), x('monto', { monto: 9 }), x('pago', { estado: 'liquidado' }), x('otro', { campoId: 'c2' })]
    expect(gastosSinPesos(items, '2026-12-21', 'c1').map((i) => i.id)).toEqual(['a', 'b'])
    expect(gastosSinPesos(items, '2026-12-21').map((i) => i.id)).toEqual(['a', 'b', 'otro'])
  })

  it('los cheques: en cartera, por debitar y los cerrados recientes al final', () => {
    const r = cheques([v({ medio: 'cheque', tipo: 'ingreso', monto: 900 }), v({ medio: 'cheque', monto: 400 }), v({ medio: 'cheque', tipo: 'ingreso', estado: 'liquidado', fechaCobroPago: '2026-10-20' }), v({ medio: 'cheque', estado: 'liquidado', fechaCobroPago: '2026-01-01' }), v({ medio: 'transferencia' })], HOY)
    expect(r.lista.map((c) => c.estado)).toEqual(['En cartera', 'Por debitar', 'Cobrado'])
    expect([r.enCartera, r.emitidos]).toEqual([900, 400])
  })

  it('las semanas del calendario arrancan el lunes y completan el mes', () => {
    const s = semanasDelMes('2026-11')
    expect(s[0]![0]).toBe('2026-10-26')
    expect(s.at(-1)!.at(-1)).toBe('2026-12-06')
    expect(s.every((x) => x.length === 7)).toBe(true)
  })
})

describe('Agenda · el calendario', () => {
  it('cada día: entra, sale, si quedó algo atrasado y si está todo pagado; lo atrasado primero', async () => {
    const { porDia } = await import('./agenda')
    const d = porDia(
      [
        v({ fechaVencimiento: '2026-11-03', monto: 50 }),
        v({ estado: 'liquidado', fechaVencimiento: '2026-11-03', fechaCobroPago: '2026-11-03', monto: 500 }),
        v({ tipo: 'ingreso', fechaVencimiento: '2026-11-14', monto: 900 }),
        v({ estado: 'liquidado', fechaCobroPago: '2026-11-02', monto: 70 }),
      ],
      HOY,
    )
    expect(d.get('2026-11-03')).toMatchObject({ sale: 550, vencido: true, todoPagado: false })
    expect(d.get('2026-11-03')!.items[0]!.monto).toBe(50)
    expect(d.get('2026-11-02')).toMatchObject({ todoPagado: true, vencido: false })
  })
})

describe('Agenda · por semana', () => {
  it('semanas de lunes a domingo desde la de hoy; lo vencido de antes no entra; lo pagado esta semana sí', async () => {
    const { semanasQueVienen, cuotaDe } = await import('./agenda')
    const s = semanasQueVienen(
      [
        v({ fechaVencimiento: '2026-11-03', monto: 1 }), // vencido: se pregunta aparte
        v({ estado: 'liquidado', fechaCobroPago: '2026-11-04', monto: 2 }), // pagado esta semana
        v({ fechaVencimiento: '2026-11-07', monto: 300 }),
        v({ tipo: 'ingreso', fechaVencimiento: '2026-11-14', monto: 900 }),
        v({ fechaVencimiento: '2026-11-30', monto: 50 }),
      ],
      HOY,
      5,
    )
    expect(s.map((x) => [x.desde, x.titulo, x.items.length, x.sale, x.entra])).toEqual([
      ['2026-11-02', 'Esta semana', 2, 300, 0],
      ['2026-11-09', 'La semana que viene', 1, 0, 900],
      ['2026-11-16', 'Del 16 al 22 de noviembre', 0, 0, 0],
      ['2026-11-23', 'Del 23 al 29 de noviembre', 0, 0, 0],
      ['2026-11-30', 'Del 30 de nov al 6 de dic', 1, 50, 0],
    ])
    expect(cuotaDe(v({ descripcion: 'Camioneta (cuota 4/12)' }))).toBe('Cuota 4 de 12')
  })
})

describe('Agenda · los cheques que suma el resumen se ven en la lista (AGE-03)', () => {
  it('el resumen no suma los vencidos: los cuenta aparte', () => {
    const r = cheques(
      [
        v({ medio: 'cheque', monto: 400, fechaVencimiento: '2026-11-20' }),
        v({ medio: 'cheque', monto: 7000, fechaVencimiento: '2026-10-01' }), // vencido sin marcar
        v({ medio: 'cheque', tipo: 'ingreso', monto: 900, fechaVencimiento: '2026-11-05' }), // vence hoy: cuenta
        v({ medio: 'cheque', tipo: 'ingreso', monto: 50, fechaVencimiento: '2026-11-04' }), // venció ayer
      ],
      HOY,
    )
    expect([r.enCartera, r.emitidos, r.vencidos]).toEqual([900, 400, 2])
  })

  it('con el filtro Cheques las semanas llegan hasta el último cheque y suman lo mismo que el resumen', async () => {
    const { semanasQueVienen, semanasHastaElUltimo } = await import('./agenda')
    const items = [
      v({ medio: 'cheque', monto: 1_000_000, fechaVencimiento: '2026-11-07' }),
      v({ medio: 'cheque', monto: 44_400_000, fechaVencimiento: '2027-03-15' }), // a 4 meses: antes no se veía
      v({ medio: 'cheque', tipo: 'ingreso', monto: 2_000_000, fechaVencimiento: '2027-01-10' }),
      v({ medio: 'cheque', monto: 9_999, fechaVencimiento: '2026-10-20' }), // vencido: ni en la lista ni en el resumen
    ]
    const n = semanasHastaElUltimo(items, HOY)
    const s = semanasQueVienen(items, HOY, Math.max(5, n))
    expect(s.at(-1)!.desde <= '2027-03-15' && '2027-03-15' <= s.at(-1)!.hasta).toBe(true)
    const r = cheques(items, HOY)
    expect(s.reduce((t, x) => t + x.sale, 0)).toBe(r.emitidos)
    expect(s.reduce((t, x) => t + x.entra, 0)).toBe(r.enCartera)
    expect(r.emitidos).toBe(45_400_000)
  })

  it('sin pendientes a futuro alcanza con la semana de hoy', async () => {
    const { semanasHastaElUltimo } = await import('./agenda')
    expect(semanasHastaElUltimo([], HOY)).toBe(1)
    expect(semanasHastaElUltimo([v({ fechaVencimiento: '2026-11-09' })], HOY)).toBe(2)
    expect(semanasHastaElUltimo([v({ fechaVencimiento: '2026-11-08' })], HOY)).toBe(1)
  })
})

describe('Agenda · cheques y tareas en la misma lista (AGE-03 con las tareas del 10/12)', () => {
  const tarea = (x: Partial<Tarea>): Tarea => ({
    id: crypto.randomUUID(),
    descripcion: 'Vacunar la recría',
    vence: HOY,
    estado: 'pendiente',
    campoId: 'c1',
    campo: 'La Porteña',
    potreroId: null,
    potrero: null,
    responsableId: 'juan',
    createdBy: 'dueno',
    completadaAt: null,
    version: 1,
    ...x,
  })

  it('las tareas se ven junto a los cheques y no cambian lo que suma la lista ni el resumen', () => {
    const items = [
      v({ medio: 'cheque', monto: 1_000_000, fechaVencimiento: '2026-11-07' }),
      v({ medio: 'cheque', monto: 44_400_000, fechaVencimiento: '2027-03-15' }),
      v({ medio: 'cheque', tipo: 'ingreso', monto: 2_000_000, fechaVencimiento: '2027-01-10' }),
    ]
    const tareas = [tarea({ vence: '2026-11-07' }), tarea({ vence: '2026-11-03' }), tarea({ vence: '2027-03-15' })]
    const n = Math.max(5, semanasHastaElUltimo(items, HOY))
    const conTareas = semanasQueVienen(items, HOY, n, tareas)
    const sinTareas = semanasQueVienen(items, HOY, n)
    const cosas = conTareas.flatMap((s) => s.cosas)
    // Los tres cheques siguen en la lista, y las tres tareas también (la atrasada, en la semana de hoy).
    expect(cosas.filter((x) => x.tipo === 'plata')).toHaveLength(3)
    expect(cosas.filter((x) => x.tipo === 'tarea')).toHaveLength(3)
    expect(conTareas[0]!.cosas.map((x) => x.tipo)).toEqual(['tarea', 'tarea', 'plata'])
    // Las tareas no son plata: los totales son los mismos con o sin ellas, e iguales al resumen.
    const r = cheques(items, HOY)
    expect(conTareas.map((s) => [s.sale, s.entra])).toEqual(sinTareas.map((s) => [s.sale, s.entra]))
    expect(conTareas.reduce((t, x) => t + x.sale, 0)).toBe(r.emitidos)
    expect(conTareas.reduce((t, x) => t + x.entra, 0)).toBe(r.enCartera)
  })
})

describe('el alquiler en las listas', () => {
  const d = 'Alquiler La Loma · 70 kg de novillo · hasta 31/12/2028 (cuota 1/4)'
  it('en «Lo que viene» va en kilos y con el signo, nunca $0; el título, sin el contrato', () => {
    expect(montoDeLoQueViene({ tipo: 'gasto', monto: 0, descripcion: d }, String)).toBe('−70 kg')
    expect(montoDeLoQueViene({ tipo: 'gasto', monto: 900, descripcion: d }, String)).toBe('-900')
    expect(sinContrato(d)).toBe('Alquiler La Loma (cuota 1/4)')
    expect(sinContrato('Factura · del vete')).toBe('Factura · del vete')
  })
  it('varias unidades se leen «a, b y c»', () => {
    expect(sumaPactada([{ descripcion: d }, { descripcion: 'x · US$ 60 · y' }, { descripcion: 'x · 15 qq de maíz (60 por año) · y' }])).toBe('70 kg de novillo, US$ 60 y 15 qq de maíz')
  })
})
