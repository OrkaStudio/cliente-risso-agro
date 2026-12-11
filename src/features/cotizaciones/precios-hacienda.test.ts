import { describe, expect, it } from 'vitest'
import type { MercadoCanuelas } from './api'
import { preciosHacienda } from './precios-hacienda'

const fuente = 'Cañuelas'
const mercado: MercadoCanuelas = {
  novillo: { fecha: '2026-12-04', fuente, valor: 4000, categorias: [] },
  remate: {
    fecha: '2026-12-04', fuente,
    cotizaciones: [
      { rubro: 'VACAS', valor: 2500, cabezas: 200 },
      { rubro: 'NOVILLOS', valor: 4000, cabezas: 500 },
      { rubro: 'NOVILLITOS', valor: 4500, cabezas: 400 },
    ],
  },
  anterior: {
    fecha: '2026-12-02', fuente,
    cotizaciones: [{ rubro: 'NOVILLOS', valor: 3800, cabezas: 400 }, { rubro: 'VACAS', valor: 2000, cabezas: 450 }],
  },
}

describe('preciosHacienda', () => {
  it('ordena las categorías y compara sólo cuando existe la misma categoría en el remate anterior', () => {
    const { precios } = preciosHacienda(mercado, null)
    expect(precios.map(({ nombre }) => nombre)).toEqual(['Gordo', 'Novillito', 'Vaca'])
    expect(precios[0]?.variacion).toBeCloseTo(5.263)
    expect(precios[1]?.variacion).toBeNull()
    expect(precios[2]?.variacion).toBeCloseTo(25)
  })

  it('mantiene la fecha del novillo anterior cuando difiere de la del remate de la barra', () => {
    const novillo = { ...mercado.novillo!, fecha: '2026-12-02', valor: 3800 }
    expect(preciosHacienda({ ...mercado, novillo }, null).precios[0]).toMatchObject({
      nombre: 'Gordo', valor: 3800, fecha: '2026-12-02', fuente, variacion: null,
    })
  })

  it('respeta un gordo manual de igual fecha o más nuevo y lo distingue del remate', () => {
    const manual = { fecha: '2026-12-04', valor: 3990 }
    expect(preciosHacienda(mercado, manual).precios[0]).toMatchObject({
      nombre: 'Gordo', valor: 3990, fuente: 'Cargado a mano', variacion: null,
    })
    expect(preciosHacienda(mercado, { ...manual, fecha: '2026-12-03' }).gordo?.valor).toBe(4000)
  })

  it('usa el respaldo manual sin datos de mercado y nunca toma un novillo insuficiente como gordo', () => {
    expect(preciosHacienda(undefined, { fecha: '2026-12-04', valor: 3990 }).precios).toHaveLength(1)
    expect(preciosHacienda({ ...mercado, novillo: null }, null).precios.map(({ rubro }) => rubro)).toEqual(['NOVILLITOS', 'VACAS'])
  })
})
