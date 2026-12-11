import { describe, expect, it } from 'vitest'
import type { MovimientoConDetalle } from '@/features/analitica/api'
import { buscarRepetido, cuandoSeAnoto, textoRepetido } from './repetido'

const mov = (x: Partial<MovimientoConDetalle>): MovimientoConDetalle =>
  ({
    id: crypto.randomUUID(),
    tipo: 'gasto',
    estado: 'liquidado',
    monto: 5555,
    categoria_id: 'combustible',
    campo_id: 'don-gilberto',
    fecha_devengo: '2026-12-07',
    created_at: '2026-12-07T20:15:00Z',
    descripcion: null,
    categoria: { nombre: 'Combustible', grupo: 'Gastos' },
    campo: { nombre: 'Don Gilberto' },
    potrero: null,
    ...x,
  }) as MovimientoConDetalle

const nuevo = { tipo: 'gasto' as const, monto: 5555, categoriaId: 'combustible', fecha: '2026-12-07' }

describe('aviso de repetido en Anotar plata (PLA-03)', () => {
  it('encuentra el gasto igual anotado el mismo día (el caso de la auditoría)', () => {
    const ya = mov({})
    expect(buscarRepetido([ya], nuevo)?.id).toBe(ya.id)
  })

  it('mira hasta 7 días antes, como el bot, y no después', () => {
    expect(buscarRepetido([mov({ fecha_devengo: '2026-11-30' })], nuevo)).not.toBeNull()
    expect(buscarRepetido([mov({ fecha_devengo: '2026-11-29' })], nuevo)).toBeNull()
    expect(buscarRepetido([mov({ fecha_devengo: '2026-12-08' })], nuevo)).toBeNull()
  })

  it('no avisa si cambia el monto, la categoría o si uno salió y el otro entró', () => {
    expect(buscarRepetido([mov({ monto: 5556 })], nuevo)).toBeNull()
    expect(buscarRepetido([mov({ categoria_id: 'comida' })], nuevo)).toBeNull()
    expect(buscarRepetido([mov({ tipo: 'ingreso' })], nuevo)).toBeNull()
  })

  it('lo anulado no cuenta', () => {
    expect(buscarRepetido([mov({ estado: 'anulado' })], nuevo)).toBeNull()
  })

  it('el monto que viene de la base como texto también se compara', () => {
    expect(buscarRepetido([mov({ monto: '5555.00' as unknown as number })], nuevo)).not.toBeNull()
  })

  it('con varios iguales, avisa del último que se anotó', () => {
    const viejo = mov({ created_at: '2026-12-05T12:00:00Z' })
    const ultimo = mov({ created_at: '2026-12-07T21:00:00Z' })
    expect(buscarRepetido([viejo, ultimo], nuevo)?.id).toBe(ultimo.id)
  })

  it('sin monto o sin categoría no busca', () => {
    expect(buscarRepetido([mov({})], { ...nuevo, monto: 0 })).toBeNull()
    expect(buscarRepetido([mov({})], { ...nuevo, categoriaId: '' })).toBeNull()
  })

  it('dice cuándo se anotó, en hora del teléfono', () => {
    const ahora = new Date('2026-12-07T22:00:00Z') // 19:00 en Buenos Aires
    expect(cuandoSeAnoto('2026-12-07T20:15:00Z', ahora)).toBe('hoy a las 17:15')
    expect(cuandoSeAnoto('2026-12-06T12:02:00Z', ahora)).toBe('ayer a las 9:02')
    expect(cuandoSeAnoto('2026-12-03T12:00:00Z', ahora)).toBe('el 3/12')
  })

  it('el aviso dice qué hay anotado y cómo seguir', () => {
    const texto = textoRepetido(mov({ descripcion: 'QA dup' }), new Date('2026-12-07T22:00:00Z'))
    expect(texto).toBe('Ya hay uno igual, anotado hoy a las 17:15: $5.555 en Combustible, Don Gilberto («QA dup»). Si es otro, tocá de nuevo para anotarlo.')
  })
})
