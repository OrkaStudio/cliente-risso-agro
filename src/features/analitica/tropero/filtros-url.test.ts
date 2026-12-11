import { describe, expect, it } from 'vitest'

import { conFiltros, filtrosDeLaUrl } from './filtros-url'
import { DESDE_EL_PRINCIPIO, periodoEntre, periodos } from './plata'

const HOY = '2026-12-11'
const url = (s: string) => new URLSearchParams(s)
/** La dirección como texto, sin importar el orden de los parámetros. */
const ordenada = (p: URLSearchParams) => [...p].map(([k, v]) => `${k}=${v}`).sort().join('&')

describe('Movimientos: los filtros en la dirección (TRA-01)', () => {
  it('lee lo que trae «Ver cada compra»', () => {
    const f = filtrosDeLaUrl(url('rango=12m&tipo=gasto&categoria=Combustible&campo=c1'), HOY)
    expect(f.periodo?.clave).toBe('doce')
    expect(f.tipo).toBe('gasto')
    expect(f.categoria).toBe('Combustible')
    expect(f.q).toBe('')
  })

  it('sin nada en la dirección no pide filtros', () => {
    expect(filtrosDeLaUrl(url(''), HOY)).toEqual({ periodo: null, tipo: 'todo', categoria: null, q: '' })
    // Un tipo que no existe o una categoría vacía tampoco filtran.
    expect(filtrosDeLaUrl(url('tipo=otro&categoria='), HOY)).toMatchObject({ tipo: 'todo', categoria: null })
  })

  it('sacar el chip «Solo …» borra la categoría de la dirección y deja el resto', () => {
    const p = conFiltros(url('rango=12m&tipo=gasto&categoria=Combustible&campo=c1'), { categoria: null }, HOY)
    expect(p.has('categoria')).toBe(false)
    expect(ordenada(p)).toBe('campo=c1&rango=12m&tipo=gasto')
    // Al recargar, el chip no vuelve.
    expect(filtrosDeLaUrl(p, HOY).categoria).toBeNull()
  })

  it('«Todo» en salió o entró borra el tipo; elegir otro lo reescribe', () => {
    expect(ordenada(conFiltros(url('tipo=gasto&campo=c1'), { tipo: 'todo' }, HOY))).toBe('campo=c1')
    expect(ordenada(conFiltros(url('tipo=gasto'), { tipo: 'ingreso' }, HOY))).toBe('tipo=ingreso')
  })

  it('«Sacar los filtros» borra tipo, categoría y búsqueda juntos', () => {
    const p = conFiltros(url('rango=12m&tipo=gasto&categoria=Combustible&q=gasoil&campo=c1'), { tipo: 'todo', categoria: null, q: '' }, HOY)
    expect(ordenada(p)).toBe('campo=c1&rango=12m')
  })

  it('la búsqueda se escribe y, vacía, se borra', () => {
    expect(conFiltros(url('q=viejo'), { q: 'nuevo' }, HOY).get('q')).toBe('nuevo')
    expect(conFiltros(url('q=viejo'), { q: '  ' }, HOY).has('q')).toBe(false)
  })

  it('cambiar el período reescribe el rango y no deja fechas viejas', () => {
    const todos = periodos(HOY)
    // De unas fechas a mano a la campaña: se van desde y hasta.
    const a = conFiltros(url('rango=fechas&desde=2026-09-01&hasta=2026-09-30&campo=c1'), { periodo: todos[1]! }, HOY)
    expect(ordenada(a)).toBe('campo=c1&rango=campana')
    // De 12 meses a unas fechas a mano.
    const b = conFiltros(url('rango=12m'), { periodo: periodoEntre('2026-09-01', '2026-09-30', HOY) }, HOY)
    expect(ordenada(b)).toBe('desde=2026-09-01&hasta=2026-09-30&rango=fechas')
    expect(filtrosDeLaUrl(b, HOY).periodo).toMatchObject({ desde: '2026-09-01', hasta: '2026-09-30' })
  })

  it('los períodos que terminan hoy van por su nombre, y recargar otro día los respeta', () => {
    const conPeriodo = (desde: string) => conFiltros(url('rango=12m'), { periodo: periodoEntre(desde, HOY, HOY) }, HOY).get('rango')
    expect(conPeriodo(DESDE_EL_PRINCIPIO)).toBe('todo')
    expect(conPeriodo('2026-01-01')).toBe('anio')
    expect(conPeriodo('2026-12-01')).toBe('mes')
    expect(conFiltros(url(''), { periodo: periodos(HOY)[0]! }, HOY).get('rango')).toBe('12m')
    // «Este mes» elegido hoy, recargado en enero, sigue siendo este mes.
    expect(filtrosDeLaUrl(url('rango=mes'), '2027-01-05').periodo).toMatchObject({ desde: '2027-01-01', hasta: '2027-01-05' })
  })

  it('ida y vuelta: lo que se escribe es lo que se lee', () => {
    for (const p of [...periodos(HOY), periodoEntre(DESDE_EL_PRINCIPIO, HOY, HOY), periodoEntre('2026-03-10', '2026-04-02', HOY)]) {
      const leido = filtrosDeLaUrl(conFiltros(url(''), { periodo: p }, HOY), HOY).periodo
      expect(leido).toMatchObject({ desde: p.desde, hasta: p.hasta })
    }
  })

  it('no toca lo que no se cambia', () => {
    expect(ordenada(conFiltros(url('nuevos=1&campo=c1&categoria=Sanidad'), { q: 'x' }, HOY))).toBe('campo=c1&categoria=Sanidad&nuevos=1&q=x')
  })
})
