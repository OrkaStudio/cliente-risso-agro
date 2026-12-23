import { describe, expect, it } from 'vitest'
import type { Vencimiento } from '@/features/agenda/api'
import { medioDe } from '@/features/agenda/tropero/agenda'
import type { MovimientoConDetalle } from '@/features/analitica/api'
import { medioTexto } from '@/features/analitica/tropero/plata'
import { datoDelMedio } from './medios-pago'

describe('cómo se pagó', () => {
  it('guarda lo escrito sólo si es «Otra», y el banco sólo si es cheque', () => {
    expect(datoDelMedio('otro', { otro: '  Canje  por terneros ', banco: 'Galicia' })).toBe('Canje por terneros')
    expect(datoDelMedio('cheque', { otro: 'Canje', banco: 'Galicia' })).toBe('Galicia')
    expect(datoDelMedio('efectivo', { otro: 'Canje', banco: 'Galicia' })).toBeNull()
    expect(datoDelMedio('otro', { otro: '  ' })).toBeNull()
  })
  it('se lee con sus palabras; lo viejo sin texto sigue igual', () => {
    expect(medioTexto({ medio_pago: 'otro', cheque_banco: 'Canje' } as MovimientoConDetalle)).toBe('Canje')
    expect(medioTexto({ medio_pago: 'otro', cheque_banco: null } as MovimientoConDetalle)).toBe('Otro')
    expect(medioTexto({ medio_pago: 'cheque', cheque_banco: 'Galicia' } as MovimientoConDetalle)).toBe('Cheque')
    expect(medioDe({ medio: 'otro', chequeBanco: 'Canje' } as Vencimiento)).toBe('Canje')
    expect(medioDe({ medio: 'otro', chequeBanco: null } as Vencimiento)).toBeNull()
  })
})
