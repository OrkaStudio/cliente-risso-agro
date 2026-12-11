import { describe, expect, it, vi } from 'vitest'

// Sólo el texto del aviso, sin Supabase ni React.
vi.mock('@/features/empresa/use-empresa', () => ({ useEmpresa: () => ({}) }))
vi.mock('@/features/mapa/api', () => ({ useMapa: () => ({}) }))
vi.mock('@/features/campos/use-campo-mapa', () => ({ colorDeCampo: () => '' }))
import { textoCambioDeCampo } from './cambio-de-campo'

const toimil = { id: 't', nombre: 'Toimil' }
const porteña = { id: 'p', nombre: 'La Porteña' }

describe('el aviso de que cambió el campo (TRA-01)', () => {
  it('desde «Todos» dice que se estaban viendo todos y deja volver', () => {
    expect(textoCambioDeCampo({ nuevo: toimil, anterior: null, cuantos: 3 })).toEqual({
      titulo: 'Ahora ves Toimil',
      detalle: 'Estabas viendo todos tus campos. Se cambió en la barra para mostrarte esto.',
      volver: 'Volver a todos',
    })
  })

  it('desde otro campo nombra el anterior', () => {
    const t = textoCambioDeCampo({ nuevo: toimil, anterior: porteña, cuantos: 3 })
    expect(t?.detalle).toBe('Estabas viendo La Porteña. Se cambió en la barra para mostrarte esto.')
    expect(t?.volver).toBe('Volver a La Porteña')
  })

  it('no dice nada si ya era ése o hay un solo campo', () => {
    expect(textoCambioDeCampo({ nuevo: toimil, anterior: toimil, cuantos: 3 })).toBeNull()
    expect(textoCambioDeCampo({ nuevo: toimil, anterior: null, cuantos: 1 })).toBeNull()
  })
})
