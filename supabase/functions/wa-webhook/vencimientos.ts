// Los botones de los avisos diarios (wa-avisos-diarios, 10/12): «Ya está», «Avisame mañana» y «Ver detalle» de un pago
// o cobro (`wavence|…`), y «Recordámelo mañana» de una tarea (`watarea|manana|…`). Todo lo que cambia datos se hace
// como la persona (db.comoUsuario: la RLS decide si puede), nunca con la clave de servicio. Cada botón contesta por
// WhatsApp (decisión 2 del spec): nada de «miralo en la app».
//
// El aviso pudo salir de otra cuenta que la de la charla (varias cuentas): la cuenta se toma del pago o la tarea,
// siempre entre las cuentas de la persona.

import { sql, comoUsuario, type Vinculo } from './db.ts'
import { aQuien, deshacerVigente, fechaLarga, leerBotonVencimiento } from '../_shared/wa/avisos-diarios.ts'
import { ddmm, montoTexto, sumarDias } from '../_shared/wa/texto.ts'
import type { Mensaje } from '../_shared/wa/tipos.ts'

type Mov = { id: string; tipo: 'gasto' | 'ingreso'; estado: string; monto: number; contraparte: string | null; descripcion: string | null
  fecha_vencimiento: string | null; fecha_cobro_pago: string | null }
const palabra = (t: Mov['tipo']) => (t === 'gasto' ? { el: 'el pago', hecho: 'pagado', esta: 'pago' } : { el: 'el cobro', hecho: 'cobrado', esta: 'cobrado' })
const corto = (s: string, n: number) => ([...s].length > n ? [...s].slice(0, n - 1).join('') + '…' : s)

/** La cuenta de un pago, cobro o tarea entre las de la persona; null si no es de ninguna suya. */
async function cuentaDe(v: Vinculo, tabla: 'movimiento_financiero' | 'campo_tarea', id: string): Promise<string | null> {
  const [r] = await sql<{ empresa_id: string }[]>`select t.empresa_id from ${sql('public')}.${sql(tabla)} t
    join public.miembro_empresa m on m.empresa_id = t.empresa_id and m.user_id = ${v.user_id} where t.id = ${id}`
  return r?.empresa_id ?? null
}
/** Lo que llevaba un aviso con varios (el turno es de esta persona). */
async function delAviso(v: Vinculo, envioId: string): Promise<{ empresa_id: string; objetos: string[] } | null> {
  const [r] = await sql<{ empresa_id: string; objetos: string[] }[]>`select e.empresa_id, e.objetos from interno.wa_aviso_envio e
    join public.miembro_empresa m on m.empresa_id = e.empresa_id and m.user_id = e.user_id
    where e.id = ${envioId} and e.user_id = ${v.user_id}`
  return r ?? null
}
const enCuenta = (v: Vinculo, empresaId: string): Vinculo => ({ ...v, empresa_id: empresaId })
const leerMovs = (yo: Vinculo, ids: string[]) => comoUsuario(yo, (tx) => tx<Mov[]>`select id, tipo, estado, monto::float8 as monto, contraparte, descripcion,
  fecha_vencimiento::text, fecha_cobro_pago::text from movimiento_financiero where id = any(${ids}::uuid[]) and empresa_id = ${yo.empresa_id}
  order by fecha_vencimiento, monto desc`)

/** Los movimientos de un botón (uno o el grupo), como la persona, en su cuenta. */
async function movimientosDel(v: Vinculo, ref: string, grupo: boolean): Promise<{ yo: Vinculo; movs: Mov[] } | null> {
  const aviso = grupo ? await delAviso(v, ref) : null
  const empresa = grupo ? aviso?.empresa_id : await cuentaDe(v, 'movimiento_financiero', ref)
  if (!empresa) return null
  const yo = enCuenta(v, empresa)
  return { yo, movs: await leerMovs(yo, grupo ? aviso!.objetos : [ref]) }
}

const NO_ESTA = 'No lo encuentro en tus cuentas: puede que lo hayan borrado o que ya no lo veas. Si hace falta, contame qué pasó.'

