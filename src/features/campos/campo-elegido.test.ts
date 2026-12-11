import { afterEach, describe, expect, it, vi } from 'vitest'

// La memoria del campo elegido, sin Supabase ni React.
vi.mock('@/features/empresa/use-empresa', () => ({ useEmpresa: () => ({}) }))
vi.mock('@/features/mapa/api', () => ({ useMapa: () => ({}) }))
vi.mock('@/features/campos/use-campo-mapa', () => ({ colorDeCampo: () => '' }))
import { elegirCampo, escucharElecciones } from './campo-elegido'

describe('elegir un campo avisa', () => {
  let dejar = () => {}
  afterEach(() => {
    dejar()
    elegirCampo(null)
  })

  it('al elegir otro campo', () => {
    const vistos: (string | null)[] = []
    dejar = escucharElecciones((id) => vistos.push(id))
    elegirCampo('a')
    elegirCampo(null)
    expect(vistos).toEqual(['a', null])
  })

  // Revisión del PR #19: en Campos, volver a tocar el campo elegido limpia la selección, como antes de TRA-02.
  it('también al volver a tocar el que ya estaba', () => {
    elegirCampo('a')
    const vistos: (string | null)[] = []
    dejar = escucharElecciones((id) => vistos.push(id))
    elegirCampo('a')
    elegirCampo('a')
    expect(vistos).toEqual(['a', 'a'])
  })
})
