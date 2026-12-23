import { describe, expect, it } from 'vitest'
import type { Vencimiento } from '@/features/agenda/api'
import { descripcionAlDia, loQueVaAPasar, losQueSiguen, seActualiza } from './alquiler-monto'

const v = (x: Partial<Vencimiento>): Vencimiento => ({
  id: crypto.randomUUID(), tipo: 'gasto', estado: 'pendiente', monto: 100, fechaVencimiento: '2027-02-01', fechaCobroPago: null, medio: null, esEcheq: false,
  chequeNumero: null, chequeBanco: null, contraparte: null, descripcion: null, categoria: 'Alquiler de campo', campoId: null, campo: null, serieId: 's',
  conComprobante: false, createdBy: null, canal: 'app', createdAt: null, nuevo: false, ...x,
})
const este = v({})
const mayo = v({ fechaVencimiento: '2027-05-01' })
const agosto = v({ fechaVencimiento: '2027-08-01' })

describe('el alquiler que se actualiza', () => {
  it('siguen sólo los que faltan, del mismo alquiler y después de éste', () => {
    const otros = [
      v({ fechaVencimiento: '2026-11-01', estado: 'liquidado', fechaCobroPago: '2026-11-05' }),
      v({ fechaVencimiento: '2026-08-01' }),
      v({ fechaVencimiento: '2027-05-01', serieId: 'otro' }),
      v({ fechaVencimiento: '2027-06-01', estado: 'liquidado', fechaCobroPago: '2027-01-05' }),
    ]
    expect(losQueSiguen(este, [agosto, ...otros, este, mayo])).toEqual([mayo, agosto])
  })
  it('no es para lo pactado en kilos, lo pagado, lo suelto ni otra categoría', () => {
    for (const x of [{ monto: 0 }, { estado: 'liquidado' as const }, { serieId: null }, { categoria: 'Sueldos' }]) expect(seActualiza(v(x))).toBe(false)
  })
  it('dice qué va a pasar, pagando', () => {
    const x = { v: este, monto: 120, pagando: true }
    expect(loQueVaAPasar({ ...x, siguen: [mayo, agosto], todos: true })).toBe('Éste queda pagado en $120. Los 2 que siguen, desde el 1 de mayo de 2027, pasan de $100 a $120.')
    expect(loQueVaAPasar({ ...x, siguen: [mayo], todos: true })).toBe('Éste queda pagado en $120. El que sigue, del 1 de mayo de 2027, pasa de $100 a $120.')
    expect(loQueVaAPasar({ ...x, siguen: [mayo, agosto], todos: false })).toBe('Éste queda pagado en $120. Los 2 que siguen no cambian.')
  })
  it('dice qué va a pasar, antes de pagar', () => {
    const x = { v: este, monto: 120, pagando: false }
    expect(loQueVaAPasar({ ...x, siguen: [mayo, agosto], todos: true })).toBe('Los 3 pagos, desde el 1 de febrero de 2027, pasan de $100 a $120.')
    expect(loQueVaAPasar({ ...x, siguen: [mayo, { ...agosto, monto: 110 }], todos: true })).toBe('Los 3 pagos, desde el 1 de febrero de 2027, pasan a $120.')
    expect(loQueVaAPasar({ ...x, siguen: [mayo], todos: false })).toBe('El del 1 de febrero de 2027 pasa de $100 a $120. El que sigue no cambia.')
    expect(loQueVaAPasar({ ...x, siguen: [], todos: false })).toBe('El del 1 de febrero de 2027 pasa de $100 a $120.')
  })
  it('la descripción no deja a la vista el monto viejo', () => {
    const d = 'Alquiler Ferretti · $ 12.093.961,88 · hasta 31/07/2030 (cuota 2/15)'
    expect(descripcionAlDia(d, 12093962)).toBe(d)
    expect(descripcionAlDia(d, 14500000)).toBe('Alquiler Ferretti · hasta 31/07/2030 (cuota 2/15)')
    expect(descripcionAlDia('Alquiler X · $ 1.000 (10/ha por mes) · hasta 31/07/2030', 2000)).toBe('Alquiler X · hasta 31/07/2030')
    const kg = 'Alquiler X · 70 kg de novillo · hasta 31/07/2030'
    expect(descripcionAlDia(kg, 300000)).toBe(kg)
    expect(descripcionAlDia('Gasoil · $ 500', 900)).toBe('Gasoil · $ 500')
  })
})
