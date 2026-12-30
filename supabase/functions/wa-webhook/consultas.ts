// Las consultas que contesta el servidor con los datos de hoy, sin modelo (ronda 9), y sus botones `wac|…`.
// Leen y escriben como la persona (comoUsuario: decide la RLS). Los totales salen de todas las filas, nunca de una lista
// recortada. Un botón viejo contesta con lo que hay ahora o dice que ya se resolvió. Lo que cambia algo revisa el estado
// en el mismo UPDATE y deja «Deshacer».
import { climaSemana, puntoCampo } from '../_shared/wa/clima-semana.ts'
import { avisosAbiertos, listaMarcar, senalesDe, textoNovedades, textoPotrero, textoTodosLosAvisos, type Observacion, type OpcionesAvisos } from '../_shared/wa/consulta-avisos.ts'
import { CULTIVOS, pluralAnimal, textoCategorias, textoPotreros, textoSembrado, textoTotal, type FilaAnimales, type FilaCultivo } from '../_shared/wa/consulta-hacienda.ts'
import type { Consulta } from '../_shared/wa/consulta-pedida.ts'
import { agrupar, duplicados, listaCobre, listaCuotas, listaPague, nombreMov, pagoNombrado, preguntaMonto, recorte, separar, textoCobrar, textoDuplicado, textoGasto, textoPagar, textoPagos, textoSinPrecio, type MovPlata, type OpcionesPlata } from '../_shared/wa/consulta-plata.ts'
import { nivelDe, soloManda, veSeccion, type Niveles, type Seccion } from '../_shared/wa/permisos.ts'
import { textoLluviaDias, textoLluviaPaso, textoLluviaViene, type LluviaCampo, type OpcionesLluvia } from '../_shared/wa/respuesta-lluvia.ts'
import { ddmm, esFecha, pesos, sumarDias } from '../_shared/wa/texto.ts'
import { campoEliminado } from '../_shared/wa/resolver.ts'
import type { Contexto, Mensaje } from '../_shared/wa/tipos.ts'
import type { SemanaCampo } from '../_shared/wa/semanal.ts'
import { deshacerVigente } from '../_shared/wa/avisos-diarios.ts'
import { conAlcance } from './asistente-store.ts'
import { comoUsuario, sql, type Vinculo } from './db.ts'

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
const ids = (s: string | undefined) => (s ?? '').split(',').filter((x) => UUID.test(x))
const YA_NO: Mensaje = { texto: 'Eso cambió desde que te mandé el botón. Preguntame de nuevo y te digo cómo está.' }
const SIN_PERMISO: Mensaje = { texto: 'Eso lo cambia el dueño de la cuenta o quien tenga permiso para cargarlo.' }
export type TareaPedida = { descripcion: string; campo: string; potrero?: string; responsable?: string; vencimiento?: string }
export type IoConsultas = { crearTarea: (t: TareaPedida) => Promise<Mensaje>; fetcher?: typeof fetch }

const nivelesDe = (v: Vinculo) => conAlcance(v, async (_tx, n) => n)
const campoDe = (ctx: Contexto, id?: string | null) => { const c = id ? ctx.campos.find((x) => x.id === id) : null; return c ? { id: c.id, nombre: c.nombre } : null }
const refCampo = (ctx: Contexto, s?: string) => s && s !== 'todos' ? campoDe(ctx, s) : null

/** Quien no ve una sección: se dice simple y se ofrece lo que sí puede. */
function noVe(n: Niveles, s: Seccion): Mensaje {
  if (s === 'plata') return soloManda(n, s) ? { texto: 'Los pagos los ve el dueño de la cuenta.\n\nSi tenés una boleta, mandame la foto y se la paso.', botones: [{ id: 'waop|Quiero mandar una boleta', titulo: 'Mandar una boleta' }] }
    : { texto: 'Los pagos los ve el dueño de la cuenta.' }
  if (s === 'campos') return soloManda(n, s) ? { texto: 'Eso lo ve el dueño de la cuenta. Vos podés avisarme lo que ves en la recorrida.', botones: [{ id: 'waop|Quiero avisar algo del campo', titulo: 'Avisar algo' }] } : { texto: 'Eso lo ve el dueño de la cuenta.' }
  return { texto: 'Los animales los ve el dueño de la cuenta.' }
}

// ── Lecturas ────────────────────────────────────────────────────────────────────────────────────────────────────
/** Todo lo pendiente y lo pagado de los últimos 60 días. Sin tope: con uno, el total daba mal. */
export const leerMovimientos = (v: Vinculo, hoy: string) => comoUsuario(v, (tx) => tx<MovPlata[]>`
  select m.id, m.tipo::text as tipo, m.estado::text as estado, m.monto::float8 as monto, m.descripcion, m.contraparte, c.nombre as categoria, coalesce(ca.nombre, m.campo_eliminado || ' (eliminado)') as campo, m.campo_id,
    coalesce(m.fecha_vencimiento, m.fecha_devengo)::text as vence, m.fecha_devengo::text as fecha, m.fecha_cobro_pago::text as pagado, m.serie_id::text as serie
  from movimiento_financiero m left join categoria_movimiento c on c.id = m.categoria_id left join campo ca on ca.id = m.campo_id
  where m.empresa_id = ${v.empresa_id} and (m.estado::text = 'pendiente' or (m.estado::text = 'liquidado' and m.fecha_cobro_pago >= ${hoy}::date - 60))
  order by vence, m.id`)
