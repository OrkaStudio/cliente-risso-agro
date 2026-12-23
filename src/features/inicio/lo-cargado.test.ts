import { describe, expect, it } from 'vitest'
import { bajadaCargado, loCargado, nombreDelDia, nuevas, porDia, type Crudo, type EventoCrudo } from './lo-cargado'

const FRAN = 'u-fran'
const YO = 'u-lau'
const C1 = 'campo-1'
const ev = (x: Partial<EventoCrudo>): EventoCrudo => ({ id: crypto.randomUUID(), tipo: 'alta', datos: null, nota: null, created_at: '2026-12-07T13:42:00Z', created_by: FRAN, canal: 'whatsapp', animal_id: crypto.randomUUID(), categoria: 'vaca', potreroId: 'p-2b', potrero: '2B', campoId: C1, ...x })
const vacio: Crudo = { eventos: [], observaciones: [], lluvias: [], movimientos: [], labores: [] }

describe('loCargado', () => {
  it('junta las bajas de una misma venta y dice cuántas salieron, no cuántas se pidieron', () => {
    const venta = { tipo: 'baja', datos: { motivo: 'venta' } }
    const r = loCargado({ ...vacio, eventos: [ev(venta), ev(venta)] }, null)
    expect(r).toHaveLength(1)
    expect(r[0]!.titulo).toBe('Se vendieron 2 vacas del 2B')
    expect(r[0]!.destino).toEqual({ a: 'potrero', id: 'p-2b', campoId: C1 })
    expect(r[0]!.canal).toBe('whatsapp')
  })

  it('una muerte sola lleva a la ficha del animal y va en rojo', () => {
    const e = ev({ tipo: 'baja', datos: { motivo: 'muerte' } })
    const [r] = loCargado({ ...vacio, eventos: [e] }, null)
    expect(r!.titulo).toBe('Murió 1 vaca en el 2B')
    expect(r!.tono).toBe('mal')
    expect(r!.destino).toEqual({ a: 'animal', id: e.animal_id })
  })

  it('las altas y los pases de potrero', () => {
    const r = loCargado({ ...vacio, eventos: [ev({}), ev({}), ev({ tipo: 'movimiento', created_at: '2026-12-07T12:00:00Z', datos: { potrero_origen: '1A', potrero_destino: '2B', potrero_destino_id: 'p-2b' } })] }, null)
    expect(r.map((x) => x.titulo)).toEqual(['Entraron 2 vacas en el 2B', 'Pasó 1 vaca del 1A al 2B'])
  })

  it('la plata: gasto, deuda con su vencimiento, cobro y a cobrar, sin reintegros', () => {
    const m = (tipo: string, estado: string, monto: number, descripcion: string, venc: string | null = null) => ({ id: descripcion, created_at: '2026-12-07T13:00:00Z', created_by: FRAN, canal: 'whatsapp', tipo, estado, monto, descripcion, contraparte: null, fecha_vencimiento: venc, campoId: C1 })
    const r = loCargado({ ...vacio, movimientos: [m('gasto', 'pagado', 45000, 'Gasoil'), m('gasto', 'pendiente', 120000, 'Siembra', '2026-12-17'), m('ingreso', 'cobrado', 900000, 'Venta'), m('ingreso', 'pendiente', 300000, 'Saldo', '2026-12-14'), m('gasto', 'anulado', 1, 'Borrado')] }, null)
    expect(r.map((x) => `${x.titulo} ${x.monto?.texto}`)).toEqual(['Gasto · Gasoil $45.000', 'Deuda · Siembra $120.000', 'Cobro · Venta +$900.000', 'A cobrar · Saldo +$300.000'])
    expect(r[1]!.detalle).toBe('Vence el 17/12')
    expect(r[1]!.destino).toEqual({ a: 'pago', id: 'Siembra' })
    expect(r[3]!.detalle).toBe('Se cobra el 14/12')
    expect(r.some((x) => /reintegro/i.test(x.titulo))).toBe(false)
  })

  it('un alquiler cargado de una vez es una sola fila, con cuántos pagos son y el primero', () => {
    const cuota = (n: number, venc: string) => ({ id: `c${n}`, created_at: '2026-12-21T13:00:00Z', created_by: FRAN, canal: 'app', tipo: 'gasto', estado: 'pendiente', monto: 0, descripcion: `Alquiler La Loma · 4.200 kg de novillo (60/ha por semestre) · hasta 31/12/2028 (cuota ${n}/3)`, contraparte: null, fecha_vencimiento: venc, campoId: C1 })
    const r = loCargado({ ...vacio, movimientos: [cuota(2, '2027-06-30'), cuota(1, '2026-12-31'), cuota(3, '2027-12-31')] }, null)
    expect(r.map((x) => [x.titulo, x.monto?.texto, x.detalle, x.movId])).toEqual([['Deuda · Alquiler La Loma', '4.200 kg', '3 pagos, desde el 31/12', 'c1']])
  })

  it('la recorrida con el eléctrico cortado lo dice en el título', () => {
    const [r] = loCargado({ ...vacio, observaciones: [{ id: 'o', created_at: '2026-12-07T13:38:00Z', created_by: FRAN, canal: 'whatsapp', pasto: 'normal', agua: null, electrico: 'cortado', novedad: 'se cayó un poste', potreroId: 'p-2b', potrero: '2B', campoId: C1 }] }, null)
    expect(r!.titulo).toBe('Eléctrico cortado en el 2B')
    expect(r!.detalle).toBe('pasto normal · «se cayó un poste»')
    expect(r!.tono).toBe('mal')
  })

  it('con un campo elegido, sólo lo de ese campo y lo que no es de ninguno', () => {
    const r = loCargado({ ...vacio, eventos: [ev({}), ev({ campoId: 'otro', created_at: '2026-12-07T10:00:00Z' })], lluvias: [{ id: 'l', created_at: '2026-12-07T11:00:00Z', created_by: null, canal: 'app', mm: 17, campoId: null, campo: null }] }, C1)
    expect(r.map((x) => x.titulo)).toEqual(['Entró 1 vaca en el 2B', 'Llovieron 17 mm'])
  })
})

