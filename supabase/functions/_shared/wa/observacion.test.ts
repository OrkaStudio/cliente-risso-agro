import { describe, expect, it } from 'vitest'
import { camposDeLaObservacion } from './observacion.ts'

// Frases reales de las recorridas de Orka Pruebas (rondas 1 a 5) y de los audios de Lau.
describe('camposDeLaObservacion (03/12: la app ve como urgente lo que el bot guarda)', () => {
  it('agua: sin agua es seca; bajo o poca agua es baja', () => {
    for (const s of ['1C sin agua', 'Falta agua', 'falta agua en el 2D', 'no hay agua en el bebedero', 'la aguada está seca', 'el bebedero estaba vacío'])
      expect(camposDeLaObservacion(s).agua, s).toBe('seca')
    for (const s of ['el bebedero estaba bajo', 'bebedero estaba abajo', 'poca agua en el tanque', 'el tanque está con poca agua'])
      expect(camposDeLaObservacion(s).agua, s).toBe('baja')
  })
  it('eléctrico cortado', () => {
    for (const s of ['Eléctrico cortado', 'se cortó el eléctrico', 'el eléctrico del 3D está cortado', 'el boyero no anda', 'sin corriente en el hilo'])
      expect(camposDeLaObservacion(s).electrico, s).toBe('cortado')
  })
  it('pasto', () => {
    expect(camposDeLaObservacion('5C con mucho pasto').pasto).toBe('abundante')
    expect(camposDeLaObservacion('hay poco pasto').pasto).toBe('escaso')
    expect(camposDeLaObservacion('el potrero está pelado').pasto).toBe('pelado')
  })
  it('una negación o algo que no es de agua, eléctrico o pasto no marca nada', () => {
    for (const s of ['no falta agua', 'ya no está cortado el eléctrico', 'el molino hace ruido', 'vaca caída', 'molino no anda', '2C con el alambre roto'])
      expect(camposDeLaObservacion(s), s).toEqual({})
  })
})
