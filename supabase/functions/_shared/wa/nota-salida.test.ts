import { describe, expect, it } from 'vitest'
import { notaDeSalida } from '../../wa-webhook/asistente-operaciones'

describe('nota de la salida en la ficha (ronda 8, A1)', () => {
  it('se pidieron 10 y salieron 7: la nota dice 7', () => expect(notaDeSalida('Venta de 10 vacas', 'venta', 'vaca', 7)).toBe('Venta de 7 vacas'))
  it('sin descripción: la arma con los datos', () => expect(notaDeSalida('', 'muerte', 'toro', 1)).toBe('Murió 1 toro'))
  it('una descripción sin cantidades se respeta', () => expect(notaDeSalida('vendidas al frigorífico', 'venta', 'vaca', 3)).toBe('vendidas al frigorífico'))
  it('con la misma cantidad, se respeta', () => expect(notaDeSalida('Venta de 3 vacas gordas', 'venta', 'vaca', 3)).toBe('Venta de 3 vacas gordas'))
  it('plural de las que salieron por muerte', () => expect(notaDeSalida('', 'muerte', 'ternero', 2)).toBe('Murieron 2 terneros'))
})