describe('días y nuevas', () => {
  it('nombra el día', () => {
    expect(nombreDelDia('2026-12-07', '2026-12-07')).toBe('Hoy')
    expect(nombreDelDia('2026-12-06', '2026-12-07')).toBe('Ayer')
    expect(nombreDelDia('2026-12-03', '2026-12-07')).toBe('El jueves')
    expect(nombreDelDia('2026-11-28', '2026-12-07')).toBe('El 28/11')
  })

  it('agrupa por el día argentino: a las 23 h del domingo sigue siendo domingo', () => {
    const r = loCargado({ ...vacio, eventos: [ev({ created_at: '2026-12-07T13:00:00Z' }), ev({ created_at: '2026-12-07T02:00:00Z' })] }, null)
    expect(porDia(r, '2026-12-07').map((g) => g.nombre)).toEqual(['Hoy', 'Ayer'])
  })

  it('lo propio no cuenta como nuevo; lo de antes de la visita tampoco', () => {
    const r = loCargado({ ...vacio, eventos: [ev({}), ev({ created_by: YO, created_at: '2026-12-07T14:00:00Z' }), ev({ created_at: '2026-12-05T10:00:00Z' })] }, null)
    expect(nuevas(r, '2026-12-06T12:00:00Z', YO)).toBe(1)
    expect(bajadaCargado(r, '2026-12-06T12:00:00Z', YO, '2026-12-07')).toBe('1 nueva desde ayer')
    expect(bajadaCargado(r, '2026-12-07T15:00:00Z', YO, '2026-12-07')).toBe('Nada nuevo hace un rato')
    expect(bajadaCargado(r, null, YO, '2026-12-07')).toBe('Los últimos 7 días')
    expect(bajadaCargado([], null, YO, '2026-12-07')).toBe('Nada en los últimos 7 días')
  })
})
