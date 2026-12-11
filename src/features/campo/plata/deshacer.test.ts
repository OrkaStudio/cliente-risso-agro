import { describe, expect, it } from 'vitest'
import { comoDeshacer, textoDeshecho, textoGuardado } from './deshacer'

describe('deshacer lo recién guardado en el celular (MOV-05)', () => {
  it('lo que no subió se borra del teléfono; lo que subió se anula', () => {
    expect(comoDeshacer('pendiente')).toBe('borrar')
    expect(comoDeshacer('error')).toBe('borrar')
    expect(comoDeshacer('sincronizada')).toBe('anular')
    expect(comoDeshacer(undefined)).toBe('nada')
  })

  it('el aviso dice qué se guardó, cuánto y dónde quedó', () => {
    const t = textoGuardado({ tipo: 'gasto', monto: 1000, categoria: 'Impuestos', descripcion: 'AUDIT movil', campo: 'La Esperanza', estado: 'pendiente' })
    expect(t.titulo).toBe('Gasto guardado')
    expect(t.monto).toBe('−$1.000')
    expect(t.detalle).toBe('Impuestos · AUDIT movil · La Esperanza')
    expect(t.donde).toMatch(/teléfono/)
    expect(textoGuardado({ tipo: 'ingreso', monto: 250000, categoria: 'Venta', descripcion: null, campo: null, estado: 'sincronizada' })).toMatchObject({ titulo: 'Ingreso guardado', monto: '+$250.000', detalle: 'Venta', donde: 'Ya está en Plata.' })
  })

  it('después de deshacer dice qué pasó', () => {
    expect(textoDeshecho('anular')).toMatch(/anulaste/)
    expect(textoDeshecho('borrar')).toMatch(/no se guardó/)
  })
})
