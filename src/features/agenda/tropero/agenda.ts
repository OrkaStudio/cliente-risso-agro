import type { Vencimiento } from '@/features/agenda/api'
import { abierta, type Tarea } from '@/features/tareas/tareas'

// Agenda (rediseño, Figma página 35 «Agenda»): las cuentas de cada pestaña.
// Sin React ni red.

const MS_DIA = 86_400_000
const dia = (ymd: string) => Date.parse(`${ymd}T12:00:00`)
export const diasEntre = (desde: string, hasta: string) => Math.round((dia(hasta) - dia(desde)) / MS_DIA)
const sumarDias = (ymd: string, n: number) => new Date(dia(ymd) + n * MS_DIA).toISOString().slice(0, 10)

const MESES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre']
export const nombreMes = (ym: string) => MESES[Number(ym.slice(5, 7)) - 1] ?? ''
export const mesCorto = (ymd: string) => nombreMes(ymd.slice(0, 7)).slice(0, 3)

export const pendiente = (v: Vencimiento) => v.estado === 'pendiente' && !!v.fechaVencimiento
export const pagado = (v: Vencimiento) => v.estado === 'liquidado' && !!v.fechaCobroPago
/** La fecha en que cae en la Agenda: el vencimiento si falta, el día que se pagó si ya está. */
export const fechaDe = (v: Vencimiento) => (pendiente(v) ? v.fechaVencimiento! : (v.fechaCobroPago ?? v.fechaVencimiento ?? ''))

/** El nombre de una fila: lo que se anotó, sin el «(cuota 2/6)» ni lo pactado del alquiler. */
export function tituloDe(v: Vencimiento): string {
  const t = (v.descripcion || v.categoria || (v.tipo === 'ingreso' ? 'Cobro' : 'Pago')).replace(/\s*\(cuota \d+\/\d+\)$/i, '').split(' · ')[0]!
  // «eCheq» se escribe así: no se le pone mayúscula.
  return /^eCheq/i.test(t) ? `eCheq${t.slice(5)}` : t.charAt(0).toUpperCase() + t.slice(1)
}

/** Lo pactado del alquiler («1.552 kg de novillo/mes»), si la descripción lo trae. */
export const pactadoDe = (v: Vencimiento): string | null => {
  const x = (v.descripcion ?? '').replace(/\s*\(cuota \d+\/\d+\)$/i, '').split(' · ')[1] ?? null
  // En pesos y ya actualizado (22/12): el monto viejo no se muestra como si siguiera valiendo.
  const enPesos = /^\$ ?([\d.]+(?:,\d+)?)/.exec(x ?? '')
  return enPesos && Math.abs(Number(enPesos[1]!.replace(/\./g, '').replace(',', '.')) - v.monto) >= 1 ? null : x
}

