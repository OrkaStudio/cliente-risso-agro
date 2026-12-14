import { describe, expect, it } from 'vitest'
import { abiertoPausada, diasQueQuedan, estadoDelPago, finDeLaGracia, pesos, textoDiasQueQuedan, textoSinSubirPausada } from './reglas'

describe('cuenta pausada: qué queda abierto (COB-03)', () => {
  it('Configuración, en la compu y en el celular', () => {
    expect(abiertoPausada('/configuracion')).toBe(true)
    expect(abiertoPausada('/campo/configuracion')).toBe(true)
  })
  it('el resto, no', () => {
    for (const r of ['/', '/hacienda', '/campos/1', '/analitica', '/campo', '/campo/plata', '/configuracion/otra']) {
      expect(abiertoPausada(r)).toBe(false)
    }
  })
})

describe('días que le quedan a la prueba', () => {
  const ahora = new Date('2026-12-14T12:00:00-03:00')
  it('cuenta el día de hoy si queda un rato', () => {
    expect(diasQueQuedan('2026-12-21T12:00:00-03:00', ahora)).toBe(7)
    expect(diasQueQuedan('2026-12-14T18:00:00-03:00', ahora)).toBe(1)
  })
  it('vencida, cero; sin fecha, null', () => {
    expect(diasQueQuedan('2026-12-10T12:00:00-03:00', ahora)).toBe(0)
    expect(diasQueQuedan(null, ahora)).toBeNull()
    expect(diasQueQuedan('no es fecha', ahora)).toBeNull()
  })
  it('el texto', () => {
    expect(textoDiasQueQuedan(0)).toBe('Hoy termina tu prueba gratis')
    expect(textoDiasQueQuedan(1)).toBe('Te queda 1 día de prueba gratis')
    expect(textoDiasQueQuedan(5)).toBe('Te quedan 5 días de prueba gratis')
  })
})

describe('lo cargado sin señal con la cuenta pausada', () => {
  it('no dice nada si no hay nada', () => {
    expect(textoSinSubirPausada(0)).toBeNull()
  })
  it('dice cuántas y que no se pierden', () => {
    expect(textoSinSubirPausada(1)).toMatch(/^Tenés 1 cosa guardada en el celular sin subir\. No se pierde/)
    expect(textoSinSubirPausada(4)).toMatch(/^Tenés 4 cosas guardadas/)
  })
})

describe('textos del Plan (COB-07)', () => {
  it('pesos', () => {
    expect(pesos(32900)).toBe('$32.900')
    expect(pesos(24674.6)).toBe('$24.675')
    expect(pesos(null)).toBe('—')
  })
  it('fin de la gracia: 7 días después de lo pago', () => {
    expect(finDeLaGracia('2027-02-13T12:00:00-03:00')?.toISOString()).toBe('2027-02-20T15:00:00.000Z')
    expect(finDeLaGracia(null)).toBeNull()
  })
  it('estado de cada cobro', () => {
    expect(estadoDelPago('approved')).toEqual({ texto: 'Pagado', tono: 'bien' })
    expect(estadoDelPago('rejected').tono).toBe('problema')
    expect(estadoDelPago('recycling').texto).toBe('Mercado Pago lo reintenta')
    expect(estadoDelPago('scheduled').texto).toBe('Pendiente')
  })
})
