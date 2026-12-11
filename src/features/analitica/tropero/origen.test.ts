import { describe, expect, it } from 'vitest'
import type { MovimientoConDetalle } from '@/features/analitica/api'
import { fmtCompact, gastosPorCategoria, porActividad, porCampo } from '@/features/analitica/compute'
import { delPeriodo, mesAMes, resumenPeriodo, periodos } from './plata'
import { firmado, origenes, recientes, totalDe } from './origen'

const mov = (x: Partial<MovimientoConDetalle>): MovimientoConDetalle =>
  ({
    id: crypto.randomUUID(),
    tipo: 'gasto',
    estado: 'liquidado',
    monto: 100,
    fecha_devengo: '2026-10-01',
    fecha_cobro_pago: '2026-10-01',
    campo_id: 'c1',
    actividad: null,
    categoria: null,
    campo: { nombre: 'La Esperanza' },
    potrero: null,
    ...x,
  }) as MovimientoConDetalle

const HOY = '2026-12-07'
const MOVS = [
  mov({ tipo: 'ingreso', monto: 9000, fecha_cobro_pago: '2026-11-14', categoria: { nombre: 'Venta de hacienda', grupo: 'ingresos' }, campo_id: 'c2', actividad: 'invernada' }),
  mov({ monto: 1200, fecha_cobro_pago: '2026-11-05', categoria: { nombre: 'Sueldos', grupo: 'gastos' }, actividad: 'estructura' }),
  mov({ monto: 300, fecha_cobro_pago: '2026-12-01', categoria: { nombre: 'Sanidad', grupo: 'gastos' }, actividad: 'cria' }),
  mov({ monto: 50, fecha_cobro_pago: '2026-12-02', categoria: null }),
  // Pendiente: no está en Plata (vive en la Agenda).
  mov({ monto: 7000, estado: 'pendiente', fecha_cobro_pago: null, categoria: { nombre: 'Sueldos', grupo: 'gastos' } }),
  // Fuera del período.
  mov({ monto: 400, fecha_cobro_pago: '2025-01-10', categoria: { nombre: 'Sueldos', grupo: 'gastos' } }),
]
const periodo = periodos(HOY)[0]!
const doce = delPeriodo(MOVS, periodo.desde, periodo.hasta)
const suma = (ms: MovimientoConDetalle[]) => ms.reduce((s, m) => s + firmado(m), 0)

describe('de dónde sale cada número de Plata (TASK-080)', () => {
  it('Entró, Salió y el resultado suman lo que dice arriba', () => {
    const r = resumenPeriodo(MOVS, periodo, [])
    expect(suma(origenes.entro(doce).movs)).toBe(r.entro)
    expect(-suma(origenes.salio(doce).movs)).toBe(r.salio)
    expect(suma(origenes.resultado(doce).movs)).toBe(r.resultado)
    expect(totalDe(origenes.salio(doce))).toBe(fmtCompact(r.salio))
  })

  it('cada rubro de «En qué se va» suma lo que dice su barra, también «Sin categoría»', () => {
    for (const g of gastosPorCategoria(doce, 'caja')) expect(-suma(origenes.categoria(doce, g.nombre).movs)).toBe(g.monto)
    expect(origenes.categoria(doce, 'Sin categoría').movs).toHaveLength(1)
  })

  it('cada campo y actividad de «Qué rinde» suma su resultado', () => {
    for (const c of porCampo(doce, 'caja')) expect(suma(origenes.campo(doce, c.campoId, c.nombre).movs)).toBe(c.resultado)
    for (const a of porActividad(doce, 'caja')) expect(suma(origenes.actividad(doce, a.actividad, '').movs)).toBe(a.resultado)
  })

  it('cada mes del gráfico suma lo que quedó, sin lo pendiente', () => {
    for (const m of mesAMes(MOVS, [], HOY).filter((x) => !x.futuro)) expect(suma(origenes.mes(MOVS, m.mes).movs)).toBe(m.entro - m.salio)
    expect(origenes.mes(MOVS, '2026-11').titulo).toBe('Noviembre 2026')
  })

  it('lo más nuevo arriba, y el total con signo sólo si mezcla entradas y salidas', () => {
    expect(origenes.resultado(doce).movs.map((m) => m.fecha_cobro_pago)).toEqual(['2026-12-02', '2026-12-01', '2026-11-14', '2026-11-05'])
    expect(totalDe(origenes.resultado(doce))).toBe(`+${fmtCompact(9000 - 1200 - 300 - 50)}`)
    expect(totalDe(origenes.entro(doce))).toBe(fmtCompact(9000))
  })

  it('la lista del celular (MOV-05): lo del período, lo más nuevo arriba y, el mismo día, lo último anotado primero', () => {
    const a = mov({ monto: 10, fecha_cobro_pago: '2026-12-05', created_at: '2026-12-05T10:00:00Z' })
    const b = mov({ monto: 999, fecha_cobro_pago: '2026-12-05', created_at: '2026-12-05T15:00:00Z' })
    const lista = recientes([...doce, a, b])
    expect(lista[0]).toBe(b)
    expect(lista[1]).toBe(a)
    expect(lista.map((m) => m.fecha_cobro_pago).slice(2)).toEqual(['2026-12-02', '2026-12-01', '2026-11-14', '2026-11-05'])
    // Lo pendiente no está (vive en la Agenda), igual que en los números de arriba.
    expect(recientes(doce).some((m) => m.estado === 'pendiente')).toBe(false)
  })
})
