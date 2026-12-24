// Avisos diarios por WhatsApp (spec del 07/12 y decisiones del 09/12): pagos y cobros que vencen mañana, tareas que
// vencen hoy. Módulo puro (sin Deno): quién recibe qué, a qué hora, cómo se agrupa y qué dicen el mensaje y la
// plantilla. Lo usan la función wa-avisos-diarios, los botones del webhook y los tests de vitest.
//
// Voz de asistente (decisión 1): «te recuerdo», nunca «tenés que». Cada botón tiene respuesta del bot (decisión 2).

import { nivelDe, nivelesDe, type Niveles } from './permisos.ts'
import { ddmm, diaSemana, esFecha, hoyAR, montoTexto, sumarDias, totalTexto } from './texto.ts'
import type { Mensaje } from './tipos.ts'

export type TipoPreferencia = 'pagos' | 'cobros' | 'tareas' | 'urgente' | 'repite' | 'resumen'
export const TIPOS_PREFERENCIA: TipoPreferencia[] = ['pagos', 'cobros', 'tareas', 'urgente', 'repite', 'resumen']
/** Sin fila en aviso_preferencia (igual que public.aviso_preferencias_de). */
export const POR_DEFECTO: Record<TipoPreferencia, boolean> = { pagos: true, cobros: true, tareas: true, urgente: true, repite: false, resumen: false }
export const HORA_POR_DEFECTO = 9
/** El cron corre de 7 a 10 (Argentina); a las 7 molesta, por eso el valor por defecto es 9 (decisión 4). */
export const HORAS_DE_AVISO = [7, 8, 9, 10]

export type FilaPreferencia = { tipo: string; activo: boolean; hora: number }
export function preferencia(filas: FilaPreferencia[], tipo: TipoPreferencia): { activo: boolean; hora: number } {
  const f = filas.find((x) => x.tipo === tipo)
  return { activo: f ? f.activo : POR_DEFECTO[tipo], hora: f?.hora ?? HORA_POR_DEFECTO }
}

/** La hora en Argentina, 0 a 23. */
export function horaAR(ahora = new Date()): number {
  const h = new Intl.DateTimeFormat('en-US', { timeZone: 'America/Argentina/Buenos_Aires', hour: '2-digit', hourCycle: 'h23' }).format(ahora)
  return Number(h) % 24
}
export const enHorarioDeAvisos = (ahora = new Date()) => HORAS_DE_AVISO.includes(horaAR(ahora))
/** Hoy y mañana en Argentina (fin de mes y de año incluidos). */
export function fechasDelAviso(ahora = new Date()): { hoy: string; manana: string } {
  const hoy = hoyAR(ahora)
  return { hoy, manana: sumarDias(hoy, 1) }
}

/** Lo que sale por día: los de mañana, y aparte los de hoy que pidieron «Avisame mañana» (otro texto, sin plantilla). */
export type TipoEnvio = 'pagos' | 'cobros' | 'tareas' | 'pagos_hoy' | 'cobros_hoy'
export const TIPOS_ENVIO: TipoEnvio[] = ['pagos', 'cobros', 'pagos_hoy', 'cobros_hoy', 'tareas']
export const preferenciaDe = (t: TipoEnvio): TipoPreferencia => (t === 'pagos_hoy' ? 'pagos' : t === 'cobros_hoy' ? 'cobros' : t)
export const esPlata = (t: TipoEnvio) => t !== 'tareas'
export const movimientoDe = (t: TipoEnvio): 'gasto' | 'ingreso' => (t.startsWith('pagos') ? 'gasto' : 'ingreso')

/** Pagos y cobros: el dueño o quien tiene Plata en «Anota» (carga). Las tareas van a la persona responsable (la consulta filtra). */
export function puedeRecibir(t: TipoEnvio, m: { rol: string | null; niveles: Niveles | undefined }): boolean {
  if (!esPlata(t)) return true
  return nivelDe(nivelesDe(m), 'plata') === 'carga'
}

