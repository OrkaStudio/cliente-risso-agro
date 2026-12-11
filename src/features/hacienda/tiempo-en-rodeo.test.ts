import { describe, expect, it } from 'vitest'
import { fechaDeSalida, tiempoEnRodeo, type EventoRodeo } from './tiempo-en-rodeo'

const ev = (tipo: string, fecha: string, extra: Partial<EventoRodeo> = {}): EventoRodeo => ({ tipo, fecha, created_at: `${fecha}T15:00:00Z`, ...extra })
const base = { createdAt: '2026-08-06T10:00:00Z', updatedAt: '2026-12-09T14:00:00Z', hoy: '2026-12-09' }

describe('tiempoEnRodeo', () => {
  it('activo: en el rodeo desde el alta', () => {
    expect(tiempoEnRodeo({ ...base, estado: 'activo', eventos: [ev('alta', '2026-11-29')] })).toEqual({ nombre: 'En el rodeo', valor: '10 días', sub: 'desde el 29/11/26' })
  })

  it('vendido: estuvo, de la entrada a la baja', () => {
    expect(tiempoEnRodeo({ ...base, estado: 'vendido', eventos: [ev('alta', '2026-08-06'), ev('baja', '2026-12-09')] })).toEqual({ nombre: 'Estuvo en el rodeo', valor: '4 meses', sub: 'del 06/08/26 al 09/12/26' })
  })

  it('el mismo día: menos de un día', () => {
    expect(tiempoEnRodeo({ ...base, estado: 'muerto', eventos: [ev('alta', '2026-12-04'), ev('baja', '2026-12-04')] }).valor).toBe('Menos de un día')
  })

  it('vendido sin evento de baja: no dice «En el rodeo», usa la última vez que cambió', () => {
    const r = tiempoEnRodeo({ ...base, estado: 'vendido', eventos: [ev('alta', '2026-12-01')] })
    expect(r.nombre).toBe('Estuvo en el rodeo')
    expect(r.sub).toBe('del 01/12/26 al 09/12/26')
  })

  it('un alta deshecha: «Estuvo cargado», hasta la carga que lo deshizo', () => {
    const r = tiempoEnRodeo({ ...base, estado: 'corregido', eventos: [ev('alta', '2026-12-04'), ev('nota', '2026-12-05', { datos: { deshace: true } })] })
    expect(r).toEqual({ nombre: 'Estuvo cargado', valor: '1 día', sub: 'del 04/12/26 al 05/12/26' })
  })

  it('mientras cargan los eventos, un animal que salió no dice nada todavía', () => {
    expect(tiempoEnRodeo({ ...base, estado: 'vendido', eventos: [], cargando: true })).toEqual({ nombre: 'Estuvo en el rodeo', valor: null })
  })
})

describe('fechaDeSalida', () => {
  it('la baja más reciente gana', () => {
    expect(fechaDeSalida([ev('baja', '2026-12-01'), ev('baja', '2026-12-03')], null)).toBe('2026-12-03')
  })
  it('sin baja ni reversa, la última vez que cambió; sin nada, null', () => {
    expect(fechaDeSalida([], '2026-12-07T10:00:00Z')).toBe('2026-12-07')
    expect(fechaDeSalida([], null)).toBeNull()
  })
})