const PACTADO = /^(?:US\$ [\d.,]+|[\d.,]+ (?:kg|qq)(?: de [a-záéíóú]+)?)(?= \(|$)/i
/** Lo que toca en un pago, entero: «70 kg de novillo», «US$ 5.000». */
const pactadoEntero = (descripcion: string | null | undefined) => PACTADO.exec((descripcion ?? '').split(' · ')[1] ?? '')?.[0] ?? null
/**
 * Un pago sin monto (Lau, 21/12: «no nos la podemos jugar a poner un monto nosotros»): el alquiler en kilos,
 * quintales o dólares se guarda en 0 y los pesos se ponen al pagarlo. Devuelve lo que se muestra en lugar del
 * monto: lo pactado («4.200 kg», «US$ 5.000»), o vacío si no se sabe: nunca «sin monto». Con monto, null.
 */
export function enLugarDelMonto(monto: number | null | undefined, descripcion: string | null | undefined): string | null {
  if ((monto ?? 0) > 0) return null
  return (pactadoEntero(descripcion) ?? '').replace(/ de .*$/, '')
}
export const enLoPactado = (v: Vencimiento): string | null => (pendiente(v) ? enLugarDelMonto(v.monto, v.descripcion) : null)
/** El monto de una fila con su signo: «−$4.200», «−70 kg»; vacío si no hay qué mostrar. */
export function montoConSigno(v: Vencimiento, formato: (n: number) => string): string {
  const x = enLoPactado(v)
  return x === '' ? '' : `${v.tipo === 'ingreso' ? '+' : '−'}${x ?? formato(v.monto)}`
}
/** Lo que se debe en kilos, quintales o dólares, sumado: «140 kg de novillo». Va al lado del total en pesos, que no lo incluye. */
export const ademasDePesos = (items: Vencimiento[]): string | null => sumaPactada(items.filter((v) => enLoPactado(v) !== null))
/** La suma de lo pactado en otra cosa que pesos, por unidad. */
export function sumaPactada(items: { descripcion: string | null }[]): string | null {
  const suma = new Map<string, number>()
  for (const v of items) {
    const m = /^(US\$ )?([\d.,]+)(.*)$/.exec(pactadoEntero(v.descripcion) ?? '')
    if (!m) continue
    const unidad = m[1] ?? m[3]!
    suma.set(unidad, (suma.get(unidad) ?? 0) + Number(m[2]!.replace(/\./g, '').replace(',', '.')))
  }
  const partes = [...suma].map(([u, n]) => { const x = n.toLocaleString('es-AR', { maximumFractionDigits: 2 }); return u.startsWith('US$') ? `${u}${x}` : `${x}${u}` })
  return partes.length ? enLista(partes) : null
}
/** «a», «a y b», «a, b y c». */
const enLista = (xs: string[]) => (xs.length > 1 ? `${xs.slice(0, -1).join(', ')} y ${xs.at(-1)}` : xs[0] ?? '')
/** «Alquiler La Loma (cuota 1/4)»: sin lo pactado ni hasta cuándo, que en una lista tapan de qué es. */
export const sinContrato = (d: string): string => d.replace(/ · .+ · hasta \d{2}\/\d{2}\/\d{4}/, '')
/**
 * Lo que ya venció y no está en los gastos porque nadie puso los pesos (Lau, 21/12): el alquiler en kilos,
 * quintales o dólares. Del más viejo al más nuevo. Lo que vence hoy todavía no falta.
 */
export function gastosSinPesos(items: Vencimiento[], hoy: string, campoId: string | null = null): Vencimiento[] {
  return items
    .filter((v) => v.tipo === 'gasto' && enLoPactado(v) !== null && v.fechaVencimiento! < hoy && (!campoId || v.campoId === campoId))
    .sort((a, b) => a.fechaVencimiento!.localeCompare(b.fechaVencimiento!))
}
/** Hasta cuándo es el contrato del alquiler, si lo dice. */
export const contratoHasta = (v: Vencimiento): string | null => / · hasta (\d{2}\/\d{2}\/\d{4})/.exec(v.descripcion ?? '')?.[1] ?? null

/** Desde cuándo es el contrato, si lo pusieron (Grancar, 22/12). */
export const contratoDesde = (v: Pick<Vencimiento, 'descripcion'>): string | null => / · desde (\d{2}\/\d{2}\/\d{4}) · hasta /.exec(v.descripcion ?? '')?.[1] ?? null
/**
 * La descripción con el inicio del contrato puesto, cambiado o sacado (null): «… · desde 01/08/2025 · hasta 31/07/2030».
 * Va justo antes del «hasta»: lo pactado sigue segundo, que es donde lo leen la Agenda y el bot.
 */
export const conInicio = (descripcion: string, inicio: string | null): string =>
  descripcion.replace(/(?: · desde \d{2}\/\d{2}\/\d{4})?( · hasta \d{2}\/\d{2}\/\d{4})/, (_, hasta: string) => `${inicio ? ` · desde ${inicio.split('-').reverse().join('/')}` : ''}${hasta}`)

/** Los próximos 30 días: lo que se cobra, lo que se paga y lo vencido (también cuenta: hay que pagarlo). */
export function proximos30(items: Vencimiento[], hoy: string) {
  const hasta = sumarDias(hoy, 30)
  let cobra = 0
  let paga = 0
  let vencidas = 0
  for (const v of items) {
    if (!pendiente(v) || v.fechaVencimiento! > hasta) continue
    if (v.fechaVencimiento! < hoy) vencidas++
    if (v.tipo === 'ingreso') cobra += v.monto
    else paga += v.monto
  }
  return { cobra, paga, queda: cobra - paga, vencidas }
}

/** «Venció hace 2 días», «Vence hoy», «En 9 días»: para el encabezado del panel. */
export function cuandoVence(f: string, hoy: string): { texto: string; tono: 'mal' | 'atencion' | 'bien' } {
  const d = diasEntre(hoy, f)
  if (d < 0) return { texto: d === -1 ? 'Venció ayer' : `Venció hace ${-d} días`, tono: 'mal' }
  if (d === 0) return { texto: 'Vence hoy', tono: 'atencion' }
  if (d === 1) return { texto: 'Vence mañana', tono: 'atencion' }
  return { texto: `En ${d} días`, tono: d <= 7 ? 'atencion' : 'bien' }
}

export type EstadoCheque = 'En cartera' | 'Por debitar' | 'Cobrado' | 'Debitado'

/**
 * Los cheques: los que tenés para cobrar (en cartera), los que diste (por debitar) y los ya cerrados, recientes.
 *
 * Los montos del resumen («tenés X para cobrar y diste Y que te van a debitar») suman sólo
 * los pendientes de hoy en adelante: son los mismos que lista la Agenda por semana con el
 * filtro Cheques (AGE-03: el resumen decía $45,4M y la lista salía vacía, porque sumaba
 * cheques de más allá de las semanas a la vista y los ya vencidos). Los vencidos sin marcar
 * se cuentan aparte, como en el resto de la Agenda: casi siempre ya se debitaron o se cobraron.
 */
export function cheques(items: Vencimiento[], hoy: string) {
  const desde = sumarDias(hoy, -60)
  const lista = items
    .filter((v) => v.medio === 'cheque' && (pendiente(v) || (pagado(v) && v.fechaCobroPago! >= desde)))
    .map((v) => ({ v, estado: (pendiente(v) ? (v.tipo === 'ingreso' ? 'En cartera' : 'Por debitar') : v.tipo === 'ingreso' ? 'Cobrado' : 'Debitado') as EstadoCheque }))
    .sort((a, b) => Number(pagado(a.v)) - Number(pagado(b.v)) || fechaDe(a.v).localeCompare(fechaDe(b.v)))
  const aVenir = lista.filter((c) => pendiente(c.v) && c.v.fechaVencimiento! >= hoy)
  const enCartera = aVenir.filter((c) => c.estado === 'En cartera').reduce((s, c) => s + c.v.monto, 0)
  const emitidos = aVenir.filter((c) => c.estado === 'Por debitar').reduce((s, c) => s + c.v.monto, 0)
  const vencidos = lista.filter((c) => pendiente(c.v) && c.v.fechaVencimiento! < hoy).length
  return { lista, enCartera, emitidos, vencidos }
}

/** Cuántas semanas, desde la de hoy, hacen falta para llegar al último pendiente (al menos una). */
export function semanasHastaElUltimo(items: Vencimiento[], hoy: string): number {
  const ultimo = items.reduce((m, v) => (pendiente(v) && v.fechaVencimiento! > m ? v.fechaVencimiento! : m), hoy)
  const dow = (new Date(dia(hoy)).getUTCDay() + 6) % 7
  return Math.floor(diasEntre(sumarDias(hoy, -dow), ultimo) / 7) + 1
}

/** Las semanas del mes para el calendario (de lunes a domingo), con los días de afuera para completar. */
export function semanasDelMes(ym: string): string[][] {
  const primero = `${ym}-01`
  const dow = (new Date(dia(primero)).getUTCDay() + 6) % 7
  let d = sumarDias(primero, -dow)
  const semanas: string[][] = []
  do {
    const s: string[] = []
    for (let i = 0; i < 7; i++) {
      s.push(d)
      d = sumarDias(d, 1)
    }
    semanas.push(s)
  } while (d.slice(0, 7) === ym)
  return semanas
}
export const mesVecino = (ym: string, n: number) => {
  const [a, m] = ym.split('-').map(Number) as [number, number]
  return new Date(Date.UTC(a, m - 1 + n, 1)).toISOString().slice(0, 7)
}

/**
 * Lo que cae en un día de la Agenda: un pago o cobro, o una tarea del campo (10/12). Las tareas no son plata: se
 * muestran pero no suman en ningún total.
 */
export type EnAgenda = { tipo: 'plata'; v: Vencimiento } | { tipo: 'tarea'; t: Tarea }
export const keyDe = (x: EnAgenda) => (x.tipo === 'plata' ? x.v.id : `t-${x.t.id}`)
/** El día en que cae: la tarea, el que vence. */
export const fechaDeCosa = (x: EnAgenda) => (x.tipo === 'plata' ? fechaDe(x.v) : x.t.vence)
/** Lo atrasado primero, después lo que falta, al final lo resuelto. */
const pesoDe = (x: EnAgenda, hoy: string) => {
  const resuelto = x.tipo === 'plata' ? !pendiente(x.v) : !abierta(x.t)
  return resuelto ? 2 : fechaDeCosa(x) < hoy ? 0 : 1
}
/** Con el mismo apuro, la tarea antes que la plata: la plata ya está sumada arriba y en un día lleno la tarea no se pierde. */
const ordenar = (hoy: string) => (a: EnAgenda, b: EnAgenda) =>
  pesoDe(a, hoy) - pesoDe(b, hoy) || Number(a.tipo === 'plata') - Number(b.tipo === 'plata') || (a.tipo === 'plata' && b.tipo === 'plata' ? b.v.monto - a.v.monto : 0)

/** `items` y los totales son sólo la plata; `cosas`, todo lo que se muestra ese día (plata y tareas), en orden. */
export type Dia = { fecha: string; items: Vencimiento[]; cosas: EnAgenda[]; entra: number; sale: number; vencido: boolean; todoPagado: boolean }

/**
 * Lo de cada día del calendario: qué entra y qué sale (lo pendiente y lo ya
 * pagado, por la fecha en que cae), si algo quedó atrasado y si ya está todo
 * resuelto. Ordenado: lo atrasado primero, después lo que falta, al final lo pagado.
 * Las tareas van en `cosas` el día que vencen; no tocan los montos.
 */
export function porDia(items: Vencimiento[], hoy: string, tareas: Tarea[] = []): Map<string, Dia> {
  const dias = new Map<string, Dia>()
  const delDia = (f: string) => dias.get(f) ?? { fecha: f, items: [], cosas: [], entra: 0, sale: 0, vencido: false, todoPagado: true }
  for (const v of items) {
    const f = fechaDe(v)
    if (!f) continue
    const d = delDia(f)
    d.items.push(v)
    d.cosas.push({ tipo: 'plata', v })
    if (v.tipo === 'ingreso') d.entra += v.monto
    else d.sale += v.monto
    if (pendiente(v)) {
      d.todoPagado = false
      if (f < hoy) d.vencido = true
    }
    dias.set(f, d)
  }
  for (const t of tareas) {
    const d = delDia(t.vence)
    d.cosas.push({ tipo: 'tarea', t })
    dias.set(t.vence, d)
  }
  const peso = (v: Vencimiento) => (pendiente(v) ? (fechaDe(v) < hoy ? 0 : 1) : 2)
  for (const d of dias.values()) {
    d.items.sort((a, b) => peso(a) - peso(b) || b.monto - a.monto)
    d.cosas.sort(ordenar(hoy))
  }
  return dias
}

/** `items` y los montos, la plata; `cosas`, lo que se muestra (plata y tareas). */
export type Semana = { desde: string; hasta: string; titulo: string; items: Vencimiento[]; cosas: EnAgenda[]; sale: number; entra: number }

/** «Cuota 2 de 6», si la descripción la trae. */
export const cuotaDe = (v: Vencimiento): string | null => {
  const m = /\(cuota (\d+)\/(\d+)\)/i.exec(v.descripcion ?? '')
  return m ? `Cuota ${m[1]} de ${m[2]}` : null
}

/**
 * Las semanas que vienen (de lunes a domingo), desde la de hoy, con lo que
 * vence en cada una (lo pendiente, más lo que ya se resolvió esta semana) y
 * cuánto sale y entra. Lo vencido de antes no va acá: se pregunta aparte.
 * Las tareas abiertas van en su semana; las atrasadas, en la de hoy (no hay otro lugar
 * donde resolverlas), y las hechas, en la de hoy si vencían esta semana.
 */
export function semanasQueVienen(items: Vencimiento[], hoy: string, n: number, tareas: Tarea[] = []): Semana[] {
  const dow = (new Date(dia(hoy)).getUTCDay() + 6) % 7
  const lunes = sumarDias(hoy, -dow)
  const r: Semana[] = []
  for (let i = 0; i < n; i++) {
    const desde = sumarDias(lunes, i * 7)
    const hasta = sumarDias(desde, 6)
    const enSemana = items
      .filter((v) => {
        const f = fechaDe(v)
        if (f < desde || f > hasta) return false
        if (pendiente(v)) return f >= hoy
        return i === 0 && pagado(v)
      })
      .sort((a, b) => fechaDe(a).localeCompare(fechaDe(b)) || Number(pagado(a)) - Number(pagado(b)))
    const tareasSemana = tareas.filter((t) => (abierta(t) ? (t.vence >= desde || i === 0) && t.vence <= hasta : i === 0 && t.vence >= desde && t.vence <= hasta))
    const cosas: EnAgenda[] = [...enSemana.map((v) => ({ tipo: 'plata' as const, v })), ...tareasSemana.map((t) => ({ tipo: 'tarea' as const, t }))].sort(
      (a, b) => fechaDeCosa(a).localeCompare(fechaDeCosa(b)) || ordenar(hoy)(a, b),
    )
    const pend = enSemana.filter(pendiente)
    const rango = desde.slice(5, 7) === hasta.slice(5, 7) ? `${Number(desde.slice(8))} al ${Number(hasta.slice(8))} de ${nombreMes(hasta.slice(0, 7))}` : `${Number(desde.slice(8))} de ${mesCorto(desde)} al ${Number(hasta.slice(8))} de ${mesCorto(hasta)}`
    r.push({
      desde,
      hasta,
      titulo: i === 0 ? 'Esta semana' : i === 1 ? 'La semana que viene' : `Del ${rango}`,
      items: enSemana,
      cosas,
      sale: pend.filter((v) => v.tipo === 'gasto').reduce((s, v) => s + v.monto, 0),
      entra: pend.filter((v) => v.tipo === 'ingreso').reduce((s, v) => s + v.monto, 0),
    })
  }
  return r
}

const mayusculaInicial = (s: string) => s.charAt(0).toUpperCase() + s.slice(1)
const fechaCorta = (f: string) => `${Number(f.slice(8, 10))} de ${mesCorto(f)}`

/** Con qué se paga, en palabras («eCheq Galicia 123», «Mercado Pago», o lo que escribieron en «Otra»). */
export const medioDe = (v: Vencimiento): string | null =>
  v.medio === 'cheque' ? [v.esEcheq ? 'eCheq' : 'Cheque', v.chequeBanco, v.chequeNumero].filter(Boolean).join(' ') : v.medio === 'mercadopago' ? 'Mercado Pago' : v.medio === 'otro' ? v.chequeBanco : v.medio ? mayusculaInicial(v.medio) : null

/**
 * Qué es cada cosa, para el color y la etiqueta. Lo pagado o cobrado va en
 * gris: el verde es sólo plata que entra (Lau, 05/11: «lo pagado no puede estar
 * en verde, se confunde con un ingreso»); lo que debés, en rojo.
 */
export type Clase = 'paga' | 'vencido' | 'cobra' | 'hecho'
export function claseDe(v: Vencimiento, hoy: string): Clase {
  if (!pendiente(v)) return 'hecho'
  if (fechaDe(v) < hoy) return 'vencido'
  return v.tipo === 'ingreso' ? 'cobra' : 'paga'
}

/** La etiqueta de estado: cuándo vence, hace cuánto venció o cuándo se pagó. */
export function estadoTexto(v: Vencimiento, hoy: string): { texto: string; clase: Clase } {
  const clase = claseDe(v, hoy)
  const cobro = v.tipo === 'ingreso'
  if (clase === 'hecho') return { texto: `${cobro ? 'Cobrado' : 'Pagado'}${v.fechaCobroPago ? ` el ${fechaCorta(v.fechaCobroPago)}` : ''}`, clase }
  const c = cuandoVence(fechaDe(v), hoy)
  return { texto: clase === 'vencido' ? `${c.texto}, sin ${cobro ? 'cobrar' : 'pagar'}` : c.texto, clase }
}

export const PILDORA: Record<Clase, string> = {
  paga: 'bg-estado-problema-suave text-estado-problema-texto',
  vencido: 'bg-estado-problema text-superficie',
  cobra: 'bg-estado-bien-suave text-estado-bien-texto',
  hecho: 'bg-superficie-hundida text-texto-suave',
}

/** Los datos de una cosa, en filas: en qué, de qué campo, a quién, cuota, cómo. */
export function datosDe(v: Vencimiento): [string, string][] {
  const cobro = v.tipo === 'ingreso'
  const filas: [string, string | null][] = [
    ['En qué', v.categoria],
    ['Campo', v.campo],
    [cobro ? 'Te paga' : 'A quién', v.contraparte],
    ['Cuota', cuotaDe(v)],
    ['Pactado', pactadoDe(v)],
    ['Contrato desde', contratoDesde(v)],
    ['Contrato hasta', contratoHasta(v)],
    ['Cómo', medioDe(v)],
  ]
  return filas.filter((f): f is [string, string] => !!f[1])
}

/** El monto en «Lo que viene» de Plata: con signo, o lo pactado («−70 kg») si no está en pesos. */
export function montoDeLoQueViene(p: { tipo: string | null; monto: number | null; descripcion: string | null }, formato: (conSigno: number) => string): string {
  const x = enLugarDelMonto(p.monto, p.descripcion)
  if (x === null) return formato((p.tipo === 'ingreso' ? 1 : -1) * (p.monto ?? 0))
  return x && `${p.tipo === 'ingreso' ? '+' : '−'}${x}`
}