/** Los grupos que alguien de la cuenta ya dijo que son pagos distintos: el último toque de cada uno vale. */
async function marcadasDistintas(v: Vinculo): Promise<Set<string>> {
  const filas = await sql<{ id: string }[]>`select x.id from (select coalesce(cuerpo #>> '{interactive,button_reply,id}', cuerpo #>> '{interactive,list_reply,id}') as id, created_at
    from wa_mensaje where empresa_id = ${v.empresa_id} and direccion = 'entrante' and created_at >= now() - interval '1 year') x
    where x.id like 'wac|distintas|%' or x.id like 'wac|iguales|%' order by x.created_at`
  const s = new Set<string>()
  for (const { id } of filas) { const [, que, clave] = id.split('|'); if (que === 'distintas') s.add(clave); else s.delete(clave) }
  return s
}
export async function datosPlata(v: Vinculo, ctx: Contexto, hoy: string, n: Niveles, campoId?: string | null) {
  const [ms, distintas] = await Promise.all([leerMovimientos(v, hoy), marcadasDistintas(v)])
  const o: OpcionesPlata = { hoy, campo: campoDe(ctx, campoId), variosCampos: ctx.campos.length > 1 || ms.some((m) => !m.campo_id && m.campo), puedeCargar: nivelDe(n, 'plata') === 'carga', duplicados: duplicados(ms, distintas) }
  return { ms, o }
}
/** La última observación de cada potrero (la que manda en la app), con lo que se marcó sobre ella. */
export const leerObservaciones = (v: Vinculo, veHacienda: boolean, potreroId: string | null = null) => comoUsuario(v, (tx) => tx<Observacion[]>`
  with u as (select distinct on (o.potrero_id) o.* from observacion_potrero o where o.empresa_id = ${v.empresa_id} and (${potreroId}::uuid is null or o.potrero_id = ${potreroId}::uuid)
    order by o.potrero_id, o.created_at desc)
  select u.id, u.potrero_id, p.nombre as potrero, p.campo_id, c.nombre as campo, r.fecha::text as fecha, u.agua::text as agua, u.pasto::text as pasto, u.electrico::text as electrico,
    u.cultivo::text as cultivo, coalesce(u.en_tratamiento, false) as en_tratamiento, u.conteo, u.conteo_de, u.conteo_categoria::text as conteo_categoria, nullif(btrim(u.novedad), '') as novedad,
    case when ${veHacienda}::boolean then coalesce((select s.cabezas from v_stock_potrero s where s.potrero_id = u.potrero_id and s.empresa_id = u.empresa_id), 0)::int end as cabezas,
    coalesce((select jsonb_agg(jsonb_build_object('tipo', m.tipo_senal, 'estado', m.estado, 'fecha', to_char(m.created_at at time zone 'America/Argentina/Buenos_Aires', 'YYYY-MM-DD'),
      'quien', case when m.created_by = ${v.user_id} then 'Vos' else (select split_part(n.nombre, ' ', 1) from nombres_de_empresa() n where n.user_id = m.created_by limit 1) end) order by m.created_at)
      from marca_senal m where m.observacion_id = u.id), '[]'::jsonb) as marcas
  from u join recorrida r on r.id = u.recorrida_id join potrero p on p.id = u.potrero_id join campo c on c.id = p.campo_id`)
const leerAnimales = (v: Vinculo) => comoUsuario(v, (tx) => tx<FilaAnimales[]>`
  select p.campo_id, c.nombre as campo, a.potrero_id, p.nombre as potrero, a.categoria::text as categoria, sum(a.cabezas)::int as n
  from v_composicion_potrero a left join potrero p on p.id = a.potrero_id left join campo c on c.id = p.campo_id
  where a.empresa_id = ${v.empresa_id} group by 1, 2, 3, 4, 5`)
const leerPotreros = (v: Vinculo, id: string | null = null) => comoUsuario(v, (tx) => tx<(FilaCultivo & { descanso: string | null })[]>`
  select p.id, p.nombre as potrero, p.campo_id, c.nombre as campo, p.estado_ciclo::text as estado, nullif(btrim(p.cultivo), '') as cultivo, p.hectareas::float8 as hectareas, p.descanso_desde::text as descanso
  from potrero p join campo c on c.id = p.campo_id where p.empresa_id = ${v.empresa_id} and (${id}::uuid is null or p.id = ${id}::uuid) order by c.nombre, p.nombre`)

