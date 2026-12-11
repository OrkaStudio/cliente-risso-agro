import { DESDE_EL_PRINCIPIO, periodoEntre, periodos, type Periodo } from './plata'

/**
 * Los filtros de Plata › Movimientos que viajan en la dirección (TRA-01): el período,
 * salió o entró, la categoría (el chip «Solo …» de «Ver cada compra») y la búsqueda.
 * La dirección sigue a la pantalla: lo que se saca se borra y lo que se cambia se
 * reescribe, para que recargar no traiga de vuelta un filtro que ya no está.
 */
export type Tipo = 'todo' | 'gasto' | 'ingreso'
export type FiltrosMovimientos = { periodo: Periodo | null; tipo: Tipo; categoria: string | null; q: string }

const ES_FECHA = /^\d{4}-\d{2}-\d{2}$/

/** El período que pide la dirección; `null` si no pide ninguno (la pantalla elige el suyo). */
export function periodoDeLaUrl(params: URLSearchParams, hoy: string): Periodo | null {
  const r = params.get('rango')
  const desde = params.get('desde') ?? ''
  const hasta = params.get('hasta') ?? ''
  const todos = periodos(hoy)
  if (r === 'fechas' && ES_FECHA.test(desde) && ES_FECHA.test(hasta)) return periodoEntre(desde, hasta, hoy)
  if (r === '12m') return todos[0]!
  if (r === 'campana') return todos[1]!
  if (r === 'pasada') return todos[2]!
  if (r === 'todo') return periodoEntre(DESDE_EL_PRINCIPIO, hoy, hoy)
  if (r === 'anio') return periodoEntre(`${hoy.slice(0, 4)}-01-01`, hoy, hoy)
  if (r === 'mes') return periodoEntre(`${hoy.slice(0, 7)}-01`, hoy, hoy)
  return null
}

/** Los filtros que trae la dirección al abrir la pantalla. */
export function filtrosDeLaUrl(params: URLSearchParams, hoy: string): FiltrosMovimientos {
  const t = params.get('tipo')
  return {
    periodo: periodoDeLaUrl(params, hoy),
    tipo: t === 'gasto' || t === 'ingreso' ? t : 'todo',
    categoria: params.get('categoria') || null,
    q: params.get('q') ?? '',
  }
}

/**
 * Cómo se escribe un período en la dirección. Los que terminan hoy se guardan por su
 * nombre («todo», «anio», «mes»), así recargar otro día sigue siendo «este mes» y no
 * el mes de cuando se eligió.
 */
function rangoEnLaUrl(p: Periodo, hoy: string): [string, string][] {
  if (p.clave === 'doce') return [['rango', '12m']]
  if (p.clave === 'campana' || p.clave === 'pasada') return [['rango', p.clave]]
  if (p.hasta === hoy) {
    if (p.desde <= DESDE_EL_PRINCIPIO) return [['rango', 'todo']]
    if (p.desde === `${hoy.slice(0, 4)}-01-01`) return [['rango', 'anio']]
    if (p.desde === `${hoy.slice(0, 7)}-01`) return [['rango', 'mes']]
  }
  return [
    ['rango', 'fechas'],
    ['desde', p.desde],
    ['hasta', p.hasta],
  ]
}

/**
 * La dirección con los filtros cambiados. Sólo toca lo que viene en `cambio`: lo demás
 * (el campo de la barra, «nuevos») queda como estaba. Un filtro sacado (categoría `null`,
 * tipo «todo», búsqueda vacía, período `null`) se borra de la dirección.
 */
export function conFiltros(actual: URLSearchParams, cambio: Partial<FiltrosMovimientos>, hoy: string): URLSearchParams {
  const p = new URLSearchParams(actual)
  if ('periodo' in cambio) {
    p.delete('rango')
    p.delete('desde')
    p.delete('hasta')
    if (cambio.periodo) for (const [k, v] of rangoEnLaUrl(cambio.periodo, hoy)) p.set(k, v)
  }
  if (cambio.tipo !== undefined) {
    if (cambio.tipo === 'todo') p.delete('tipo')
    else p.set('tipo', cambio.tipo)
  }
  if ('categoria' in cambio) {
    if (cambio.categoria) p.set('categoria', cambio.categoria)
    else p.delete('categoria')
  }
  if (cambio.q !== undefined) {
    if (cambio.q.trim()) p.set('q', cambio.q)
    else p.delete('q')
  }
  return p
}
