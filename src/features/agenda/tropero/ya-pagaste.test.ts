import { describe, expect, it } from 'vitest'
import type { Vencimiento } from '@/features/agenda/api'
import { avisoDelOtro, avisoVencidos, queRevisarDe, textosRevisar, vencidosSinMarcar } from './ya-pagaste'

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
const HOY = '2026-12-11'

describe('vencidosSinMarcar (AGE-04)', () => {
  it('separa los pagos de los cobros, cada uno del más viejo al más nuevo', () => {
    const items = [
      v({ id: 'p2', fechaVencimiento: '2026-12-05' }),
      v({ id: 'c1', tipo: 'ingreso', fechaVencimiento: '2026-12-01' }),
      v({ id: 'p1', fechaVencimiento: '2026-11-20' }),
      v({ id: 'c2', tipo: 'ingreso', fechaVencimiento: '2026-12-09' }),
    ]
    const r = vencidosSinMarcar(items, HOY)
    expect(r.pagos.map((x) => x.id)).toEqual(['p1', 'p2'])
    expect(r.cobros.map((x) => x.id)).toEqual(['c1', 'c2'])
  })

  it('deja afuera lo que vence hoy o después, lo ya pagado y lo anulado', () => {
    const items = [
      v({ id: 'hoy', fechaVencimiento: HOY }),
      v({ id: 'futuro', fechaVencimiento: '2026-12-20' }),
      v({ id: 'liquidado', estado: 'liquidado', fechaVencimiento: '2026-12-01', fechaCobroPago: '2026-12-01' }),
      v({ id: 'anulado', estado: 'anulado', fechaVencimiento: '2026-12-01' }),
      v({ id: 'sin-fecha', fechaVencimiento: null }),
    ]
    expect(vencidosSinMarcar(items, HOY)).toEqual({ pagos: [], cobros: [] })
  })
})

describe('queRevisarDe', () => {
  it('sin el parámetro no abre nada', () => {
    expect(queRevisarDe(null, { pagos: 2, cobros: 1 })).toBeNull()
  })
  it('respeta pagos y cobros', () => {
    expect(queRevisarDe('pagos', { pagos: 0, cobros: 3 })).toBe('pagos')
    expect(queRevisarDe('cobros', { pagos: 3, cobros: 0 })).toBe('cobros')
  })
  it('el viejo ?revisar=1 abre los pagos y, si no hay, los cobros', () => {
    expect(queRevisarDe('1', { pagos: 2, cobros: 1 })).toBe('pagos')
    expect(queRevisarDe('1', { pagos: 0, cobros: 1 })).toBe('cobros')
    expect(queRevisarDe('1', { pagos: 0, cobros: 0 })).toBe('pagos')
  })
})

describe('textos', () => {
  it('el panel de cobros no habla de pagar, ni el de pagos de cobrar', () => {
    const p = textosRevisar('pagos')
    const c = textosRevisar('cobros')
    expect(p.titulo).toBe('¿Ya pagaste esto?')
    expect(c.titulo).toBe('¿Ya cobraste esto?')
    for (const t of [p.titulo, p.bajada, p.vacio, p.tildar, p.marcar(1), p.marcar(3), p.listo(1), p.listo(3)]) expect(t).not.toMatch(/cobr/i)
    for (const t of [c.titulo, c.bajada, c.vacio, c.tildar, c.marcar(1), c.marcar(3), c.listo(1), c.listo(3)]) expect(t).not.toMatch(/pag/i)
  })
  it('cuenta en singular y plural', () => {
    expect(avisoVencidos('pagos', 1)).toBe('1 pago vencido sin marcar')
    expect(avisoVencidos('cobros', 3)).toBe('3 cobros vencidos sin marcar')
    expect(avisoDelOtro('pagos', 2)).toBe('También hay 2 cobros vencidos sin marcar')
    expect(avisoDelOtro('cobros', 1)).toBe('También hay 1 pago vencido sin marcar')
    expect(textosRevisar('cobros').marcar(1)).toBe('Sí, ya lo cobré: marcar 1')
  })
})
