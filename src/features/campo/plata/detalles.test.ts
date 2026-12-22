import { describe, expect, it } from 'vitest'
import { detallesDeSiempre, detallesSugeridos } from './detalles'

const impuestos = { id: 'imp', nombre: 'Impuestos' }
const combustible = { id: 'comb', nombre: 'Combustible' }

describe('detallesSugeridos (MOV-06)', () => {
  it('sin categoría no sugiere nada', () => {
    expect(detallesSugeridos(null, [])).toEqual([])
  })

  it('con «Impuestos» sugiere impuestos, no gasoil ni repuestos', () => {
    const s = detallesSugeridos(impuestos, [])
    expect(s).toContain('Inmobiliario')
    expect(s).not.toContain('Gasoil')
    expect(s).not.toContain('Repuestos')
    expect(s).not.toContain('Veterinaria')
  })

  it('con «Combustible» sugiere gasoil', () => {
    expect(detallesSugeridos(combustible, [])[0]).toBe('Gasoil')
  })

  it('reconoce las categorías sin importar tildes ni mayúsculas', () => {
    expect(detallesDeSiempre('Infraestructura / eléctrico')).toContain('Ferretería')
    expect(detallesDeSiempre('FERTILIZANTES / AGROQUIMICOS')).toContain('Urea')
    expect(detallesDeSiempre('Medicamentos / veterinario')).toContain('Vacunas')
  })

  it('una categoría propia sin conocidos no inventa', () => {
    expect(detallesSugeridos({ id: 'x', nombre: 'Gastos de la casa' }, [])).toEqual([])
  })

  it('primero lo que ya se escribió en esa categoría, lo más usado arriba', () => {
    const historial = [
      { categoria_id: 'imp', descripcion: 'Tasa vial · Cuota 3' },
      { categoria_id: 'imp', descripcion: 'Cuota 3' },
      { categoria_id: 'comb', descripcion: 'Gasoil' },
      { categoria_id: 'imp', descripcion: null },
    ]
    const s = detallesSugeridos(impuestos, historial)
    expect(s.slice(0, 2)).toEqual(['Cuota 3', 'Tasa vial'])
    // Sin repetir el de siempre que ya estaba, ni traer los de otra categoría.
    expect(s.filter((x) => x === 'Tasa vial')).toHaveLength(1)
    expect(s).not.toContain('Gasoil')
    expect(s.length).toBeLessThanOrEqual(6)
  })

  it('una nota larga no se vuelve sugerencia', () => {
    const historial = [{ categoria_id: 'imp', descripcion: 'Pago atrasado del inmobiliario de marzo con recargo' }]
    expect(detallesSugeridos(impuestos, historial)).not.toContain('Pago atrasado del inmobiliario de marzo con recargo')
  })
})