// ── Lluvia ──────────────────────────────────────────────────────────────────────────────────────────────────────
/** El clima de la zona de cada campo. `null` si la persona no ve Campos. */
export async function datosLluvia(v: Vinculo, ctx: Contexto, hoy: string, n: Niveles, campoId?: string | null, fetcher: typeof fetch = fetch): Promise<{ filas: LluviaCampo[]; o: OpcionesLluvia }> {
  const { campos, cargadas } = await comoUsuario(v, async (tx) => ({
    campos: await tx<{ id: string; nombre: string; lat: number | null; lon: number | null; contorno: unknown }[]>`select id, nombre, (to_jsonb(c)->>'lat')::float8 as lat, (to_jsonb(c)->>'lon')::float8 as lon,
      to_jsonb(c)->'contorno' as contorno from campo c where empresa_id = ${v.empresa_id} and (${campoId ?? null}::uuid is null or id = ${campoId ?? null}::uuid) order by nombre`,
    cargadas: await tx<{ campo: string; fecha: string; mm: number }[]>`select c.nombre as campo, l.fecha::text as fecha, l.mm::float8 as mm from lluvia l join campo c on c.id = l.campo_id
      where l.empresa_id = ${v.empresa_id} and l.fuente = 'manual' and l.fecha between ${hoy}::date - 7 and ${hoy}::date and (${campoId ?? null}::uuid is null or c.id = ${campoId ?? null}::uuid) order by l.fecha`,
  }))
  const filas: LluviaCampo[] = [], sinUbicar: string[] = [], sinDatos: string[] = []
  // De a 10 a la vez: con muchos campos no se satura el servicio del clima.
  for (let i = 0; i < campos.length; i += 10) {
    const k = await Promise.all(campos.slice(i, i + 10).map(async (c) => ({ c, p: puntoCampo(c), k: puntoCampo(c) ? await climaSemana(puntoCampo(c)!, hoy, fetcher).catch(() => null) : null })))
    for (const x of k) {
      if (!x.p) sinUbicar.push(x.c.nombre)
      else if (!x.k) sinDatos.push(x.c.nombre)
      else filas.push({ campo: x.c.nombre, semana: x.k.semana.reduce((a, y) => a + y, 0), proximos: x.k.pronostico })
    }
  }
  return { filas, o: { hoy, variosCampos: ctx.campos.length > 1, puedeCargar: ['carga', 'solo_manda'].includes(nivelDe(n, 'campos')), campo: campoDe(ctx, campoId), sinUbicar, sinDatos, cargadas } }
}

// ── Las respuestas ──────────────────────────────────────────────────────────────────────────────────────────────
const opAvisos = (ctx: Contexto, hoy: string, n: Niveles): OpcionesAvisos => ({ hoy, variosCampos: ctx.campos.length > 1, puedeCargar: nivelDe(n, 'campos') === 'carga', puedeTarea: nivelDe(n, 'campos') === 'carga' })
const elegirCampo = (ctx: Contexto, pregunta: string, id: (campoId: string) => string): Mensaje => ({ texto: pregunta, lista: { boton: 'Elegir campo', filas: [
  ...ctx.campos.slice(0, 10).map((c) => ({ id: id(c.id), titulo: recorte(c.nombre, 24) }))] } })

async function potrero(v: Vinculo, ctx: Contexto, hoy: string, n: Niveles, id: string): Promise<Mensaje> {
  const veC = veSeccion(n, 'campos'), veH = veSeccion(n, 'hacienda')
  if (!veC && !veH) return noVe(n, 'campos')
  const [[p], obs, animales] = await Promise.all([leerPotreros(v, id), veC ? leerObservaciones(v, veH, id) : [], veH ? leerAnimales(v) : []])
  if (!p) return YA_NO
  return textoPotrero({ id: p.id, nombre: p.potrero, campo_id: p.campo_id, campo: p.campo, estado: veC ? p.estado : null, cultivo: p.cultivo, descanso: p.descanso,
    categorias: veH ? animales.filter((a) => a.potrero_id === id).map((a) => ({ categoria: a.categoria, n: a.n })) : null, obs: obs[0] ?? null }, opAvisos(ctx, hoy, n), pluralAnimal)
}
async function avisos(v: Vinculo, hoy: string, n: Niveles, campoId?: string | null) {
  const obs = (await leerObservaciones(v, veSeccion(n, 'hacienda'))).filter((x) => !campoId || x.campo_id === campoId)
  const u = [...obs].sort((a, b) => b.fecha.localeCompare(a.fecha))[0]
  return { as: avisosAbiertos(obs, hoy), ultima: u ? { campo: u.campo, fecha: u.fecha } : null }
}

/** Lo que el resumen semanal dice «para revisar», con la misma cuenta que el chat: así el botón abre justo eso. */
export async function paraRevisar(v: Vinculo, hoy: string): Promise<Pick<SemanaCampo, 'repetidos' | 'avisos'>> {
  const n = await nivelesDe(v)
  const [dups, av] = await Promise.all([
    veSeccion(n, 'plata') ? Promise.all([leerMovimientos(v, hoy), marcadasDistintas(v)]).then(([ms, distintas]) => duplicados(ms, distintas)) : [],
    veSeccion(n, 'campos') ? avisos(v, hoy, n).then((x) => x.as) : [],
  ])
  return {
    repetidos: dups.map((d) => ({ id: d.movs[0].id, misma: d.tipo === 'misma', veces: d.movs.length, gasto: d.movs[0].tipo === 'gasto', quien: d.movs.map((m) => m.contraparte?.trim()).find(Boolean) ?? null, monto: d.movs[0].monto, fecha: d.movs[0].fecha, pagada: !!d.pagada })),
    avisos: av.map((a) => ({ potreroId: a.obs.potrero_id, potrero: a.obs.potrero, campo: a.obs.campo, texto: a.senales.map((s) => s.texto).join('; '), hace: a.hace })),
  }
}

