import { describe, expect, it } from 'vitest'
import { MOTIVOS as DE_LA_APP } from '../../../../src/features/cobro/plan/rechazo'
import { avisoResultado, confirmarCuanto, elegirMotivo, esDelPlan, leerBotonFoto, leerBotonPago, leerEquipo, leerMonto, MOTIVOS, paraRevisar } from './comprobante.ts'

const C = { orden: '00000000-0000-4000-8000-000000000001', intento: '1798000000000000', empresa: 'La Porteña', monto: 253_500, aCuenta: 0 }

describe('comprobante por WhatsApp', () => {
  it('los motivos son los mismos que muestra la app', () => expect([...MOTIVOS]).toEqual([...DE_LA_APP]))
  it('lee el equipo y descarta lo mal escrito', () => {
    expect(leerEquipo('Lau: +54 9 11 0000-0001, Fran:5491100000002,,sin numero')).toEqual([{ nombre: 'Lau', telefono: '5491100000001' }, { nombre: 'Fran', telefono: '5491100000002' }])
    expect(leerEquipo(undefined)).toEqual([])
  })
  it('todos los botones se vuelven a leer y entran en los topes de WhatsApp', () => {
    const m = [paraRevisar(C), elegirMotivo(C), confirmarCuanto(C, 203_500.5), confirmarCuanto(C, 260_000)]
    for (const b of m.flatMap((x) => x.botones ?? [])) { expect(leerBotonPago(b.id)?.orden).toBe(C.orden); expect(b.titulo.length).toBeLessThanOrEqual(20) }
    for (const f of m.flatMap((x) => x.lista?.filas ?? [])) { expect(leerBotonPago(f.id)?.intento).toBe(C.intento); expect(f.titulo.length).toBeLessThanOrEqual(24); expect((f.detalle ?? '').length).toBeLessThanOrEqual(72) }
    for (const b of esDelPlan(C.orden, 1).botones!) { expect(leerBotonFoto(b.id)?.mensajeId).toBe(C.orden); expect(b.titulo.length).toBeLessThanOrEqual(20) }
    expect(leerBotonPago('waop|1')).toBeNull()
  })
  it('un monto es sólo un monto', () => {
    for (const [t, n] of [['203.500', 203_500], ['$ 203500', 203_500], ['203.500,50', 203_500.5], ['203 mil', 203_000], ['203,5 mil', 203_500]] as const) expect(leerMonto(t)).toBe(n)
    for (const t of ['compré 10 vacas', '0', '203.50', '20 mm en la Porteña', '', '-5']) expect(leerMonto(t)).toBeNull()
  })
  it('si faltó, pide la diferencia; contando lo que ya había llegado', () => {
    expect(confirmarCuanto(C, 203_500).texto).toContain('faltan *$50.000*')
    expect(confirmarCuanto({ ...C, aCuenta: 203_500 }, 50_000).texto).toContain('queda completo')
    expect(confirmarCuanto(C, 260_000).texto).toContain('Sobran $6.500')
  })
  it('al dueño le dice qué hacer', () => {
    const r = { estado: 'rechazada', motivo: 'monto', monto: 253_500, aCuenta: 203_500, pagadoHasta: null, fundador: null }
    expect(avisoResultado(r).texto).toContain('$50.000')
    expect(avisoResultado(r).enlace?.url).toContain('transferencia=ver')
    expect(avisoResultado({ ...r, estado: 'confirmada', pagadoHasta: '2027-12-23T15:00:00Z', fundador: 38 }).texto).toMatch(/23 de diciembre de 2027[\s\S]*N° 38/)
  })
})
