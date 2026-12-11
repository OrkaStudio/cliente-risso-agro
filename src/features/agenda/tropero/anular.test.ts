import { describe, expect, it } from 'vitest'
import type { Vencimiento } from '@/features/agenda/api'
import { sePuedeAnular, textosAnular } from './anular'

const v = (x: Partial<Vencimiento>): Vencimiento => ({
  id: crypto.randomUUID(),
  tipo: 'gasto',
  estado: 'pendiente',
  monto: 6666,
  fechaVencimiento: '2027-01-10',
  fechaCobroPago: null,
  medio: null,
  esEcheq: false,
  chequeNumero: null,
  chequeBanco: null,
  contraparte: null,
  descripcion: 'QA futuro',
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

describe('Anular lo pendiente desde la Agenda (AGE-02)', () => {
  it('se ofrece en lo pendiente, también si ya venció, a quien carga la plata', () => {
    expect(sePuedeAnular(v({}), true)).toBe(true)
    expect(sePuedeAnular(v({ fechaVencimiento: '2026-01-01' }), true)).toBe(true)
    expect(sePuedeAnular(v({ tipo: 'ingreso' }), true)).toBe(true)
  })

  it('no se ofrece a quien sólo mira la plata', () => {
    expect(sePuedeAnular(v({}), false)).toBe(false)
  })

  it('no se ofrece en lo ya pagado ni en lo anulado', () => {
    expect(sePuedeAnular(v({ estado: 'liquidado', fechaCobroPago: '2026-12-01' }), true)).toBe(false)
    expect(sePuedeAnular(v({ estado: 'anulado' }), true)).toBe(false)
  })

  it('dice si es un pago o un cobro', () => {
    expect(textosAnular(v({})).boton).toBe('Anular este pago')
    expect(textosAnular(v({ tipo: 'ingreso' })).boton).toBe('Anular este cobro')
  })

  it('pregunta antes y avisa qué pasa', () => {
    const t = textosAnular(v({}))
    expect(t.pregunta).toBe('¿Lo anulás? Sale de la Agenda y no va a contar en Plata.')
    expect(t.listo).toBe('Listo: anulaste qa futuro')
    expect(t.detalle).toBe('Ya no está en la Agenda ni cuenta en Plata.')
  })

  it('en una cuota aclara que las demás siguen', () => {
    const t = textosAnular(v({ serieId: 'serie-1', descripcion: 'Alquiler (cuota 2/6)' }))
    expect(t.pregunta).toContain('Es sólo esta cuota: las demás siguen en la Agenda.')
    expect(t.listo).toBe('Listo: anulaste alquiler')
  })
})
