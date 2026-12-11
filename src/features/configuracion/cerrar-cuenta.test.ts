import { describe, expect, it } from 'vitest'
import { confirmaCierre, textosCierre } from './cerrar-cuenta'

describe('confirmaCierre (CFG-01)', () => {
  it('confirma con el nombre exacto', () => {
    expect(confirmaCierre('Orka Pruebas', 'Orka Pruebas')).toBe(true)
  })

  it('perdona mayúsculas, tildes y espacios', () => {
    expect(confirmaCierre('  orka   pruebas ', 'Orka Pruebas')).toBe(true)
    expect(confirmaCierre('la porteña', 'La Porteña')).toBe(true)
    expect(confirmaCierre('LA PORTENA', 'La Porteña')).toBe(true)
  })

  it('no confirma vacío, a medias ni con otro nombre', () => {
    expect(confirmaCierre('', 'Orka Pruebas')).toBe(false)
    expect(confirmaCierre('Orka', 'Orka Pruebas')).toBe(false)
    expect(confirmaCierre('Orka Pruebas 2', 'Orka Pruebas')).toBe(false)
    expect(confirmaCierre('dar de baja', 'Orka Pruebas')).toBe(false)
  })

  it('sin nombre de cuenta no se puede confirmar', () => {
    expect(confirmaCierre('', '')).toBe(false)
    expect(confirmaCierre('  ', ' ')).toBe(false)
  })
})

describe('textosCierre (CFG-01)', () => {
  it('ningún texto usa «baja», el verbo de Hacienda', () => {
    const todos = [
      textosCierre.titulo('Orka Pruebas'),
      textosCierre.bajada,
      textosCierre.boton,
      textosCierre.pregunta('Orka Pruebas'),
      textosCierre.preguntaBajada,
      textosCierre.etiqueta('Orka Pruebas'),
      textosCierre.falta('Orka Pruebas'),
      textosCierre.confirmar,
      textosCierre.pedido('11 de diciembre de 2026'),
      textosCierre.deshacer,
      textosCierre.chip,
    ]
    for (const t of todos) expect(t).not.toMatch(/baja/i)
  })

  it('el título nombra la cuenta', () => {
    expect(textosCierre.titulo('Orka Pruebas')).toBe('Cerrar la cuenta de Orka Pruebas')
  })
})
