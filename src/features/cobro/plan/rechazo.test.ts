import { describe, expect, it } from 'vitest'
import { MOTIVOS, quePaso } from './rechazo'

describe('quePaso', () => {
  it('cada motivo dice qué pasó y cómo se resuelve; el aviso no habla de plata', () => {
    for (const m of [...MOTIVOS, null]) {
      const q = quePaso(m, 253_500, 203_500)
      expect(q.motivo).toBe(m)
      expect(q.pasos.length).toBeGreaterThan(1)
      expect(q.corto).not.toMatch(/\$|\d/)
      expect(q.consulta).toContain('$253.500')
    }
  })
  it('si llegó menos, pide sólo la diferencia', () => {
    const q = quePaso('monto', 253_500, 203_500)
    expect(q.pasos[0].titulo).toBe('Transferí $50.000')
    expect(q.hace).toBe('transferir')
    expect(q.consulta).toContain('$203.500')
  })
  it('lo escrito a mano se muestra tal cual', () => {
    expect(quePaso('Falta la firma', 1).pasos[0].texto).toBe('Falta la firma')
    expect(quePaso(null, 1).hace).toBe('escribir')
  })
})