/** ¿Le toca este aviso a esta persona en esta corrida? Prendido, a su hora y con permiso. */
export function leToca(t: TipoEnvio, d: { preferencias: FilaPreferencia[]; hora: number; miembro: { rol: string | null; niveles: Niveles | undefined } }): boolean {
  const p = preferencia(d.preferencias, preferenciaDe(t))
  return p.activo && p.hora === d.hora && puedeRecibir(t, d.miembro)
}

/** La clave del turno: un mensaje por persona, cuenta, tipo y día (la base la hace cumplir con un unique). */
export const claveEnvio = (vinculoId: string, empresaId: string, tipo: TipoEnvio, fecha: string) => `${vinculoId}|${empresaId}|${tipo}|${fecha}`

/** «jueves 10/12» */
export const fechaLarga = (f: string) => `${diaSemana(f)} ${ddmm(f)}`

export type Vencimiento = { id: string; monto: number; contraparte: string | null; descripcion: string | null; categoria: string | null; fecha: string }
/** «Alquiler La Loma · 70 kg de novillo · hasta…» → «Alquiler La Loma»: lo pactado va en el lugar del monto. */
const nombreDe = (d: string | null) => (/^Alquiler .* · hasta \d{2}\/\d{2}\/\d{4}/.test(d ?? '') ? d!.split(' · ')[0] : d)?.trim()
/** A quién se le paga (o quién paga): la contraparte; si no, lo que es. */
export const aQuien = (v: Pick<Vencimiento, 'contraparte' | 'descripcion'> & { categoria?: string | null }, tipo: 'gasto' | 'ingreso') =>
  v.contraparte?.trim() || nombreDe(v.descripcion) || v.categoria?.trim() || (tipo === 'gasto' ? 'Pago' : 'Cobro')

/** Payload de grupo: «Ya está», «Avisame mañana» y «Ver detalle» de un mensaje con varios llevan el turno, no los ids. */
export const GRUPO = 'g:'
export const esGrupo = (x: string) => x.startsWith(GRUPO)

export type AvisoArmado = { mensaje: Mensaje; variables: string[]; encabezado: string[]; botones: string[] }

/**
 * Pagos (util_pago_v1) o cobros (util_cobro_v1). Uno solo: a quién, monto y fecha. Varios: «3 pagos» y «$120.000 en
 * total»; el texto libre además los lista. Variables de la plantilla, en orden: nombre, a quién, monto, fecha.
 * `envioId` identifica el grupo para los botones cuando son varios.
 */
export function avisoVencimientos(t: Exclude<TipoEnvio, 'tareas'>, items: Vencimiento[], d: { nombre: string; envioId: string }): AvisoArmado {
  if (!items.length) throw new Error('Aviso sin vencimientos')
  const mov = movimientoDe(t), hoy = t.endsWith('_hoy'), pago = mov === 'gasto'
  const uno = items.length === 1 ? items[0] : null
  const fecha = fechaLarga(items[0].fecha)
  const quien = uno ? aQuien(uno, mov) : `${items.length} ${pago ? 'pagos' : 'cobros'}`
  const monto = uno ? montoTexto(uno) : `${totalTexto(items)} en total`
  const ref = uno ? uno.id : GRUPO + d.envioId
  const botones = [`wavence|ya|${ref}`, ...(hoy ? [] : [`wavence|manana|${ref}`]), `wavence|ver|${ref}`]
  const titulos = ['Ya está', ...(hoy ? [] : ['Avisame mañana']), 'Ver detalle']
  const lista = uno ? '' : '\n' + items.slice(0, 10).map((x) => `• ${aQuien(x, mov)} · ${montoTexto(x)}`).join('\n') + (items.length > 10 ? `\n• y ${items.length - 10} más` : '') + '\n'
  const hola = d.nombre ? `Hola 👋 ${d.nombre}` : 'Hola 👋'
  const texto = `*Recordatorio de ${pago ? 'pago' : 'cobro'}*\n\n${hola}, te recuerdo lo que se ${pago ? 'paga' : 'cobra'} ${hoy ? 'hoy' : 'mañana'}:\n\n`
    + `*${quien}*\n${pago ? '💸' : '💰'} ${monto}\n📅 ${fecha}\n${lista}\n¿Ya está ${pago ? 'pago' : 'cobrado'}?`
  return {
    mensaje: { texto, botones: botones.map((id, i) => ({ id, titulo: titulos[i] })) },
    variables: [d.nombre, quien, monto, fecha],
    encabezado: [],
    botones,
  }
}

