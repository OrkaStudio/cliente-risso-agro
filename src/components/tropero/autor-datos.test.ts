import { describe, expect, it } from 'vitest'
import { datosAutor } from './autor-datos'

const nombres = new Map([
  ['u-fran', { nombre: 'Fran' }],
  ['u-juan', { nombre: 'Juan' }],
])
const quienes = { nombres, yo: 'u-fran', propio: 'Francisco Lerra' }
const cuando = '2026-12-11T15:30:00Z'

describe('el sello de quién cargó un movimiento (PLA-09, TRO-53)', () => {
  it('lo que uno carga desde la compu lleva su nombre, no queda sin sello', () => {
    expect(datosAutor('u-fran', 'app', cuando, quienes)).toEqual({ nombre: 'Fran', whatsapp: false, cuando: '11/12 12:30' })
  })
  it('mientras no llega la lista de la empresa, lo propio sale con el nombre de la cuenta', () => {
    expect(datosAutor('u-fran', 'app', cuando, { ...quienes, nombres: undefined })?.nombre).toBe('Francisco Lerra')
  })
  it('lo de otro, con su nombre; por WhatsApp, con el logo', () => {
    expect(datosAutor('u-juan', 'whatsapp', cuando, quienes)).toEqual({ nombre: 'Juan', whatsapp: true, cuando: '11/12 12:30' })
  })
  it('alguien que ya no está en la empresa', () => {
    expect(datosAutor('u-otro', 'app', cuando, quienes)?.nombre).toBe('Alguien de tu equipo')
  })
  it('lo de antes, sin autor y no por WhatsApp, no lleva sello', () => {
    expect(datosAutor(null, 'app', cuando, quienes)).toBeNull()
  })
})
