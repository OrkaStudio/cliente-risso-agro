// Inicio · «Lo de hoy» (Lau eligió la muestra A el 09/12; 11/12: «seccionarlo mejor, que no quede un texto gigante»):
// un renglón por campo y uno para la plata, cada uno con ítems cortos (qué + dónde o cuánto), no una oración.
// Los potreros con lo mismo van juntos («Aguada bajando · 11B, 7B y 5B»). Con más de tres campos con novedades, los que
// sobran se nombran al final. Puro.

import type { Cargado } from '../lo-cargado'
import type { Cosa } from './dia'
import { queConNota } from '@/features/agenda/tropero/tarea-campo'

export type TonoParte = 'urgente' | 'aviso' | 'nuevo'

/** Un ítem del renglón: qué pasa (`texto`), dónde o cuánto (`dato`, en suave), su color y lo que abre. */
export type Parte = { key: string; texto: string; dato?: string; tono: TonoParte; cosas: Cosa[]; cargas: Cargado[] }

/** Un renglón: un campo (con su letra y color) o la plata. */
export type Renglon = { key: string; campoId: string | null; titulo: string; partes: Parte[]; urgente: boolean }

export type CampoDeLaFrase = { id: string; nombre: string; letra: string; color: string }

const cuantas = (n: number) => (n === 1 ? '1 cosa' : `${n} cosas`)
const pesos = (n: number) => (n >= 1_000_000 ? `$${(n / 1_000_000).toLocaleString('es-AR', { maximumFractionDigits: 1 })}M` : `$${Math.round(n).toLocaleString('es-AR')}`)
const mayuscula = (x: string) => x.charAt(0).toUpperCase() + x.slice(1)
/** «11B», «11B y 7B», «11B, 7B y 5B». */
export const lista = (xs: string[]) => (xs.length < 2 ? (xs[0] ?? '') : `${xs.slice(0, -1).join(', ')} y ${xs.at(-1)}`)
const primerNombre = (s: string) => s.trim().split(/\s+/)[0] ?? s

/** La nota de una novedad, como mucho `max` letras y cortada entre palabras (AGE-05): la pastilla es corta; la nota
 *  entera está en la fila de «Para atender» / «Para hacer», que va en dos renglones. */
export function corta(nota: string, max = 40): string {
  const t = nota.trim().replace(/\s+/g, ' ')
  if (t.length <= max) return t
  const hasta = t.lastIndexOf(' ', max)
  return `${t.slice(0, hasta > max / 2 ? hasta : max).replace(/[\s,.;:]+$/, '')}…`
}

/** Las cargas de otros desde la visita anterior, de a una persona: «Fran cargó 3 cosas». */
function partesDeCargas(cargas: Cargado[], prefijo: string, nombreDe: (id: string) => string): Parte[] {
  // Por cómo se lee el nombre: dos personas que se llaman igual no se repiten en la frase («Tito cargó… y Tito cargó…»).
  const porNombre = new Map<string, Cargado[]>()
  for (const c of cargas) if (c.createdBy) { const n = primerNombre(nombreDe(c.createdBy)); porNombre.set(n, [...(porNombre.get(n) ?? []), c]) }
  return [...porNombre].map(([quien, xs]) => ({ key: `${prefijo}-n-${quien}`, texto: `${quien} cargó`, dato: cuantas(xs.length), tono: 'nuevo' as const, cosas: [], cargas: xs }))
}

/** Las tareas del campo, contadas: «una tarea vencida», «2 tareas para hoy». */
function partesDeTareas(campoId: string, cosas: Cosa[]): Parte[] {
  const tareas = cosas.filter((c) => c.tarea)
  const vencidas = tareas.filter((c) => c.tono === 'problema')
  const hoy = tareas.filter((c) => c.tono !== 'problema')
  return [
    ...(vencidas.length ? [{ key: `${campoId}-tareas-vencidas`, texto: vencidas.length === 1 ? 'Tarea vencida' : `${vencidas.length} tareas vencidas`, tono: 'urgente' as const, cosas: vencidas, cargas: [] }] : []),
    ...(hoy.length ? [{ key: `${campoId}-tareas-hoy`, texto: hoy.length === 1 ? 'Tarea para hoy' : `${hoy.length} tareas para hoy`, tono: 'aviso' as const, cosas: hoy, cargas: [] }] : []),
  ]
}