export type TareaAviso = { id: string; descripcion: string; campo: string; potrero: string | null }
/**
 * Tareas que vencen hoy (util_recordatorio_v1): encabezado con la fecha; cuerpo con nombre, campo y tarea.
 * Con varias: «3 tareas» y el texto libre las lista. Botones «Listo» y «Recordámelo mañana».
 */
export function avisoTareas(items: TareaAviso[], d: { nombre: string; envioId: string; hoy: string }): AvisoArmado {
  if (!items.length) throw new Error('Aviso sin tareas')
  const uno = items.length === 1 ? items[0] : null
  const campos = [...new Set(items.map((x) => x.campo))]
  const donde = campos.length === 1 ? campos[0] : 'tus campos'
  const que = (x: TareaAviso) => `${x.descripcion}${x.potrero ? ` (${x.potrero})` : ''}`
  const tarea = uno ? que(uno) : `${items.length} tareas`
  const ref = uno ? uno.id : GRUPO + d.envioId
  const botones = [`watarea|hecha|${ref}`, `watarea|manana|${ref}`]
  const lista = uno ? '' : '\n' + items.slice(0, 10).map((x) => `• ${que(x)}${campos.length > 1 ? ` · ${x.campo}` : ''}`).join('\n') + (items.length > 10 ? `\n• y ${items.length - 10} más` : '') + '\n'
  const fecha = ddmm(d.hoy)
  const texto = `*Recordatorio · ${fecha}*\n\nHola${d.nombre ? ` ${d.nombre}` : ''} 👋 Pendiente para hoy en ${donde}:\n\n*${tarea}*\n${lista}\n¿Ya lo hiciste?`
  return {
    mensaje: { texto, botones: [{ id: botones[0], titulo: 'Listo' }, { id: botones[1], titulo: 'Recordámelo mañana' }] },
    variables: [d.nombre, donde, tarea],
    encabezado: [fecha],
    botones,
  }
}

/** La forma de cada plantilla, para comprobar en Meta que la aprobada coincide con lo que se manda. */
export type FormaPlantilla = { cuerpo?: number; encabezado?: number; formatoEncabezado?: 'TEXT' | 'DOCUMENT'; botones?: number }
export const FORMA: Record<'pago' | 'cobro' | 'recordatorio', FormaPlantilla> = {
  pago: { cuerpo: 4, encabezado: 0, botones: 3 },
  cobro: { cuerpo: 4, encabezado: 0, botones: 3 },
  recordatorio: { cuerpo: 3, encabezado: 1, formatoEncabezado: 'TEXT', botones: 2 },
}
export const plantillaDelEnvio = (t: TipoEnvio): 'pago' | 'cobro' | 'recordatorio' | null =>
  t === 'pagos' ? 'pago' : t === 'cobros' ? 'cobro' : t === 'tareas' ? 'recordatorio' : null