/** «Ya está» de uno: lo marca pagado (o cobrado) con fecha de hoy, como la persona. Un segundo toque no cambia nada. */
async function marcar(yo: Vinculo, id: string, hoy: string): Promise<Mensaje> {
  const r = await comoUsuario(yo, async (tx) => {
    const [m] = await tx<Mov[]>`select id, tipo, estado, monto::float8 as monto, contraparte, descripcion, fecha_vencimiento::text, fecha_cobro_pago::text
      from movimiento_financiero where id = ${id} and empresa_id = ${yo.empresa_id}`
    if (!m) return { r: 'no_esta' as const }
    if (m.estado === 'liquidado') return { r: 'ya' as const, m }
    if (m.estado !== 'pendiente') return { r: 'anulado' as const, m }
    // Guardado sin monto (el alquiler en kilos): no se marca hasta saber cuántos pesos fueron.
    if (!(m.monto > 0)) return { r: 'sin_monto' as const, m }
    const f = await tx`update movimiento_financiero set estado = 'liquidado', fecha_cobro_pago = ${hoy}
      where id = ${id} and empresa_id = ${yo.empresa_id} and estado = 'pendiente' returning id`
    return { r: f.length ? 'ok' as const : 'sin_permiso' as const, m }
  })
  if (r.r === 'no_esta') return { texto: NO_ESTA }
  const p = palabra(r.m.tipo), que = `*${aQuien(r.m, r.m.tipo)}* · ${montoTexto(r.m)}`
  if (r.r === 'ya') return { texto: `Ya estaba marcado como ${p.hecho} ✅\n\n${que}` }
  if (r.r === 'anulado') return { texto: `Ese ${p.el.slice(3)} está anulado: no lo marco.\n\n${que}` }
  if (r.r === 'sin_monto') return { texto: `Me falta cuántos pesos fueron para marcarlo como ${p.hecho}.\n\n${que}\n\n¿Cuánto fue? Escribímelo, por ejemplo «${r.m.tipo === 'gasto' ? 'pagué' : 'cobré'} ${aQuien(r.m, r.m.tipo)}, 900 mil», y lo marco.` }
  if (r.r === 'sin_permiso') return { texto: `Con tu acceso no puedo marcar ${p.el} como ${p.hecho}. Lo marca el dueño o quien anota la plata.\n\n${que}` }
  return { texto: `✅ Listo, lo marqué como ${p.hecho}\n\n${que}\n📅 ${p.hecho.charAt(0).toUpperCase() + p.hecho.slice(1)} hoy, ${ddmm(hoy)}`,
    botones: [{ id: `wavence|deshacer|${id}|${hoy}`, titulo: 'Deshacer' }] }
}

/** Deshacer «Ya está»: vuelve a pendiente si sigue como lo dejó el bot (misma fecha, hoy o ayer). Como revertirLiquidacion de la app. */
async function deshacer(yo: Vinculo, id: string, fecha: string, hoy: string): Promise<Mensaje> {
  const r = await comoUsuario(yo, async (tx) => {
    const [m] = await tx<Mov[]>`select id, tipo, estado, monto::float8 as monto, contraparte, descripcion, fecha_vencimiento::text, fecha_cobro_pago::text
      from movimiento_financiero where id = ${id} and empresa_id = ${yo.empresa_id}`
    if (!m) return { r: 'no_esta' as const }
    if (m.estado === 'pendiente') return { r: 'ya' as const, m }
    if (m.estado !== 'liquidado' || m.fecha_cobro_pago !== fecha || !m.fecha_vencimiento || !deshacerVigente(fecha, hoy)) return { r: 'tarde' as const, m }
    const f = await tx`update movimiento_financiero set estado = 'pendiente', fecha_cobro_pago = null
      where id = ${id} and empresa_id = ${yo.empresa_id} and estado = 'liquidado' and fecha_cobro_pago = ${fecha} returning id`
    return { r: f.length ? 'ok' as const : 'sin_permiso' as const, m }
  })
  if (r.r === 'no_esta') return { texto: NO_ESTA }
  const p = palabra(r.m.tipo), que = `*${aQuien(r.m, r.m.tipo)}* · ${montoTexto(r.m)}`
  if (r.r === 'ya') return { texto: `Ya estaba pendiente.\n\n${que}` }
  if (r.r === 'tarde') return { texto: `Eso ya no lo puedo deshacer desde acá: ${p.el} cambió después. Si hay que corregirlo, contame qué pasó.` }
  if (r.r === 'sin_permiso') return { texto: `Con tu acceso no puedo volverlo a pendiente.` }
  return { texto: `↩️ Lo volví a pendiente\n\n${que}\n📅 Vence ${fechaLarga(r.m.fecha_vencimiento!)}` }
}