/** Lo de un campo: cada potrero que pide ir, si hace rato no se recorre, sus tareas y lo nuevo que cargó su gente. */
function partesDeCampo(campoId: string, cosas: Cosa[], cargas: Cargado[], nombreDe: (id: string) => string): Parte[] {
  const partes: Parte[] = []
  // Los potreros con el mismo problema, juntos: «Aguada bajando · 11B, 7B y 5B». Una novedad dice qué anotó la recorrida
  // («Novedad: eléctrico cortado · 8B», AGE-05), así que sólo se juntan las que dicen lo mismo.
  const porQue = new Map<string, Cosa[]>()
  for (const c of cosas) if (c.key.startsWith('p-')) { const k = queConNota(c.que, c.nota && corta(c.nota)); porQue.set(k, [...(porQue.get(k) ?? []), c]) }
  for (const [que, xs] of porQue)
    partes.push({ key: xs[0]!.key, texto: mayuscula(que), dato: lista(xs.map((c) => c.lugar)), tono: xs.some((c) => c.tono === 'problema') ? 'urgente' : 'aviso', cosas: xs, cargas: [] })
  for (const c of cosas)
    if (c.key.startsWith('r-'))
      partes.push(c.que === 'Nunca se recorrió' ? { key: c.key, texto: 'Nunca se recorrió', tono: 'aviso', cosas: [c], cargas: [] } : { key: c.key, texto: 'Sin recorrer', dato: c.datos[0], tono: 'aviso', cosas: [c], cargas: [] })
  return [...partes, ...partesDeTareas(campoId, cosas), ...partesDeCargas(cargas, campoId, nombreDe)]
}

/** La plata: lo vencido (pagos y cobros aparte) y lo que vence en los próximos días. */
function partesDePlata(cosas: Cosa[], cargas: Cargado[], nombreDe: (id: string) => string): Parte[] {
  const v = cosas.filter((c) => c.plata)
  const grupo = (xs: Cosa[], key: string, texto: (n: number) => string, tono: TonoParte, conMonto = true): Parte[] =>
    xs.length ? [{ key, texto: texto(xs.length), dato: conMonto ? pesos(xs.reduce((s, c) => s + (c.plata?.monto ?? 0), 0)) : undefined, tono, cosas: xs, cargas: [] }] : []
  return [
    ...grupo(v.filter((c) => c.plata!.vencido && !c.plata!.cobro), 'pagos-vencidos', (n) => (n === 1 ? 'Pago vencido' : `${n} pagos vencidos`), 'urgente'),
    ...grupo(v.filter((c) => c.plata!.vencido && c.plata!.cobro), 'cobros-vencidos', (n) => (n === 1 ? 'Cobro atrasado' : `${n} cobros atrasados`), 'urgente'),
    ...grupo(v.filter((c) => !c.plata!.vencido), 'por-vencer', (n) => (n === 1 ? 'Vence en estos días' : `${n} vencen en estos días`), 'aviso', false),
    ...partesDeCargas(cargas, 'plata', nombreDe),
  ]
}

/**
 * Los renglones de la frase, los más urgentes primero. `cosas`: lo de `cosasParaHoy` (sin tope); `cargas`: lo que
 * cargaron otros desde la visita anterior; `campos`: los de la cuenta (o sólo el elegido).
 */
export function frasesDelDia({ cosas, cargas, campos, nombreDe }: { cosas: Cosa[]; cargas: Cargado[]; campos: CampoDeLaFrase[]; nombreDe: (id: string) => string }): Renglon[] {
  const renglones: Renglon[] = []
  for (const campo of campos) {
    const partes = partesDeCampo(campo.id, cosas.filter((c) => c.campoId === campo.id), cargas.filter((c) => c.campoId === campo.id && c.tono !== 'plata'), nombreDe)
    if (partes.length) renglones.push({ key: campo.id, campoId: campo.id, titulo: campo.nombre, partes, urgente: partes.some((p) => p.tono === 'urgente') })
  }
  renglones.sort((a, b) => Number(b.urgente) - Number(a.urgente))
  const plata = partesDePlata(cosas, cargas.filter((c) => c.tono === 'plata'), nombreDe)
  if (plata.length) renglones.push({ key: 'plata', campoId: null, titulo: 'La plata', partes: plata, urgente: plata.some((p) => p.tono === 'urgente') })
  return renglones
}

/** Renglones a la vista y el resto como botones («Ver también»), para cuando hay muchos campos. */
export function partirRenglones(rs: Renglon[], max = 3): { vista: Renglon[]; resto: Renglon[] } {
  const campos = rs.filter((r) => r.campoId)
  const plata = rs.filter((r) => !r.campoId)
  return { vista: [...campos.slice(0, max), ...plata], resto: campos.slice(max) }
}
