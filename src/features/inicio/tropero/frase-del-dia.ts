// Inicio · «La frase del día» (Lau eligió la muestra A el 09/12, con algo de la C): lo de hoy contado como lo
// contaría el encargado, un renglón por campo y uno para la plata. Cada parte resaltada se toca y abre lo suyo.
// Con más de tres campos con novedades, los que sobran van como botones («Ver también»). Puro.

import type { Cargado } from '../lo-cargado'
import type { Cosa } from './dia'

export type TonoParte = 'urgente' | 'aviso' | 'nuevo'

/** Una parte resaltada de la frase: el texto, su color y lo que abre. */
export type Parte = { key: string; texto: string; tono: TonoParte; cosas: Cosa[]; cargas: Cargado[] }

/** Un renglón: un campo (con su letra y color) o la plata. */
export type Renglon = { key: string; campoId: string | null; titulo: string; partes: Parte[]; urgente: boolean }

export type CampoDeLaFrase = { id: string; nombre: string; letra: string; color: string }

const cuantas = (n: number) => (n === 1 ? 'una cosa' : `${n} cosas`)
const pesos = (n: number) => (n >= 1_000_000 ? `$${(n / 1_000_000).toLocaleString('es-AR', { maximumFractionDigits: 1 })} millones` : `$${Math.round(n).toLocaleString('es-AR')}`)
const primerNombre = (s: string) => s.trim().split(/\s+/)[0] ?? s

/** Las cargas de otros desde la visita anterior, de a una persona: «Fran cargó 3 cosas». */
function partesDeCargas(cargas: Cargado[], prefijo: string, nombreDe: (id: string) => string): Parte[] {
  // Por cómo se lee el nombre: dos personas que se llaman igual no se repiten en la frase («Tito cargó… y Tito cargó…»).
  const porNombre = new Map<string, Cargado[]>()
  for (const c of cargas) if (c.createdBy) { const n = primerNombre(nombreDe(c.createdBy)); porNombre.set(n, [...(porNombre.get(n) ?? []), c]) }
  return [...porNombre].map(([quien, xs]) => ({ key: `${prefijo}-n-${quien}`, texto: `${quien} cargó ${cuantas(xs.length)}`, tono: 'nuevo' as const, cosas: [], cargas: xs }))
}

/** Las tareas del campo, contadas: «una tarea vencida», «2 tareas para hoy». */
function partesDeTareas(campoId: string, cosas: Cosa[]): Parte[] {
  const tareas = cosas.filter((c) => c.tarea)
  const vencidas = tareas.filter((c) => c.tono === 'problema')
  const hoy = tareas.filter((c) => c.tono !== 'problema')
  return [
    ...(vencidas.length ? [{ key: `${campoId}-tareas-vencidas`, texto: vencidas.length === 1 ? 'una tarea vencida' : `${vencidas.length} tareas vencidas`, tono: 'urgente' as const, cosas: vencidas, cargas: [] }] : []),
    ...(hoy.length ? [{ key: `${campoId}-tareas-hoy`, texto: hoy.length === 1 ? 'una tarea para hoy' : `${hoy.length} tareas para hoy`, tono: 'aviso' as const, cosas: hoy, cargas: [] }] : []),
  ]
}

/** Lo de un campo: cada potrero que pide ir, si hace rato no se recorre, sus tareas y lo nuevo que cargó su gente. */
function partesDeCampo(campoId: string, cosas: Cosa[], cargas: Cargado[], nombreDe: (id: string) => string): Parte[] {
  const partes: Parte[] = []
  for (const c of cosas) {
    if (c.key.startsWith('p-')) partes.push({ key: c.key, texto: `${c.que.charAt(0).toLowerCase()}${c.que.slice(1)} en el ${c.lugar}`, tono: c.tono === 'problema' ? 'urgente' : 'aviso', cosas: [c], cargas: [] })
    else if (c.key.startsWith('r-')) partes.push({ key: c.key, texto: c.que === 'Nunca se recorrió' ? 'todavía no se recorrió' : `no se recorre ${c.datos[0] ?? 'hace días'}`, tono: 'aviso', cosas: [c], cargas: [] })
  }
  return [...partes, ...partesDeTareas(campoId, cosas), ...partesDeCargas(cargas, campoId, nombreDe)]
}

/** La plata: lo vencido (pagos y cobros aparte) y lo que vence en los próximos días. */
function partesDePlata(cosas: Cosa[], cargas: Cargado[], nombreDe: (id: string) => string): Parte[] {
  const v = cosas.filter((c) => c.plata)
  const grupo = (xs: Cosa[], key: string, texto: (n: number, total: number) => string, tono: TonoParte): Parte[] =>
    xs.length ? [{ key, texto: texto(xs.length, xs.reduce((s, c) => s + (c.plata?.monto ?? 0), 0)), tono, cosas: xs, cargas: [] }] : []
  return [
    ...grupo(v.filter((c) => c.plata!.vencido && !c.plata!.cobro), 'pagos-vencidos', (n, t) => `${n === 1 ? 'un pago vencido' : `${n} pagos vencidos`} por ${pesos(t)}`, 'urgente'),
    ...grupo(v.filter((c) => c.plata!.vencido && c.plata!.cobro), 'cobros-vencidos', (n, t) => `${n === 1 ? 'un cobro atrasado' : `${n} cobros atrasados`} por ${pesos(t)}`, 'urgente'),
    ...grupo(v.filter((c) => !c.plata!.vencido), 'por-vencer', (n) => (n === 1 ? 'uno que vence en estos días' : `${n} que vencen en estos días`), 'aviso'),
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

/** La oración de un renglón: «Eléctrico cortado en el 3D, agua baja en el 9B y Fran cargó 2 cosas.» (sin las partes). */
export function conectores(n: number): string[] {
  // Lo que va ANTES de cada parte: '', ', ', … ' y '.
  return Array.from({ length: n }, (_, i) => (i === 0 ? '' : i === n - 1 ? ' y ' : ', '))
}

/** Renglones a la vista y el resto como botones («Ver también»), para cuando hay muchos campos. */
export function partirRenglones(rs: Renglon[], max = 3): { vista: Renglon[]; resto: Renglon[] } {
  const campos = rs.filter((r) => r.campoId)
  const plata = rs.filter((r) => !r.campoId)
  return { vista: [...campos.slice(0, max), ...plata], resto: campos.slice(max) }
}
