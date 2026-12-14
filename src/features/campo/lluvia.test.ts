import { describe, expect, it } from 'vitest'
import { nombreDeZona, pueblo, rango, semanasDe, sumar, zonasDe } from './lluvia'

const lugar = (id: string, lat: number, lon: number) => ({ id, nombre: id, ubicacion: { lat, lon } })

describe('zonas de lluvia', () => {
  it('los campos cerca van juntos y los lejos aparte', () => {
    const z = zonasDe([lugar('Toimil', -35.97, -59.19), lugar('Don Gilberto', -35.99, -59.2), lugar('La Cubana', -26.57, -54.76), lugar('Prueba', -36.77, -59.14)])
    expect(z.map((x) => x.campos.map((c) => c.id))).toEqual([['Toimil', 'Don Gilberto'], ['La Cubana'], ['Prueba']])
  })
  it('el nombre dice los campos, y con muchos «y N más»', () => {
    const z = zonasDe(['A', 'B', 'C', 'D'].map((n) => lugar(n, -36, -59)))
    expect(nombreDeZona(z[0]!)).toBe('A, B y 2 más')
    expect(nombreDeZona(zonasDe([lugar('A', -36, -59), lugar('B', -36, -59)])[0]!)).toBe('A y B')
  })
})

describe('pueblo de la zona', () => {
  it('el cargado que más se repite; sin ninguno, null', () => {
    const z = zonasDe([{ ...lugar('A', -36, -59), localidad: 'Las Flores' }, { ...lugar('B', -36, -59), localidad: null }, { ...lugar('C', -36, -59), localidad: 'Las Flores' }])
    expect(pueblo(z[0]!)).toBe('Las Flores')
    expect(pueblo(zonasDe([lugar('A', -36, -59)])[0]!)).toBeNull()
  })
})

describe('semanas de lluvia', () => {
  const hoy = '2026-12-14'
  const pasado = Array.from({ length: 30 }, (_, i) => ({ fecha: sumar(hoy, i - 30), mm: 1 }))
  const dias = Array.from({ length: 8 }, (_, i) => ({ fecha: sumar(hoy, i), lluviaMm: 2 }))
  it('4 semanas que terminan ayer y la que empieza hoy', () => {
    const s = semanasDe(pasado, dias, hoy)
    expect(s.map((x) => [x.desde, x.hasta, x.mm, x.pronostico])).toEqual([
      ['2026-11-16', '2026-11-22', 7, false],
      ['2026-11-23', '2026-11-29', 7, false],
      ['2026-11-30', '2026-12-06', 7, false],
      ['2026-12-07', '2026-12-13', 7, false],
      ['2026-12-14', '2026-12-20', 14, true],
    ])
  })
  it('el rango dice los días y el mes, y si cruza, los dos meses', () => {
    expect(rango('2026-11-16', '2026-11-22')).toEqual({ dias: '16 al 22', mes: 'nov' })
    expect(rango('2026-11-30', '2026-12-06')).toEqual({ dias: '30 al 6', mes: 'nov · dic' })
  })
})