export async function contestarConsulta(v: Vinculo, ctx: Contexto, hoy: string, q: Consulta, fetcher: typeof fetch = fetch): Promise<Mensaje | null> {
  if (!ctx.campos.length) return null
  const n = await nivelesDe(v)
  switch (q.k) {
    case 'lluvia': {
      if (!veSeccion(n, 'campos')) return noVe(n, 'campos')
      const { filas, o } = await datosLluvia(v, ctx, hoy, n, q.campoId, fetcher)
      return q.que === 'paso' ? textoLluviaPaso(filas, o) : textoLluviaViene(filas, o)
    }
    case 'novedades': {
      if (!veSeccion(n, 'campos')) return noVe(n, 'campos')
      const { as, ultima } = await avisos(v, hoy, n, q.campoId)
      return textoNovedades(as, opAvisos(ctx, hoy, n), ultima, campoDe(ctx, q.campoId)?.nombre)
    }
    case 'potrero': return await potrero(v, ctx, hoy, n, q.potreroId)
    case 'elegir_potrero': {
      const filas = q.opciones.slice(0, 10).map((x) => ({ id: `wac|potrero|${x.potreroId}`, titulo: recorte(x.campo, 24) }))
      return { texto: `Hay un ${q.nombre} en ${q.opciones.length} campos. ¿Cuál querés ver?`, ...(filas.length <= 3 ? { botones: filas.map((f) => ({ ...f, titulo: recorte(f.titulo, 20) })) } : { lista: { boton: 'Elegir campo', filas } }) }
    }
    case 'pagar': case 'gasto': case 'cobrar': case 'duplicados': case 'pague': {
      // «pagué la camioneta» de quien manda gastos pero no los ve es una carga: sigue el asistente.
      if (q.k === 'pague' && nivelDe(n, 'plata') !== 'carga') return null
      if (!veSeccion(n, 'plata')) return noVe(n, 'plata')
      const { ms, o } = await datosPlata(v, ctx, hoy, n, 'campoId' in q ? q.campoId : null)
      // Hay otro campo eliminado con ese nombre y plata guardada: el asistente cuenta los dos por separado.
      const tocayo = o.campo && campoEliminado(o.campo.nombre, ctx.eliminados)
      if (tocayo && ms.some((m) => !m.campo_id && m.campo === `${tocayo.nombre} (eliminado)`)) return null
      if (q.k === 'pague') return pagoNombrado(ms, q.palabras, hoy)
      if (q.k === 'gasto') return textoGasto(ms, o)
      if (q.k === 'cobrar') return textoCobrar(ms, o)
      if (q.k === 'pagar') return textoPagar(ms, o)
      const d = o.duplicados!.filter((x) => !o.campo || x.movs.some((m) => m.campo_id === o.campo!.id))
      return d.length ? textoDuplicado(d[0], o) : { texto: '✅ *No veo pagos repetidos*' }
    }
    case 'animales': {
      if (!veSeccion(n, 'hacienda')) return noVe(n, 'hacienda')
      const o = { variosCampos: ctx.campos.length > 1, campos: ctx.campos, campo: campoDe(ctx, q.campoId), puedeCargar: nivelDe(n, 'hacienda') === 'carga' }, fs = await leerAnimales(v)
      return q.categoria ? textoPotreros(fs, o, { categoria: q.categoria, total: q.que === 'total' }) : q.que === 'total' ? textoTotal(fs, o) : textoPotreros(fs, o)
    }
    case 'sembrado': {
      if (!veSeccion(n, 'campos')) return noVe(n, 'campos')
      return textoSembrado(await leerPotreros(v), { variosCampos: ctx.campos.length > 1, campos: ctx.campos, campo: campoDe(ctx, q.campoId), puedeCargar: nivelDe(n, 'campos') === 'carga' })
    }
  }
}

/**
 * «¿Cómo viene el campo?»: lo principal de cada tema en un renglón y, abajo, lo primero para atender (ronda 9, A2: siete
 * campos en gris y novedades de hace semanas). `null` si no ve ni Campos ni Hacienda.
 */
export async function resumenDeHoy(v: Vinculo, ctx: Contexto, hoy: string, fetcher: typeof fetch = fetch): Promise<Mensaje | null> {
  const n = await nivelesDe(v), veC = veSeccion(n, 'campos'), veH = veSeccion(n, 'hacienda'), veP = veSeccion(n, 'plata')
  if ((!veC && !veH) || !ctx.campos.length) return null
  const [animales, av, ll, pl] = await Promise.all([veH ? leerAnimales(v) : null, veC ? avisos(v, hoy, n) : null, veC ? datosLluvia(v, ctx, hoy, n, null, fetcher).catch(() => null) : null, veP ? datosPlata(v, ctx, hoy, n) : null])
  const lineas: string[] = []
  const sinNegrita = (t: string) => t.split('\n')[0].replace(/\*/g, '')
  if (animales) lineas.push(sinNegrita(textoTotal(animales, { variosCampos: ctx.campos.length > 1, campos: ctx.campos, puedeCargar: false }).texto))
  if (ll?.filas.length) lineas.push(`${sinNegrita(textoLluviaPaso(ll.filas, ll.o).texto)}, en 7 días`)
  if (pl) {
    const c = separar(pl.ms, 'gasto', hoy), total = (xs: MovPlata[]) => xs.reduce((a, m) => a + m.monto, 0)
    if (c.vencidos.length) lineas.push(`📅 ${pesos(total(c.vencidos))} vencidos`)
    else if (c.semana.length) lineas.push(`📅 ${pesos(total(c.semana))} vencen en los próximos 7 días`)
  }
  const o = opAvisos(ctx, hoy, n), t = av ? textoNovedades(av.as, o, av.ultima) : null
  const mapa = { id: 'waop|Mandame el mapa', titulo: 'Ver un mapa' }
  return { texto: [`*Así ${ctx.campos.length > 1 ? 'vienen tus campos' : `viene ${ctx.campos[0].nombre}`}*`, lineas.join('\n'), t?.texto ?? ''].filter(Boolean).join('\n\n'),
    botones: [...(t?.botones ?? []).slice(0, veC ? 2 : 3), ...(veC && !(t?.botones ?? []).slice(0, 2).some((b) => b.id.startsWith('wamapa|')) ? [mapa] : [])] }
}