/** «Avisame mañana»: un aviso más el día del vencimiento, una sola vez. Sólo si vence después de hoy y sigue pendiente. */
async function posponer(yo: Vinculo, movs: Mov[], hoy: string): Promise<Mensaje> {
  const abiertos = movs.filter((m) => m.estado === 'pendiente' && m.fecha_vencimiento)
  if (!abiertos.length) return { texto: movs.length ? 'Ya no queda nada pendiente de ese aviso ✅' : NO_ESTA }
  const futuros = abiertos.filter((m) => m.fecha_vencimiento! > hoy)
  if (!futuros.length) return { texto: `Vence hoy: no te lo vuelvo a avisar. Cuando esté, tocá «Ya está».` }
  const nuevos = await sql<{ movimiento_id: string }[]>`insert into interno.wa_aviso_pospuesto (user_id, empresa_id, movimiento_id, fecha)
    select ${yo.user_id}, ${yo.empresa_id}, x.id, x.fecha from unnest(${futuros.map((m) => m.id)}::uuid[], ${futuros.map((m) => m.fecha_vencimiento!)}::date[]) as x(id, fecha)
    on conflict do nothing returning movimiento_id`
  const fechas = [...new Set(futuros.map((m) => m.fecha_vencimiento!))]
  const cuando = fechas.length === 1 ? `el ${fechaLarga(fechas[0])}` : 'el día que vence cada uno'
  const uno = futuros.length === 1
  if (!nuevos.length) return { texto: `Ya te ${uno ? 'lo' : 'los'} iba a recordar ${cuando} 👍` }
  return { texto: `Dale, te ${uno ? 'lo' : 'los'} recuerdo ${cuando} a la mañana 👍` }
}

type Detalle = Mov & { categoria: string | null; campo: string | null; quien: string | null; canal: string | null; factura: boolean }
/** «Ver detalle»: concepto, categoría, campo, quién lo cargó y si tiene factura. */
async function detalle(yo: Vinculo, ids: string[], hoy: string): Promise<Mensaje> {
  const ds = await comoUsuario(yo, (tx) => tx<Detalle[]>`select m.id, m.tipo, m.estado, m.monto::float8 as monto, m.contraparte, m.descripcion,
      m.fecha_vencimiento::text, m.fecha_cobro_pago::text, c.nombre as categoria, coalesce(ca.nombre,m.campo_eliminado||' (eliminado)') as campo, m.canal,
      (to_jsonb(m)->>'comprobante_url') is not null as factura,
      (select n.nombre from public.nombres_de_empresa() n where n.user_id = m.created_by) as quien
    from movimiento_financiero m left join categoria_movimiento c on c.id = m.categoria_id left join campo ca on ca.id = m.campo_id
    where m.id = any(${ids}::uuid[]) and m.empresa_id = ${yo.empresa_id} order by m.fecha_vencimiento, m.monto desc`)
  if (!ds.length) return { texto: NO_ESTA }
  const bloque = (d: Detalle) => {
    const p = palabra(d.tipo)
    const estado = d.estado === 'liquidado' ? `✅ ${p.hecho.charAt(0).toUpperCase() + p.hecho.slice(1)}${d.fecha_cobro_pago ? ` el ${ddmm(d.fecha_cobro_pago)}` : ''}`
      : d.estado === 'pendiente' ? `📅 Vence ${d.fecha_vencimiento ? fechaLarga(d.fecha_vencimiento) : 'sin fecha'}` : '⛔ Anulado'
    return [`*${aQuien(d, d.tipo)}* · ${montoTexto(d)}`, d.descripcion && d.descripcion !== d.contraparte ? `📝 ${d.descripcion}` : '',
      d.categoria ? `🏷️ ${d.categoria}` : '', d.campo ? `📍 ${d.campo}` : '', estado,
      d.quien ? `👤 Lo cargó ${d.quien}${d.canal === 'whatsapp' ? ' por WhatsApp' : ''}` : '', d.factura ? '📎 Tiene la factura cargada' : ''].filter(Boolean).join('\n')
  }
  const abiertos = ds.filter((d) => d.estado === 'pendiente')
  if (ds.length === 1) {
    const d = ds[0], p = palabra(d.tipo)
    const botones = d.estado === 'pendiente' ? [{ id: `wavence|ya|${d.id}`, titulo: 'Ya está' },
      ...(d.fecha_vencimiento && d.fecha_vencimiento > hoy ? [{ id: `wavence|manana|${d.id}`, titulo: 'Avisame mañana' }] : [])] : undefined
    return { texto: `*Detalle ${p.el.replace('el ', 'del ')}*\n\n${bloque(d)}`, ...(botones ? { botones } : {}) }
  }
  const texto = `*Detalle*\n\n${ds.slice(0, 10).map(bloque).join('\n\n')}`
  if (!abiertos.length) return { texto }
  return { texto: `${texto}\n\nSi alguno ya está, elegilo y lo marco.`, lista: listaMarcar(abiertos) }
}
const listaMarcar = (ms: Mov[]) => ({ boton: 'Ya está', filas: ms.slice(0, 10).map((m) => ({ id: `wavence|ya|${m.id}`, titulo: corto(aQuien(m, m.tipo), 24),
  detalle: `${montoTexto(m)}${m.fecha_vencimiento ? ` · vence ${ddmm(m.fecha_vencimiento)}` : ''}` })) })

