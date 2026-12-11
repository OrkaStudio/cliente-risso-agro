import { describe, expect, it } from 'vitest'
import { desdeCorto, desdeNumero, fechaLarga } from './fecha-alta'

// CFG-02: la fecha de alta se ve en hora de Argentina, sea cual sea la zona del navegador.
describe('fecha de alta en Configuración', () => {
  // 15/7 a la 01:30 UTC es el 14/7 a las 22:30 en Argentina: el QA lo vio como «15 de julio».
  const deNoche = '2026-07-15T01:30:00+00:00'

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
