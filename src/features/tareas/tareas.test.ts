import { describe, expect, it } from 'vitest'
import type { Vencimiento } from '@/features/agenda/api'
import { porDia, semanasQueVienen } from '@/features/agenda/tropero/agenda'
import { cosasParaHoy } from '@/features/inicio/tropero/dia'
import { frasesDelDia } from '@/features/inicio/tropero/frase-del-dia'
import { cambioDeEstado, cuandoTarea, metaTarea, puedeMarcar, tareasParaAtender, type Tarea } from './tareas'

const HOY = '2026-12-10' // jueves
const tarea = (x: Partial<Tarea>): Tarea => ({
  id: crypto.randomUUID(),
  descripcion: 'Vacunar la recría',
  vence: HOY,
  estado: 'pendiente',
  campoId: 'c1',
  campo: 'La Porteña',
  potreroId: 'p1',
  potrero: '7B',
  responsableId: 'juan',
  createdBy: 'dueno',
  completadaAt: null,
  version: 1,
  ...x,
})
const nombreDe = (id: string) => (id === 'juan' ? 'Juan Pérez' : 'Daniel Risso')

describe('las palabras de una tarea', () => {
  it('cuándo: hoy, mañana, vencida o hecha', () => {
    expect(cuandoTarea(tarea({}), HOY)).toBe('Hoy')
    expect(cuandoTarea(tarea({ vence: '2026-12-11' }), HOY)).toBe('Mañana')
    expect(cuandoTarea(tarea({ vence: '2026-12-14' }), HOY)).toBe('En 4 días')
    expect(cuandoTarea(tarea({ vence: '2026-12-09' }), HOY)).toBe('Venció ayer')
    expect(cuandoTarea(tarea({ vence: '2026-12-08' }), HOY)).toBe('Venció hace 2 días')
    expect(cuandoTarea(tarea({ vence: '2026-12-08', estado: 'completa' }), HOY)).toBe('Hecha')
  })

  it('la meta: cuándo, a cargo de quién (el nombre, nunca «Vos») y dónde', () => {
    expect(metaTarea(tarea({}), HOY, nombreDe)).toBe('Hoy · Juan · 7B')
    expect(metaTarea(tarea({ vence: '2026-12-08', potrero: null, potreroId: null }), HOY, nombreDe)).toBe('Venció hace 2 días · Juan · La Porteña')
    expect(metaTarea(tarea({ responsableId: 'yo', potrero: null, campo: null }), HOY, nombreDe)).toBe('Hoy · Daniel')
  })
})

describe('quién la ve y quién la marca', () => {
  it('marca quien carga en Campos o la persona responsable (como la RLS)', () => {
    expect(puedeMarcar(tarea({}), 'juan', false)).toBe(true)
    expect(puedeMarcar(tarea({}), 'otro', true)).toBe(true)
    expect(puedeMarcar(tarea({}), 'otro', false)).toBe(false)
    // Quien la pidió también la cierra (Lau, 10/12).
    expect(puedeMarcar(tarea({ createdBy: 'fran' }), 'fran', false)).toBe(true)
    expect(puedeMarcar(tarea({}), null, false)).toBe(false)
  })

  it('para atender: abiertas de hoy o vencidas, de quien mira; el dueño ve todas; las más atrasadas primero', () => {
    const ts = [
      tarea({ id: 'hoy-juan' }),
      tarea({ id: 'vencida-juan', vence: '2026-12-07' }),
      tarea({ id: 'manana-juan', vence: '2026-12-11' }),
      tarea({ id: 'hoy-otro', responsableId: 'pedro' }),
      tarea({ id: 'hecha-juan', estado: 'completa', completadaAt: '2026-12-10T10:00:00Z' }),
      tarea({ id: 'aceptada-juan', estado: 'aceptada', vence: '2026-12-09' }),
    ]
    expect(tareasParaAtender(ts, HOY, 'juan', false).map((t) => t.id)).toEqual(['vencida-juan', 'aceptada-juan', 'hoy-juan'])
    expect(tareasParaAtender(ts, HOY, 'dueno', true).map((t) => t.id)).toEqual(['vencida-juan', 'aceptada-juan', 'hoy-juan', 'hoy-otro'])
    expect(tareasParaAtender(ts, HOY, null, false)).toEqual([])
  })

  it('«Listo» y Deshacer: versión +1 y completada_at sólo si queda hecha', () => {
    expect(cambioDeEstado({ version: 3 }, 'completa', '2026-12-10T15:00:00Z')).toEqual({ estado: 'completa', completada_at: '2026-12-10T15:00:00Z', version: 4 })
    expect(cambioDeEstado({ version: 4 }, 'pendiente', '2026-12-10T15:01:00Z')).toEqual({ estado: 'pendiente', completada_at: null, version: 5 })
  })
})