/** El botón `wavence|…`. `hoy` en hora de Argentina. */
export async function atenderVencimiento(v: Vinculo, payload: string, hoy: string): Promise<Mensaje> {
  const b = leerBotonVencimiento(payload)
  if (!b) return { texto: 'Ese botón ya no está disponible.' }
  if (b.accion === 'deshacer') {
    const empresa = await cuentaDe(v, 'movimiento_financiero', b.ref)
    return empresa ? await deshacer(enCuenta(v, empresa), b.ref, b.fecha, hoy) : { texto: NO_ESTA }
  }
  if (b.accion === 'ya' && !b.grupo) {
    const empresa = await cuentaDe(v, 'movimiento_financiero', b.ref)
    return empresa ? await marcar(enCuenta(v, empresa), b.ref, hoy) : { texto: NO_ESTA }
  }
  const x = await movimientosDel(v, b.ref, b.grupo)
  if (!x || !x.movs.length) return { texto: NO_ESTA }
  if (b.accion === 'ver') return await detalle(x.yo, x.movs.map((m) => m.id), hoy)
  if (b.accion === 'manana') return await posponer(x.yo, x.movs, hoy)
  // «Ya está» de un aviso con varios: cada uno con su botón.
  const abiertos = x.movs.filter((m) => m.estado === 'pendiente')
  if (!abiertos.length) return { texto: 'Ya están todos marcados ✅' }
  const p = palabra(abiertos[0].tipo)
  return { texto: `¿Cuál ya está ${p.esta}? Elegilo y lo marco con fecha de hoy.\n\n${abiertos.slice(0, 10).map((m) => `• ${aQuien(m, m.tipo)} · ${montoTexto(m)}`).join('\n')}`,
    lista: listaMarcar(abiertos) }
}

// ── Tareas ─────────────────────────────────────────────────────────────────────────────────────────────────────────
type Tarea = { id: string; descripcion: string; estado: string; vence: string; campo: string | null; potrero: string | null; varios: boolean }
async function tareasDel(v: Vinculo, ref: string, grupo: boolean): Promise<{ yo: Vinculo; tareas: Tarea[] } | null> {
  const aviso = grupo ? await delAviso(v, ref) : null
  const empresa = grupo ? aviso?.empresa_id : await cuentaDe(v, 'campo_tarea', ref)
  if (!empresa) return null
  const yo = enCuenta(v, empresa)
  const tareas = await comoUsuario(yo, (tx) => tx<Tarea[]>`select t.id, t.descripcion, t.estado, t.vence::text, c.nombre as campo, p.nombre as potrero,
      (select count(*) from campo x where x.empresa_id = t.empresa_id) > 1 as varios
    from campo_tarea t left join campo c on c.id = t.campo_id left join potrero p on p.id = t.potrero_id
    where t.id = any(${grupo ? aviso!.objetos : [ref]}::uuid[]) and t.empresa_id = ${yo.empresa_id} order by t.vence, t.created_at`)
  return { yo, tareas }
}

/**
 * «Recordámelo mañana»: corre el vencimiento de cada tarea abierta que vence hoy (o antes) a mañana, como la persona.
 * La base lo permite (20261210120000): mismo estado, vence más adelante, versión +1. Un segundo toque no la corre otra vez.
 */
