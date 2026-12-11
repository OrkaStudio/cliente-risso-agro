import { describe, expect, it } from 'vitest'
import { NUMERO_POR_EL_EQUIPO, textoTuAcceso } from './tu-cuenta'

describe('Tu cuenta explica lo que no se edita (CFG-04)', () => {
  it('el número: dice cómo se cambia y por qué lo hace el equipo', () => {
    expect(NUMERO_POR_EL_EQUIPO).toMatch(/Escribinos desde el número nuevo/)
    expect(NUMERO_POR_EL_EQUIPO).toMatch(/bot/)
  })

  it('al dueño le dice que el acceso de los demás se elige en Personas', () => {
    expect(textoTuAcceso({ dueno: true, empresa: 'La Porteña' })).toBe('Como dueño de La Porteña, mirás y anotás todo. Lo que ven los demás lo elegís en Personas.')
  })

  it('a los demás les dice quién lo elige y a quién pedírselo', () => {
    expect(textoTuAcceso({ dueno: false, empresa: 'La Porteña' })).toBe('Lo elige el dueño de La Porteña. Si te hace falta mirar o anotar algo más, pedíselo.')
  })

  it('sin nombre de campo, no deja un hueco', () => {
    expect(textoTuAcceso({ dueno: false, empresa: '  ' })).toMatch(/^Lo elige el dueño de tu campo\./)
  })
})
