import { describe, expect, it } from 'vitest'
import { metaFila, textoRecorrida } from './fila-potrero'

// MOV-10 (auditoría del 7/12): en el celular, algunas filas de potrero tenían un punto verde sin explicación y otras no.
describe('la fila del potrero en el celular', () => {
  it('dice la última recorrida en palabras', () => {
    expect(textoRecorrida('2026-12-11', '2026-12-11')).toBe('Recorrida hoy')
    expect(textoRecorrida('2026-12-10', '2026-12-11')).toBe('Recorrida ayer')
    expect(textoRecorrida('2026-12-03', '2026-12-11')).toBe('Recorrida el 03/12')
    expect(textoRecorrida('2026-11-28T14:30:00Z', '2026-12-11')).toBe('Recorrida el 28/11')
  })
  it('una fecha que todavía no llegó no dice «hace -1»', () => {
    expect(textoRecorrida('2026-12-12', '2026-12-11')).toBe('Recorrida hoy')
  })
  it('arma el renglón con lo que haya, siempre en el mismo orden', () => {
    expect(metaFila(['7 ha', '12 días adentro', 'Recorrida ayer'])).toBe('7 ha · 12 días adentro · Recorrida ayer')
    expect(metaFila(['1 ha', null, 'Recorrida el 03/12'])).toBe('1 ha · Recorrida el 03/12')
    expect(metaFila(['1 ha', null, null])).toBe('1 ha')
    expect(metaFila([null, undefined, null])).toBe('')
  })
})