export async function posponerTarea(v: Vinculo, ref: string, grupo: boolean, hoy: string): Promise<Mensaje> {
  const x = await tareasDel(v, ref, grupo)
  if (!x || !x.tareas.length) return { texto: 'Esa tarea ya no la encuentro en tus cuentas. Si hace falta, contame qué pasó.' }
  const abiertas = x.tareas.filter((t) => t.estado === 'pendiente' || t.estado === 'aceptada')
  if (!abiertas.length) return { texto: x.tareas.length === 1 ? 'Esa tarea ya está cerrada ✅' : 'Esas tareas ya están cerradas ✅' }
  const manana = sumarDias(hoy, 1)
  const corridas = await comoUsuario(x.yo, (tx) => tx<{ id: string }[]>`update campo_tarea set vence = ${manana}, version = version + 1
    where id = any(${abiertas.map((t) => t.id)}::uuid[]) and empresa_id = ${x.yo.empresa_id} and estado in ('pendiente', 'aceptada') and vence <= ${hoy}
    returning id`).catch((e) => { console.error('posponer tarea', e instanceof Error ? e.message : e); return null })
  if (corridas === null) return { texto: 'Con tu acceso no la puedo correr de fecha. Se la puede pasar quien la creó o quien anota en Campos.' }
  const una = abiertas.length === 1
  if (!corridas.length) {
    const despues = abiertas.filter((t) => t.vence > hoy)
    return { texto: despues.length ? `Ya ${una ? 'la' : 'las'} había pasado para el ${fechaLarga(despues[0].vence)} 👍` : 'Con tu acceso no la puedo correr de fecha. Se la puede pasar quien la creó o quien anota en Campos.' }
  }
  const que = abiertas.filter((t) => corridas.some((c) => c.id === t.id)).map((t) => `• ${t.descripcion}`).join('\n')
  return { texto: `Dale, ${corridas.length === 1 ? 'la paso' : 'las paso'} para mañana, ${fechaLarga(manana)}, y te ${corridas.length === 1 ? 'la' : 'las'} recuerdo a la mañana 👍\n\n${que}`,
    ...(una ? { botones: [botonVolver(abiertas[0].id, abiertas[0].vence, manana)] } : {}) }
}

// ── «Pasarla de día» (ronda 9, B6: «Más adelante» no tenía cómo cambiar la fecha) ──────────────────────────────────
const SIN_TAREA: Mensaje = { texto: 'Esa tarea ya no la encuentro en tus cuentas. Si hace falta, contame qué pasó.' }
const SIN_PASARLA: Mensaje = { texto: 'Con tu acceso no la puedo pasar de día. Lo puede hacer quien la pidió, quien la tiene a cargo o quien anota en Campos.' }
const abierta = (t: Tarea) => t.estado === 'pendiente' || t.estado === 'aceptada'
const botonVolver = (id: string, antes: string, ahora: string) => ({ id: `watarea|volver|${id}|${antes}|${ahora}`, titulo: 'Deshacer' })
/** «el 7B de Toimil», «Toimil»: con un solo campo no se nombra. */
const dondeTarea = (t: Tarea) => t.potrero ? `el ${t.potrero}${t.varios && t.campo ? ` de ${t.campo}` : ''}` : t.varios && t.campo ? t.campo : ''
const nombreTarea = (t: Tarea) => { const d = t.descripcion.trim().replace(/\.$/, ''); return d.charAt(0).toUpperCase() + d.slice(1) }
async function unaTarea(v: Vinculo, id: string): Promise<{ yo: Vinculo; t: Tarea } | null> {
  const x = await tareasDel(v, id, false)
  return x?.tareas[0] ? { yo: x.yo, t: x.tareas[0] } : null
}

/** «Ver la tarea»: qué es, dónde y para cuándo era, con las dos salidas. */
export async function verTarea(v: Vinculo, id: string, hoy: string): Promise<Mensaje> {
  const x = await unaTarea(v, id)
  if (!x) return SIN_TAREA
  const { t } = x, donde = dondeTarea(t)
  if (!abierta(t)) return { texto: t.estado === 'anulada' ? 'Esa tarea se anuló.' : `✅ *${corto(nombreTarea(t), 200)}*\nYa está hecha.` }
  const cuando = `${t.vence < hoy ? 'venció el' : t.vence === hoy ? 'es para hoy,' : 'es para el'} ${fechaLarga(t.vence)}.`
  return { texto: `📌 *${corto(nombreTarea(t), 300)}*\n${donde ? `Es en ${donde} y ${cuando}` : cuando.charAt(0).toUpperCase() + cuando.slice(1)}`,
    botones: [{ id: `watarea|hecha|${t.id}`, titulo: 'Ya está hecha' }, { id: `watarea|dia|${t.id}`, titulo: 'Pasarla de día' }] }
}

