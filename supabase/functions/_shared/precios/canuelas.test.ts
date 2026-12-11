import { describe, expect, it } from 'vitest'
import { gordoDelRemate, leerCotizaciones, leerNovillos, MIN_NOVILLOS, num } from './canuelas.ts'

// Páginas armadas con la forma de la tabla «Precios por Categoría» de Cañuelas:
// una fila por subcategoría y la fila de total del bloque después de los guiones.
// Las cifras de cabezas llevan punto de miles, como en la página real.
const fila = (cat: string, nombre: string, prom: string, cab: string) =>
  `<tr><td>${cat}</td><td>${nombre}</td><td>3.000,000</td><td>4.500,000</td><td>${prom}</td><td>${prom}</td><td>${cab}</td><td>$</td><td>1.000.000,00</td></tr>`
const total = (prom: string, cab: string) =>
  `<tr><td>---------------</td><td>------</td><td>${prom}</td><td>${cab}</td><td>$</td><td>9.999.999,00</td></tr>`

const pagina = (...bloques: string[]) =>
  `<html><body><p>Precios por Categoría</p><table>${bloques.join('')}</table></body></html>`

// Remate grande (como el 01/12): una subcategoría y el total pasan las mil cabezas.
const REMATE_GRANDE = pagina(
  fila('NOVILLOS', 'Mest.EyB 431/460', '3.700,000', '212'),
  fila('NOVILLOS', 'Esp.Joven +', '4.050,000', '1.095'),
  fila('NOVILLOS', 'Regular', '3.600,000', '305'),
  total('3.938,480', '1.612'),
  fila('NOVILLITOS', 'EyB M 300/390', '4.300,000', '1.480'),
  total('4.250,000', '2.010'),
)

// Remate chico de novillos (como el 19/11): menos de 300.
const POCOS_NOVILLOS = pagina(
  fila('NOVILLOS', 'Esp.Joven +', '4.299,820', '280'),
  total('4.299,820', '280'),
  fila('VACAS', 'Buenas', '2.650,000', '400'),
  total('2.650,000', '400'),
)

describe('num', () => {
  it('lee punto de miles y coma decimal', () => {
    expect(num('3.938,480')).toBe(3938.48)
    expect(num('1.095')).toBe(1095)
    expect(num('212')).toBe(212)
  })
})

describe('leerNovillos', () => {
  it('toma la fila de total aunque pase las mil cabezas (EXT-01)', () => {
    const n = leerNovillos(REMATE_GRANDE)
    expect(n?.valor).toBe(3938.48)
    expect(n?.cabezas).toBe(1612)
  })

  it('no saltea las subcategorías de mil cabezas o más', () => {
    const n = leerNovillos(REMATE_GRANDE)!
    expect(n.categorias.map((c) => c.cabezas)).toEqual([212, 1095, 305])
    expect(n.categorias.reduce((s, c) => s + c.cabezas, 0)).toBe(n.cabezas)
    expect(n.categorias[1]).toEqual({ nombre: 'Novillos Esp.Joven +', promedio: 4050, cabezas: 1095 })
  })

  it('no mezcla el bloque de novillitos', () => {
    const n = leerNovillos(REMATE_GRANDE)!
    expect(n.categorias.every((c) => !c.nombre.includes('EyB M'))).toBe(true)
  })

  it('sin bloque de novillos o sin fila de total no inventa un precio', () => {
    expect(leerNovillos(pagina(fila('VACAS', 'Buenas', '2.650,000', '400'), total('2.650,000', '400')))).toBeNull()
    expect(leerNovillos(pagina(fila('NOVILLOS', 'Regular', '3.600,000', '305')))).toBeNull()
    expect(leerNovillos('<html>Sin remate</html>')).toBeNull()
  })
})

describe('gordoDelRemate', () => {
  it('usa el remate grande', () => {
    expect(gordoDelRemate(REMATE_GRANDE)?.valor).toBe(3938.48)
  })

  it(`no usa un remate con menos de ${MIN_NOVILLOS} novillos`, () => {
    expect(leerNovillos(POCOS_NOVILLOS)?.cabezas).toBe(280)
    expect(gordoDelRemate(POCOS_NOVILLOS)).toBeNull()
  })
})

// En la tabla real la fila de total conserva las columnas de mínimos, máximos y mediana vacías.
const totalMercado = (prom: string, cab: string) =>
  `<tr><td></td><td></td><td></td><td>${prom}</td><td></td><td>${cab}</td><td>$1.000.000,00</td></tr>`

describe('leerCotizaciones', () => {
  it('lee los totales por categoría, incluso con pocos novillos', () => {
    expect(leerCotizaciones(pagina(
      fila('NOVILLOS', 'Especial', '4.299,820', '280'),
      totalMercado('4.299,820', '280'),
      fila('VACAS', 'Buenas', '2.650,000', '1.400'),
      totalMercado('2.650,000', '1.400'),
    ))).toEqual([
      { rubro: 'NOVILLOS', valor: 4299.82, cabezas: 280 },
      { rubro: 'VACAS', valor: 2650, cabezas: 1400 },
    ])
  })

  it('no adjudica a una categoría el total del bloque siguiente si el suyo falta', () => {
    expect(leerCotizaciones(pagina(
      fila('NOVILLOS', 'Especial', '4.050,000', '1.095'),
      fila('NOVILLITOS', 'Especial', '4.250,000', '2.010'),
      totalMercado('4.250,000', '2.010'),
    ))).toEqual([{ rubro: 'NOVILLITOS', valor: 4250, cabezas: 2010 }])
  })

  it('omite totales sin cabezas y categorías ajenas a la barra', () => {
    expect(leerCotizaciones(pagina(
      fila('MEJ', 'Especial', '3.200,000', '0'),
      totalMercado('3.200,000', '0'),
      fila('OVINOS', 'Especial', '3.100,000', '90'),
      totalMercado('3.100,000', '90'),
    ))).toEqual([])
  })
})
