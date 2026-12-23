// Preguntas sobre un campo que ya no está (Lau, 23/12): el bot no avisa que se eliminó, pero si preguntan por él,
// sus animales o su plata contesta con lo que se guardó y dice lo que se borró. Nunca un $0 que parezca un dato.
import type { CampoEliminado } from '../_shared/wa/tipos.ts'
import { nivelDe, veSeccion, type Niveles } from '../_shared/wa/permisos.ts'
import * as store from './asistente-store.ts'
import type { Vinculo } from './db.ts'

const dia = (iso: string) => iso.split('-').reverse().join('/')
const pesos = (n: number) => '$' + n.toLocaleString('es-AR', { maximumFractionDigits: 2 })
export const seElimino = (e: CampoEliminado) => ({ campo: e.nombre, eliminado_el: dia(e.fecha) })

/** Los animales que tenía: cuántos pasaron y dónde están hoy (pudieron moverse o venderse después). */
export async function animalesDelEliminado(v: Vinculo, e: CampoEliminado) {
  if (e.animales === null) return { animales: 'no_tenia', como_decirlo: 'Al eliminarlo no tenía animales.' }
  if (e.animales === 'borrados') return { animales: 'borrados', como_decirlo: 'Sus animales se borraron al eliminar el campo: no están en otro lado. No digas 0 como si nunca hubiera tenido.' }
  const filas = await store.leerDatos(v, 'hacienda', tx => tx<{ activo: boolean; campo: string | null; potrero: string | null; categoria: string; cabezas: number }[]>`
    select a.estado::text='activo' as activo,c.nombre as campo,p.nombre as potrero,a.categoria::text as categoria,count(*)::int as cabezas
    from animal a left join potrero p on p.id=a.potrero_id left join campo c on c.id=p.campo_id
    where a.empresa_id=${v.empresa_id} and exists(select 1 from evento ev where ev.animal_id=a.id and ev.empresa_id=a.empresa_id and ev.tipo::text='movimiento' and ev.datos->>'campo_eliminado'=${e.nombre})
    group by 1,2,3,4 order by 5 desc`)
  const suma = (xs: { cabezas: number }[]) => xs.reduce((n, x) => n + x.cabezas, 0)
  const lugares = new Map<string, { campo: string | null; potrero: string | null; cabezas: number; categorias: Record<string, number> }>()
  for (const f of filas.filter(f => f.activo)) {
    const k = `${f.campo}|${f.potrero}`, l = lugares.get(k) ?? { campo: f.campo, potrero: f.potrero, cabezas: 0, categorias: {} }
    l.cabezas += f.cabezas; l.categorias[f.categoria] = f.cabezas; lugares.set(k, l)
  }
  const bajas = suma(filas.filter(f => !f.activo))
  return { animales: 'pasados_a_otro_campo', pasaron: suma(filas), donde_estan_hoy: [...lugares.values()], ...(bajas ? { ya_no_estan: bajas } : {}),
    como_decirlo: 'Cuántos pasaron y dónde están hoy (potrero y campo). ya_no_estan son los que después se vendieron, murieron o se dieron de baja.' }
}

/** La plata guardada de ese campo: la del período y toda, y qué se borró. Lo pendiente va aparte, con sus referencias. */
export async function plataDelEliminado(v: Vinculo, e: CampoEliminado, desde: string, hasta: string) {
  const filas = await store.leerDatos(v, 'plata', tx => tx<{ tipo: string; estado: string; n: number; total: number; n_periodo: number; total_periodo: number }[]>`
    select tipo::text as tipo,estado::text as estado,count(*)::int as n,sum(monto)::float8 as total,
      count(*) filter (where fecha_devengo between ${desde}::date and ${hasta}::date)::int as n_periodo,
      coalesce(sum(monto) filter (where fecha_devengo between ${desde}::date and ${hasta}::date),0)::float8 as total_periodo
    from movimiento_financiero where empresa_id=${v.empresa_id} and campo_id is null and campo_eliminado=${e.nombre} and estado::text in ('liquidado','pendiente') group by 1,2`)
  const de = (tipo: string, estado: string) => { const f = filas.find(x => x.tipo === tipo && x.estado === estado); return f ? { periodo: pesos(f.total_periodo), en_total: pesos(f.total), movimientos: f.n } : undefined }
  const borrado = [e.pagado === 'borrar' ? 'lo ya pagado y cobrado' : null, e.pendiente === 'borrar' ? 'lo que faltaba pagar y cobrar' : null].filter(Boolean)
  return { hay: filas.length > 0, periodo: `${dia(desde)} al ${dia(hasta)}`,
    pagado: de('gasto', 'liquidado'), cobrado: de('ingreso', 'liquidado'), falta_pagar: de('gasto', 'pendiente'), falta_cobrar: de('ingreso', 'pendiente'),
    ...(borrado.length ? { se_borro_al_eliminarlo: borrado.join(' y ') } : {}),
    como_decirlo: 'Contestá sólo lo que preguntó. Si en el período no hay nada pero en_total sí, decí el total. Si algo se borró, decilo; no digas $0. Un renglón ausente es que no hay de eso.' }
}

/** La respuesta a una consulta por un campo eliminado, con el permiso de quien pregunta. */
export async function consultaEliminado(v: Vinculo, niveles: Niveles, e: CampoEliminado, tipo: string, p: { desde: string; hasta: string; pagos: () => Promise<unknown[]> }) {
  const base = { estado: 'campo_eliminado', ...seElimino(e) }
  if (tipo === 'hacienda') return veSeccion(niveles, 'hacienda') ? { ...base, ...await animalesDelEliminado(v, e) } : { estado: 'sin_permiso' }
  if (tipo === 'gastos' || tipo === 'vencimientos') {
    if (!veSeccion(niveles, 'plata')) return { estado: 'sin_permiso' }
    const [plata, pagos] = await Promise.all([plataDelEliminado(v, e, p.desde, p.hasta), p.pagos()])
    return { ...base, plata, pagos, ...(pagos.length ? { nota: nivelDe(niveles, 'plata') === 'carga' ? 'Con su referencia se marcan con pago_hecho, como cualquier otro.' : 'Lo marca quien anota la plata.' } : {}) }
  }
  return { ...base, detalle: 'Las lluvias, recorridas, observaciones y tareas de ese campo se borraron con él. Decilo en una línea y ofrecé los campos que tiene.' }
}