describe('en el Inicio', () => {
  it('van por urgencia: antes de la plata vencida (casi siempre ya pagada), la vencida y después la de hoy', () => {
    const venc = { id: 'v1', descripcion: 'Alquiler', tipo: 'gasto', monto: 100, fechaVencimiento: '2026-12-01', diasParaVencer: -9, campoId: 'c1' } as const
    const cosas = cosasParaHoy([], [venc], [], 60, tareasParaAtender([tarea({ id: 'a' }), tarea({ id: 'b', vence: '2026-12-08' })], HOY, 'juan', false), HOY)
    expect(cosas.map((c) => c.key)).toEqual(['t-b', 't-a', 'v-v1'])
    expect(cosas[0]!.tono).toBe('problema')
    expect(cosas[1]!.tono).toBe('atencion')
  })

  it('la bienvenida las cuenta en el renglón de su campo', () => {
    const ts = [tarea({}), tarea({}), tarea({ vence: '2026-12-08' })]
    const cosas = cosasParaHoy([], [], [], 60, ts, HOY)
    const r = frasesDelDia({ cosas, cargas: [], campos: [{ id: 'c1', nombre: 'La Porteña', letra: 'A', color: '#000' }], nombreDe })
    expect(r.map((x) => [x.titulo, x.partes.map((p) => p.texto)])).toEqual([['La Porteña', ['una tarea vencida', '2 tareas para hoy']]])
    expect(r[0]!.urgente).toBe(true)
  })
})

describe('en la Agenda', () => {
  const pago = { id: 'p', tipo: 'gasto', estado: 'pendiente', monto: 500, fechaVencimiento: HOY, fechaCobroPago: null } as unknown as Vencimiento

  it('caen el día que vencen y no suman a la plata', () => {
    const d = porDia([pago], HOY, [tarea({ id: 't1' }), tarea({ id: 't2', vence: '2026-12-12' })])
    expect(d.get(HOY)!.sale).toBe(500)
    expect(d.get(HOY)!.items).toHaveLength(1)
    expect(d.get(HOY)!.cosas.map((x) => x.tipo)).toEqual(['tarea', 'plata'])
    const otro = d.get('2026-12-12')!
    expect([otro.sale, otro.entra, otro.items.length, otro.cosas.length]).toEqual([0, 0, 0, 1])
    expect(otro.todoPagado).toBe(true)
  })

  it('por semana: la atrasada va en la de hoy, las demás en la suya; los montos siguen siendo de la plata', () => {
    const s = semanasQueVienen([pago], HOY, 2, [tarea({ id: 'vieja', vence: '2026-11-30' }), tarea({ id: 'prox', vence: '2026-12-16' })])
    expect(s[0]!.cosas.map((x) => (x.tipo === 'tarea' ? x.t.id : 'pago'))).toEqual(['vieja', 'pago'])
    expect(semanasQueVienen([pago], HOY, 1, [tarea({ id: 'hoy' })])[0]!.cosas.map((x) => x.tipo)).toEqual(['tarea', 'plata'])
    expect(s[0]!.sale).toBe(500)
    expect(s[1]!.cosas.map((x) => (x.tipo === 'tarea' ? x.t.id : 'pago'))).toEqual(['prox'])
    expect(s[1]!.sale).toBe(0)
  })
})
