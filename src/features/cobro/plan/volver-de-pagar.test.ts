import { describe, expect, it } from 'vitest'
import { esElPrimero, seAprobo } from './volver-de-pagar'

const antes = { empresa_id: 'a', pagado_hasta: null, fundador_numero: null }
const ahora = { empresa_id: 'a', estado: 'al_dia' as const, pagado_hasta: '2027-12-29T12:00:00Z', fundador_numero: 38 }

describe('seAprobo: la transferencia que estaba en revisión', () => {
  it('avisa cuando corrió la fecha hasta la que tiene pago', () => {
    expect(seAprobo(antes, ahora)).toBe(true)
    expect(seAprobo({ ...antes, pagado_hasta: '2027-01-10T12:00:00Z' }, ahora)).toBe(true)
  })
  it('no festeja si la rechazaron, si nada cambió o si es otra cuenta', () => {
    expect(seAprobo(antes, { ...ahora, estado: 'prueba', pagado_hasta: null })).toBe(false)
    expect(seAprobo({ ...antes, pagado_hasta: ahora.pagado_hasta }, ahora)).toBe(false)
    expect(seAprobo(antes, { ...ahora, empresa_id: 'b' })).toBe(false)
    expect(seAprobo(null, ahora)).toBe(false)
  })
})

describe('esElPrimero: reservó con la tarjeta y el primer cobro salió solo', () => {
  it('festeja el primer mes, no un pago viejo', () => {
    expect(esElPrimero('2027-01-01T12:00:00Z', '2027-02-01T12:00:00Z')).toBe(true)
    expect(esElPrimero('2027-01-01T12:00:00Z', '2027-03-01T12:00:00Z')).toBe(false)
  })
  it('a la transferencia no la limita', () => {
    expect(esElPrimero(null, '2027-12-29T12:00:00Z')).toBe(true)
    expect(esElPrimero(undefined, '2027-12-29T12:00:00Z')).toBe(true)
  })
})