/** Los días para elegir: los próximos ocho, en dos semanas y en un mes (la lista de WhatsApp llega a diez). */
export async function elegirDiaTarea(v: Vinculo, id: string, hoy: string): Promise<Mensaje> {
  const x = await unaTarea(v, id)
  if (!x) return SIN_TAREA
  if (!abierta(x.t)) return { texto: 'Esa tarea ya está cerrada ✅' }
  const dias = [1, 2, 3, 4, 5, 6, 7, 8, 14, 30].map((n) => ({ n, f: sumarDias(hoy, n) })).filter((d) => d.f !== x.t.vence)
  const dia = (f: string) => { const x = fechaLarga(f); return x.charAt(0).toUpperCase() + x.slice(1) }
  const titulo = (n: number, f: string) => n === 1 ? 'Mañana' : n === 2 ? 'Pasado mañana' : n === 14 ? 'En dos semanas' : n === 30 ? 'En un mes' : corto(dia(f), 24)
  return { texto: `📅 *¿Para qué día la paso?*\n${corto(nombreTarea(x.t), 300)}`,
    lista: { boton: 'Elegir día', filas: dias.map(({ n, f }) => ({ id: `watarea|al|${x.t.id}|${f}`, titulo: titulo(n, f), ...(n < 3 || n > 8 ? { detalle: fechaLarga(f) } : {}) })) } }
}

/** Mueve la fecha de una tarea abierta, como la persona. `desde`: sólo si sigue en esa fecha (Deshacer no pisa otro cambio). */
export async function pasarTarea(v: Vinculo, id: string, fecha: string, hoy: string, desde?: string): Promise<Mensaje> {
  const x = await unaTarea(v, id)
  if (!x) return SIN_TAREA
  const { t } = x
  if (!abierta(t)) return { texto: 'Esa tarea ya está cerrada ✅' }
  if (t.vence === fecha) return { texto: `Ya está para el ${fechaLarga(fecha)} 👍` }
  if (desde ? t.vence !== desde : fecha <= hoy) return desde ? { texto: `Después se pasó para el ${fechaLarga(t.vence)}, así que la dejo como está.` } : elegirDiaTarea(v, id, hoy)
  const f = await comoUsuario(x.yo, (tx) => tx<{ id: string }[]>`update campo_tarea set vence = ${fecha}, version = version + 1
    where id = ${t.id} and empresa_id = ${x.yo.empresa_id} and estado in ('pendiente', 'aceptada') and vence = ${t.vence} returning id`)
    .catch((e) => { console.error('pasar tarea', e instanceof Error ? e.message : e); return [] })
  if (!f.length) return SIN_PASARLA
  if (desde) return { texto: `↩️ La volví a dejar para el ${fechaLarga(fecha)}.` }
  return { texto: `✅ *Pasada para el ${fechaLarga(fecha)}*\n${corto(nombreTarea(t), 300)}`, botones: [botonVolver(t.id, t.vence, fecha)] }
}

/** «Listo» de un recordatorio con varias tareas: cada una con su botón (el toque la cierra con Guardar y Deshacer). */
export async function tareasDelGrupo(v: Vinculo, envioId: string): Promise<Mensaje> {
  const x = await tareasDel(v, envioId, true)
  const abiertas = (x?.tareas ?? []).filter((t) => t.estado === 'pendiente' || t.estado === 'aceptada')
  if (!abiertas.length) return { texto: x?.tareas.length ? 'Ya están todas cerradas ✅' : 'Esas tareas ya no las encuentro en tus cuentas.' }
  return { texto: `¿Cuál ya hiciste? Elegila y la cierro.\n\n${abiertas.slice(0, 10).map((t) => `• ${t.descripcion}`).join('\n')}`,
    lista: { boton: 'Ya la hice', filas: abiertas.slice(0, 10).map((t) => ({ id: `watarea|hecha|${t.id}`, titulo: corto(t.descripcion, 24) })) } }
}
