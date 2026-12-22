import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'
import { desdeCorto, desdeNumero, fechaLarga } from './fecha-alta'

// CFG-02: la fecha de alta se ve en hora de Argentina, sea cual sea la zona del navegador.
// La suite corre con TZ=America/Argentina/Buenos_Aires, y ahí el formato viejo (zona del
// navegador) también daba bien: el error no se veía. Por eso estas pruebas simulan un
// navegador en UTC, como el del QA que vio «15 de julio».
describe('fecha de alta en Configuración, con el navegador en UTC', () => {
  beforeAll(() => {
    vi.stubEnv('TZ', 'UTC')
  })
  afterAll(() => {
    vi.unstubAllEnvs()
  })

  // 15/7 a la 01:30 UTC es el 14/7 a las 22:30 en Argentina.
  const deNoche = '2026-07-15T01:30:00+00:00'

  it('la prueba de verdad corre en UTC', () => {
    expect(new Date(deNoche).getDate()).toBe(15)
  })

  it('una alta de la noche queda en el día de Argentina', () => {
    expect(fechaLarga(deNoche)).toBe('14 de julio de 2026')
    expect(desdeCorto(deNoche)).toBe('desde el 14 de jul')
    expect(desdeNumero(deNoche)).toBe('14/7')
  })

  it('las tres pantallas dicen el mismo día para el mismo instante', () => {
    const alta = '2026-08-06T15:04:00+00:00'
    expect(fechaLarga(alta)).toBe('6 de agosto de 2026')
    expect(desdeCorto(alta)).toBe('desde el 6 de ago')
    expect(desdeNumero(alta)).toBe('6/8')
  })

  it('sin fecha válida no muestra nada', () => {
    expect(fechaLarga('')).toBeNull()
    expect(desdeCorto('no')).toBeNull()
    expect(desdeNumero('no')).toBeNull()
  })
})