// ── Botones ─────────────────────────────────────────────────────────────────────────────────────────────────────
const ESCRIBEN = new Set(['listo', 'nolisto', 'sigue', 'quien', 'sacar', 'volver', 'distintas', 'iguales', 'varios', 'novarios', 'cultivo', 'nocultivo', 'estado', 'record'])
export const botonConsulta = (id: string | undefined | null) => !!id?.startsWith('wac|')
/** Cambia datos: va dentro de un turno, así un reenvío del mismo toque no lo repite. */
export const botonEscribe = (id: string) => ESCRIBEN.has(id.split('|')[1])

export async function atenderBotonConsulta(v: Vinculo, ctx: Contexto, hoy: string, id: string, io: IoConsultas): Promise<Mensaje> {
  const [, que, a = '', b = '', c = ''] = id.split('|'), fetcher = io.fetcher ?? fetch
  const n = await nivelesDe(v), responder = async (q: Consulta) => (await contestarConsulta(v, ctx, hoy, q, fetcher)) ?? YA_NO
  // Un campo que ya no está (se borró o es de otra cuenta) no se contesta con «todos».
  const pideCampo = [a, b, c].find((x) => UUID.test(x) && ['lluvia', 'pagar', 'pagos', 'pague', 'gastado', 'cobrar', 'cobre', 'animales', 'sembrado'].includes(que))
  if (pideCampo && !campoDe(ctx, pideCampo)) return YA_NO
  const campoId = refCampo(ctx, pideCampo)?.id

  if (que === 'lluvia') {
    if (a !== 'dias') return await responder({ k: 'lluvia', que: a === 'viene' ? 'viene' : 'paso', campoId })
    if (!veSeccion(n, 'campos')) return noVe(n, 'campos')
    const d = await datosLluvia(v, ctx, hoy, n, campoId, fetcher)
    return textoLluviaDias(d.filas, d.o)
  }
  if (que === 'potrero') return UUID.test(a) ? await potrero(v, ctx, hoy, n, a) : YA_NO
  if (que === 'sembrado') return await responder({ k: 'sembrado', campoId })
  if (que === 'animales') {
    if (a === 'elegir') return elegirCampo(ctx, '¿De qué campo?', (x) => `wac|animales|total|${x}`)
    if (!veSeccion(n, 'hacienda')) return noVe(n, 'hacienda')
    const o = { variosCampos: ctx.campos.length > 1, campos: ctx.campos, campo: campoDe(ctx, campoId), puedeCargar: false }, fs = await leerAnimales(v)
    if (a === 'categorias') return textoCategorias(fs, o)
    if (a === 'lista') return textoPotreros(fs, o, { todos: true, categoria: /^[a-z]+$/.test(c) ? c : null })
    return a === 'potreros' ? textoPotreros(fs, o) : textoTotal(fs, o)
  }

  // ── Avisos del campo
  if (que === 'avisos' || que === 'marcar') {
    if (!veSeccion(n, 'campos')) return noVe(n, 'campos')
    const { as } = await avisos(v, hoy, n), desde = Math.min(Math.max(0, Number(a) || 0), Math.max(0, as.length - 1)), o = opAvisos(ctx, hoy, n)
    return que === 'avisos' ? textoTodosLosAvisos(as, o, desde) : o.puedeCargar ? listaMarcar(as, o, desde) : SIN_PERMISO
  }
  if (['listo', 'nolisto', 'sigue', 'tarea', 'quien'].includes(que)) {
    const obsId = que === 'quien' ? b : a
    if (nivelDe(n, 'campos') !== 'carga') return SIN_PERMISO
    if (que === 'quien' && a === 'nadie') return { texto: '👍 Queda anotado. Si cambia algo, avisame.' }
    if (!UUID.test(obsId)) return YA_NO
    const [pid] = await comoUsuario(v, (tx) => tx<{ potrero_id: string }[]>`select potrero_id from observacion_potrero where id = ${obsId} and empresa_id = ${v.empresa_id}`)
    const [obs] = pid ? await leerObservaciones(v, veSeccion(n, 'hacienda'), pid.potrero_id) : []
    if (!obs) return YA_NO
    const el = `${obs.potrero}${ctx.campos.length > 1 ? ` de ${obs.campo}` : ''}`
    if (que === 'nolisto') {
      const f = await comoUsuario(v, (tx) => tx`delete from marca_senal where observacion_id = ${obsId} and empresa_id = ${v.empresa_id} and created_by = ${v.user_id} and estado = 'resuelto' and created_at > now() - interval '24 hours' returning id`, 'campos')
      return f.length ? { texto: `↩️ El aviso del ${el} quedó abierto de nuevo.` } : { texto: 'Eso ya no se puede deshacer desde acá. Si sigue el problema, contame qué viste y lo anoto.' }
    }
    // Se volvió a recorrer o lo cerró otra persona: se muestra cómo está ahora.
    const senales = obs.id === obsId ? senalesDe(obs, hoy) : []
    if (!senales.length) return await potrero(v, ctx, hoy, n, obs.potrero_id)
    const dicho = senales.map((s) => s.texto).join('; ')
    if (que === 'tarea') return { texto: `📌 *¿Quién se ocupa del ${el}?*\n${dicho.charAt(0).toUpperCase() + dicho.slice(1)}.`, botones: [{ id: `wac|quien|yo|${obs.id}`, titulo: 'Yo' }, { id: `wac|quien|otro|${obs.id}`, titulo: 'Otra persona' }] }
    if (que === 'quien') return await io.crearTarea({ descripcion: `Revisar: ${dicho}`, potrero: obs.potrero, campo: obs.campo, ...(a === 'yo' ? { responsable: 'yo' } : {}) })
    const estado = que === 'listo' ? 'resuelto' : 'sigue', tipos = [...new Set(senales.flatMap((s) => s.tipos))]
    await comoUsuario(v, (tx) => tx`insert into marca_senal (empresa_id, potrero_id, observacion_id, tipo_senal, estado, canal)
      select ${v.empresa_id}, ${obs.potrero_id}, ${obs.id}, t::tipo_senal, ${estado}::estado_marca, 'whatsapp' from unnest(${tipos}::text[]) t`, 'campos')
    if (que === 'sigue') return { texto: `Anoté que hoy el ${el} sigue igual: ${dicho}. ¿Quién lo va a ver?`, botones: [{ id: `wac|quien|yo|${obs.id}`, titulo: 'Yo' }, { id: `wac|quien|otro|${obs.id}`, titulo: 'Otra persona' }, { id: 'wac|quien|nadie', titulo: 'Por ahora nadie' }] }
    return { texto: `✅ *${el}, arreglado*\nEra: ${dicho}. También quedó en la app.`, botones: [{ id: `wac|nolisto|${obs.id}`, titulo: 'Deshacer' }, { id: 'wac|marcar|0', titulo: 'Marcar otro' }] }
  }

  // ── Sembrado
  if (['cultivos', 'cultivo', 'nocultivo', 'estado'].includes(que)) {
    if (nivelDe(n, 'campos') !== 'carga') return SIN_PERMISO
    const [p] = UUID.test(a) ? await leerPotreros(v, a) : []
    if (!p) return YA_NO
    const el = `${p.potrero}${ctx.campos.length > 1 ? ` de ${p.campo}` : ''}`
    if (que === 'nocultivo') {
      const f = await comoUsuario(v, (tx) => tx`update potrero set cultivo = null where id = ${a} and empresa_id = ${v.empresa_id} and cultivo = ${b} returning id`, 'campos')
      return f.length ? { texto: `↩️ El ${el} volvió a quedar sin cultivo anotado.` } : YA_NO
    }
    if (que === 'estado' && b === 'volver') {
      // c: el estado de antes. Sólo si sigue como lo dejó el botón.
      if (!['cultivo', 'siembra', 'cosecha'].includes(c)) return YA_NO
      const f = await comoUsuario(v, (tx) => tx`update potrero set estado_ciclo = ${c}::estado_ciclo_potrero, descanso_desde = null where id = ${a} and empresa_id = ${v.empresa_id} and estado_ciclo::text in ('descanso', 'rastrojo') returning id`, 'campos')
      return f.length ? { texto: `↩️ El ${el} volvió a figurar en ${c}.` } : YA_NO
    }
    if (p.cultivo) return { texto: `El ${el} ya figura con ${p.cultivo.toLowerCase()}. Si cambió, contámelo y lo corrijo.` }
    if (!['cultivo', 'siembra', 'cosecha'].includes(p.estado)) return YA_NO
    if (que === 'cultivos') return { texto: `🌱 *¿Qué hay sembrado en el ${el}?*`, lista: { boton: 'Elegir cultivo', filas: [...CULTIVOS.map((x) => ({ id: `wac|cultivo|${a}|${x}`, titulo: x })), { id: `waop|En el ${el} hay otro cultivo`.slice(0, 200), titulo: 'Otro', detalle: 'Escribime cuál es' }] } }
    if (que === 'estado') {
      if (!['descanso', 'rastrojo'].includes(b)) return YA_NO
      const f = await comoUsuario(v, (tx) => tx`update potrero set estado_ciclo = ${b}::estado_ciclo_potrero, descanso_desde = ${b === 'descanso' ? hoy : null}::date where id = ${a} and empresa_id = ${v.empresa_id} and estado_ciclo::text = ${p.estado} returning id`, 'campos')
      return f.length ? { texto: `✅ *El ${el} quedó en ${b}*`, botones: [{ id: `wac|estado|${a}|volver|${p.estado}`, titulo: 'Deshacer' }] } : YA_NO
    }
    if (b === '-') return { texto: `¿Cómo está hoy el ${el}?`, botones: [{ id: `wac|estado|${a}|descanso`, titulo: 'En descanso' }, { id: `wac|estado|${a}|rastrojo`, titulo: 'Con rastrojo' }] }
    if (!b.trim() || b.length > 40) return YA_NO
    const f = await comoUsuario(v, (tx) => tx`update potrero set cultivo = ${b} where id = ${a} and empresa_id = ${v.empresa_id} and nullif(btrim(cultivo), '') is null returning id`, 'campos')
    return f.length ? { texto: `✅ *${b} en el ${el}*\nYa lo ves en Campos.`, botones: [{ id: `wac|nocultivo|${a}|${b}`, titulo: 'Deshacer' }] } : YA_NO
  }

  // ── Plata
  if (!veSeccion(n, 'plata')) return noVe(n, 'plata')
  if (que === 'pagar') return a === 'elegir' ? elegirCampo(ctx, '¿De qué campo?', (x) => `wac|pagar|${x}`) : await responder({ k: 'pagar', campoId })
  const { ms, o } = await datosPlata(v, ctx, hoy, n, campoId), desde = Math.max(0, Number(b) || 0)
  if (que === 'pagos') return textoPagos(ms, o, desde)
  if (que === 'gastado') return textoGasto(ms, o, true)
  if (que === 'cobrar') return textoCobrar(ms, o, true)
  if (que === 'dup') { const d = o.duplicados!.find((x) => x.movs.some((m) => m.id === a)) ?? o.duplicados![0]; return d ? textoDuplicado(d, o) : { texto: '✅ Eso ya quedó resuelto. No veo pagos repetidos.' } }
  if (!o.puedeCargar) return SIN_PERMISO
  if (que === 'pague') return listaPague(ms, o, desde)
  if (que === 'cobre') return listaCobre(ms, o)
  if (que === 'distintas' || que === 'iguales') return !/^[0-9a-f.]{17,}$/i.test(a) ? YA_NO : que === 'iguales' ? { texto: '↩️ Te lo vuelvo a marcar como posible repetido.' }
    : { texto: '👍 Son distintas. No te lo marco más.', botones: [{ id: `wac|iguales|${a}`, titulo: 'Deshacer' }] }
  if (que === 'sacar') {
    const fuera = ids(b)
    if (!UUID.test(a) || !fuera.length || fuera.includes(a)) return YA_NO
    // Se vuelve a mirar todo al tocar: sólo se saca lo que hoy sigue siendo una copia sin pagar de la que queda.
    const d = o.duplicados!.find((x) => [a, ...fuera].every((y) => x.movs.some((m) => m.id === y))), queda = d?.movs.find((m) => m.id === a)
    if (!d || !queda || fuera.some((y) => d.movs.find((m) => m.id === y)!.estado !== 'pendiente')) return YA_NO
    const f = await comoUsuario(v, (tx) => tx<{ id: string }[]>`update movimiento_financiero set estado = 'anulado' where id = any(${fuera}::uuid[]) and empresa_id = ${v.empresa_id} and estado::text = 'pendiente'
      and exists (select 1 from movimiento_financiero q where q.id = ${a} and q.empresa_id = ${v.empresa_id} and q.estado::text <> 'anulado') returning id`, 'plata')
    if (!f.length) return YA_NO
    const quedan = d.movs.length - f.length
    return { texto: `✅ *${quedan === 1 ? `Quedó una sola, de ${pesos(queda.monto)}` : `Quedaron ${quedan}, de ${pesos(queda.monto)} cada una`}*\n${nombreMov(queda)}. ${f.length === 1 ? 'La otra quedó anulada' : `Las otras ${f.length} quedaron anuladas`}.`, botones: [{ id: `wac|volver|${f.map((x) => x.id).join(',')}`, titulo: 'Deshacer' }] }
  }
  if (que === 'volver') {
    const f = await comoUsuario(v, (tx) => tx`update movimiento_financiero set estado = 'pendiente' where id = any(${ids(a)}::uuid[]) and empresa_id = ${v.empresa_id} and estado::text = 'anulado'
      and anulado_por = ${v.user_id} and anulado_at > now() - interval '24 hours' returning id`, 'plata')
    return f.length ? { texto: f.length === 1 ? '↩️ La volví a dejar sin pagar.' : `↩️ Volví a dejar las ${f.length} sin pagar.` } : { texto: 'Eso ya no se puede deshacer desde acá. Lo encontrás anulado en Plata.' }
  }
  if (que === 'varios') {
    const xs = ids(a)
    const f = await comoUsuario(v, (tx) => tx<{ id: string; monto: number }[]>`update movimiento_financiero set estado = 'liquidado', fecha_cobro_pago = ${hoy}::date where id = any(${xs}::uuid[]) and empresa_id = ${v.empresa_id}
      and estado::text = 'pendiente' and monto > 0 returning id, monto::float8 as monto`, 'plata')
    if (!f.length) return { texto: 'Esas ya estaban marcadas como pagadas ✅' }
    const m = ms.find((x) => x.id === f[0].id)
    return { texto: `✅ *${f.length === 1 ? 'Marqué 1 pago' : `Marqué ${f.length} pagos`}: ${pesos(f.reduce((s, x) => s + x.monto, 0))}*\n${m ? `${nombreMov(m)}, pagado hoy, ${ddmm(hoy)}.` : ''}${f.length < xs.length ? `\n${xs.length - f.length === 1 ? 'El otro ya estaba marcado' : `Los otros ${xs.length - f.length} ya estaban marcados`}.` : ''}`,
      botones: [{ id: `wac|novarios|${hoy}|${f.map((x) => x.id).join(',')}`, titulo: 'Deshacer' }] }
  }
  if (que === 'novarios') {
    if (!esFecha(a) || !deshacerVigente(a, hoy)) return { texto: 'Eso ya no se puede deshacer desde acá. Corregilo en Plata.' }
    const f = await comoUsuario(v, (tx) => tx`update movimiento_financiero set estado = 'pendiente', fecha_cobro_pago = null where id = any(${ids(b)}::uuid[]) and empresa_id = ${v.empresa_id}
      and estado::text = 'liquidado' and fecha_cobro_pago = ${a}::date returning id`, 'plata')
    return f.length ? { texto: `↩️ ${f.length === 1 ? 'Lo volví' : `Volví los ${f.length}`} a dejar sin pagar.` } : YA_NO
  }
  const m = ms.find((x) => x.id === a)
  if (['alq', 'alqsi', 'alqno', 'record', 'cuotas'].includes(que)) {
    if (!m) return YA_NO
    if (m.estado !== 'pendiente') return { texto: `Ese pago ya figura pagado${m.pagado ? ` el ${ddmm(m.pagado)}` : ''} ✅` }
    if (que === 'cuotas') { const g = agrupar(ms.filter((x) => x.estado === 'pendiente' && x.tipo === m.tipo)).find((x) => x.movs.some((y) => y.id === m.id)); return listaCuotas((g?.movs ?? [m]).sort((x, y) => x.vence.localeCompare(y.vence)), hoy) }
    if (que === 'alq') return textoSinPrecio(m, hoy)
    if (que === 'alqsi') return { texto: preguntaMonto(m) }
    const puedeTarea = nivelDe(n, 'campos') === 'carga'
    if (que === 'alqno') {
      if (!puedeTarea) return { texto: 'Dale, sigue pendiente.' }
      const manana = sumarDias(hoy, 1), lunes = sumarDias(hoy, ((8 - new Date(hoy + 'T12:00:00Z').getUTCDay()) % 7) || 7)
      return { texto: 'Dale, sigue pendiente. ¿Te lo recuerdo?', botones: [{ id: `wac|record|${m.id}|${manana}`, titulo: 'Mañana' },
        lunes === manana ? { id: `wac|record|${m.id}|${sumarDias(hoy, 7)}`, titulo: 'En una semana' } : { id: `wac|record|${m.id}|${lunes}`, titulo: 'El lunes' }, { id: 'waok|aviso', titulo: 'No hace falta' }] }
    }
    if (!puedeTarea || !m.campo || !esFecha(b) || b < hoy) return YA_NO
    return await io.crearTarea({ descripcion: `Pagar ${nombreMov(m, 60)}`, campo: m.campo, responsable: 'yo', vencimiento: b })
  }
  return { texto: 'Ese botón ya no está disponible.' }
}

