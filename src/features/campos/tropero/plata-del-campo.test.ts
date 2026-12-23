import { describe, expect, it } from 'vitest'
import type { MovimientoConDetalle } from '@/features/analitica/api'
import { plataDelCampo, rangoDeMeses, tituloDelTramo } from './plata-del-campo'

const mov = (x: Partial<MovimientoConDetalle>) => ({ campo_id: 'a', tipo: 'gasto', estado: 'liquidado', monto: 100, fecha_devengo: '2026-03-01', fecha_vencimiento: null, fecha_cobro_pago: null, ...x }) as MovimientoConDetalle

describe('la plata de un campo que se va a eliminar', () => {
  const movs = [
    mov({ fecha_cobro_pago: '2026-03-10' }),
    mov({ fecha_cobro_pago: '2026-11-05', monto: 300 }),
    mov({ tipo: 'ingreso', fecha_cobro_pago: '2026-12-01', monto: 50 }),
    mov({ estado: 'pendiente', fecha_vencimiento: '2026-12-22' }),
    mov({ estado: 'pendiente', fecha_vencimiento: '2028-03-01', monto: 0 }),
    mov({ estado: 'anulado', monto: 999 }),
    mov({ campo_id: 'b', monto: 777, fecha_cobro_pago: '2020-01-01' }),
  ]

  it('separa lo pagado de lo que falta, sin lo anulado ni lo de otro campo', () => {
    const { pagado, falta } = plataDelCampo(movs, 'a', '2026-12-23')
    expect(pagado).toEqual({ cuantos: 3, sale: 400, entra: 50, sinPesos: 0, vencidos: 0, desde: '2026-03-10', hasta: '2026-12-01' })
    expect(falta).toEqual({ cuantos: 2, sale: 100, entra: 0, sinPesos: 1, vencidos: 1, desde: '2026-12-22', hasta: '2028-03-01' })
  })

  it('un campo sin plata no tiene nada que preguntar', () => {
    const { pagado, falta } = plataDelCampo(movs, 'c', '2026-12-23')
    expect([pagado.cuantos, falta.cuantos, pagado.desde]).toEqual([0, 0, null])
  })

  it('dice desde y hasta cuándo sin repetir', () => {
    expect(rangoDeMeses('2026-12-01', '2026-12-31')).toBe('Diciembre de 2026')
    expect(rangoDeMeses('2026-03-10', '2026-12-01')).toBe('Marzo a diciembre de 2026')
    expect(rangoDeMeses('2026-11-01', '2030-05-01')).toBe('Noviembre de 2026 a mayo de 2030')
    expect(rangoDeMeses(null, null)).toBe('')
  })

  it('nombra lo que es: pagar, cobrar o las dos', () => {
    expect(tituloDelTramo(movs, 'a', 'pagado')).toBe('Lo que ya pagaste y cobraste')
    expect(tituloDelTramo(movs, 'a', 'falta')).toBe('Lo que falta pagar')
    expect(tituloDelTramo([mov({ tipo: 'ingreso', estado: 'pendiente' })], 'a', 'falta')).toBe('Lo que falta cobrar')
  })
})