type ComponenteMeta = { type: string; format?: string; text?: string; buttons?: unknown[] }
/** Cuántas variables distintas ({{1}}, {{2}}…) tiene un texto de plantilla. */
export const variablesEn = (texto = '') => new Set(texto.match(/\{\{\s*\d+\s*\}\}/g)?.map((x) => x.replace(/\s/g, '')) ?? []).size
/** ¿La plantilla de Meta está aprobada en es_AR y tiene la forma esperada? (el nombre lo filtra quien llama). */
export function coincideForma(t: { status: string; language: string; components?: ComponenteMeta[] }, f: FormaPlantilla): boolean {
  if (t.status !== 'APPROVED' || t.language !== 'es_AR') return false
  const c = t.components ?? []
  const header = c.find((x) => x.type === 'HEADER'), body = c.find((x) => x.type === 'BODY'), buttons = c.find((x) => x.type === 'BUTTONS')
  if (f.formatoEncabezado && header?.format !== f.formatoEncabezado) return false
  if (f.encabezado !== undefined && (header?.format && header.format !== 'TEXT' ? 0 : variablesEn(header?.text)) !== f.encabezado) return false
  if (f.cuerpo !== undefined && variablesEn(body?.text) !== f.cuerpo) return false
  if (f.botones !== undefined && (buttons?.buttons?.length ?? 0) !== f.botones) return false
  return true
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
export type BotonVencimiento =
  | { accion: 'ya' | 'manana' | 'ver'; ref: string; grupo: boolean }
  | { accion: 'deshacer'; ref: string; grupo: false; fecha: string }
/** `wavence|ya|<id>`, `wavence|manana|g:<envio>`, `wavence|deshacer|<id>|<fecha>`… null si no es válido. */
export function leerBotonVencimiento(payload: string): BotonVencimiento | null {
  const [pre, accion, ref = '', fecha] = payload.split('|')
  if (pre !== 'wavence') return null
  const grupo = esGrupo(ref), id = grupo ? ref.slice(GRUPO.length) : ref
  if (!UUID.test(id)) return null
  if (accion === 'deshacer') return !grupo && /^\d{4}-\d{2}-\d{2}$/.test(fecha ?? '') ? { accion, ref: id, grupo: false, fecha: fecha! } : null
  if (accion === 'ya' || accion === 'manana' || accion === 'ver') return { accion, ref: id, grupo }
  return null
}
export type BotonTarea = { accion: 'hecha' | 'manana' | 'ver' | 'dia'; ref: string; grupo: boolean }
  | { accion: 'al'; ref: string; grupo: false; fecha: string } | { accion: 'volver'; ref: string; grupo: false; fecha: string; desde: string }
/**
 * `watarea|hecha|<id>`, `watarea|manana|g:<envio>`; de una sola: `ver` (cómo está), `dia` (elegir otro día), `al|<id>|<fecha>`
 * (pasarla a ese día) y `volver|<id>|<la de antes>|<la que le puso el bot>` (Deshacer).
 */
export function leerBotonTarea(payload: string): BotonTarea | null {
  const [pre, accion, ref = '', fecha = '', desde = ''] = payload.split('|')
  if (pre !== 'watarea') return null
  const grupo = esGrupo(ref), id = grupo ? ref.slice(GRUPO.length) : ref
  if (accion === 'al') return !grupo && UUID.test(id) && esFecha(fecha) ? { accion, ref: id, grupo: false, fecha } : null
  if (accion === 'volver') return !grupo && UUID.test(id) && esFecha(fecha) && esFecha(desde) ? { accion, ref: id, grupo: false, fecha, desde } : null
  if (accion === 'ver' || accion === 'dia') return !grupo && UUID.test(id) ? { accion, ref: id, grupo: false } : null
  if (accion !== 'hecha' && accion !== 'manana') return null
  return UUID.test(id) ? { accion, ref: id, grupo } : null
}

/** El Deshacer de «Ya está» vale el mismo día o el siguiente, y sólo si sigue con la fecha que puso el bot. */
export const deshacerVigente = (fechaMarcada: string, hoy: string) => fechaMarcada <= hoy && fechaMarcada >= sumarDias(hoy, -1)