/**
 * El pago sin precio que se le acaba de preguntar («¿Cuánto pagaste por…?»), si eso fue lo último que dijo el bot hace
 * menos de 30 min. Se mira lo que se mandó, así vale igual si llegó por un botón, un texto o un audio.
 */
export async function pagoPreguntado(v: Vinculo, mensajeId: string, hoy: string): Promise<string | null> {
  const [r] = await sql<{ texto: string | null }[]>`select coalesce(s.cuerpo #>> '{interactive,body,text}', s.cuerpo #>> '{text,body}') as texto
    from wa_mensaje s join wa_mensaje actual on actual.id = ${mensajeId} where s.vinculo_id = ${v.id} and s.empresa_id = ${v.empresa_id} and s.direccion = 'saliente'
      and s.created_at <= actual.created_at and s.created_at >= actual.created_at - interval '30 minutes' order by s.created_at desc limit 1`
  if (!r?.texto?.includes('¿Cuánto')) return null
  const n = await nivelesDe(v)
  if (nivelDe(n, 'plata') !== 'carga') return null
  const candidatos = (await leerMovimientos(v, hoy)).filter((m) => m.estado === 'pendiente' && !(m.monto > 0) && r.texto!.includes(preguntaMonto(m)))
  if (candidatos.length < 2) return candidatos[0]?.id ?? null
  // Dos cuotas del mismo alquiler preguntan igual: la que tocó en el botón o, si no, la más vieja sin pagar.
  const [e] = await sql<{ id: string | null }[]>`select coalesce(e.cuerpo #>> '{interactive,button_reply,id}', e.cuerpo #>> '{interactive,list_reply,id}') as id
    from wa_mensaje e where e.vinculo_id = ${v.id} and e.empresa_id = ${v.empresa_id} and e.direccion = 'entrante' and e.id <> ${mensajeId} order by e.created_at desc limit 1`
  return (candidatos.find((m) => e?.id === `wac|alqsi|${m.id}`) ?? candidatos[0]).id
}
