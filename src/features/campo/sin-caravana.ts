import { edadTexto, type FilaRodeo } from '@/features/hacienda/tropero/rodeo'
import type { EventoSenal } from '@/features/hacienda/senales'
import { ymd } from '@/lib/fecha'

// Los animales sin caravana de un grupo, en el celular. Lau (17/11) y Fran (TRO-92) no quieren ver
// «vaca, vaca, vaca»: el grupo va junto y, al abrirlo, cada animal dice lo que sí lo distingue. Los que
// no tienen nada que los distinga van en un solo renglón («110 iguales»): nunca un número inventado,
// que parecería una caravana. Puro.

export type DatosAnimal = { raza: string | null; pelaje: string | null; fecha_nacimiento: string | null; created_at: string | null }

export type LineaSinCaravana = {
  key: string
  /** Lo que se reconoce mirándolo: «Angus negro, 3 meses». null si no hay nada cargado. */
  titulo: string | null
  /** Lo que ayuda a dar con él: cuándo nació, lo último que se le anotó y cuándo se cargó. */
  detalle: string
  /** Uno, o todos los que se describen igual. */
  ids: string[]
}

/** «31/08», y con el año si no es de éste: «31/08/20». */
const dia = (f: string, hoy: Date) => `${f.slice(8, 10)}/${f.slice(5, 7)}${f.slice(0, 4) === String(hoy.getFullYear()) ? '' : `/${f.slice(2, 4)}`}`
const dato = (d: unknown, k: string): unknown => (d && typeof d === 'object' ? (d as Record<string, unknown>)[k] : undefined)
const texto = (v: string | null | undefined) => v?.trim() || null

/** «186 kg el 12/11», «Aftosa el 03/10»; null si el evento no dice nada. */
function anotado(e: EventoSenal, hoy: Date): string | null {
  const el = ` el ${dia(e.fecha, hoy)}`
  if (e.tipo === 'pesaje') {
    const kg = Number(dato(e.datos, 'kg'))
    return kg ? `${kg.toLocaleString('es-AR')} kg${el}` : null
  }
  if (e.tipo === 'tacto') {
    const r = dato(e.datos, 'resultado')
    return r === 'prenada' ? `Preñada${el}` : r === 'vacia' ? `Vacía${el}` : null
  }
  if (e.tipo === 'sanidad') {
    const t = dato(e.datos, 'tratamiento')
    return `${typeof t === 'string' && t.trim() ? t.trim() : 'Sanidad'}${el}`
  }
  return e.tipo === 'parto' ? `Parió${el}` : null
}

/** De cada animal, su último peso y lo último que se le anotó (si es otra cosa). */
export function loUltimoDeCadaUno(eventos: EventoSenal[], hoy = new Date()): Map<string, string[]> {
  const ultimos = new Map<string, { peso?: EventoSenal; otro?: EventoSenal }>()
  for (const e of eventos) {
    if (!anotado(e, hoy)) continue
    const u = ultimos.get(e.animal_id) ?? {}
    const k = e.tipo === 'pesaje' ? 'peso' : 'otro'
    if (!u[k] || e.fecha > u[k].fecha) u[k] = e
    ultimos.set(e.animal_id, u)
  }
  return new Map([...ultimos].map(([id, u]) => [id, [u.peso, u.otro].flatMap((e) => (e ? [anotado(e, hoy)!] : []))]))
}

/**
 * Los renglones de un grupo abierto: primero los que se distinguen, de a uno y en el orden de la lista;
 * al final los iguales, juntos.
 */
export function lineasSinCaravana(filas: FilaRodeo[], datos: Map<string, DatosAnimal>, ultimo: Map<string, string[]>, hoy = new Date()): LineaSinCaravana[] {
  const porDescripcion = new Map<string, LineaSinCaravana>()
  for (const f of filas) {
    const a = datos.get(f.id)
    const raza = [texto(a?.raza), texto(a?.pelaje)?.toLowerCase()].filter(Boolean).join(' ')
    const titulo = [raza ? raza.charAt(0).toUpperCase() + raza.slice(1) : null, edadTexto(a?.fecha_nacimiento ?? null, hoy)].filter(Boolean).join(', ') || null
    const detalle = [
      a?.fecha_nacimiento ? `Nació el ${dia(a.fecha_nacimiento, hoy)}` : null,
      ...(ultimo.get(f.id) ?? []),
      a?.created_at ? `Se cargó el ${dia(ymd(new Date(a.created_at)), hoy)}` : null,
    ]
      .filter(Boolean)
      .join(' · ')
    const k = `${titulo ?? ''}|${detalle}`
    const l = porDescripcion.get(k)
    if (l) l.ids.push(f.id)
    else porDescripcion.set(k, { key: f.id, titulo, detalle, ids: [f.id] })
  }
  const lineas = [...porDescripcion.values()].map((l) => (l.ids.length > 1 ? { ...l, detalle: l.detalle.replace('Nació', 'Nacieron').replace('Se cargó', 'Se cargaron') } : l))
  return [...lineas.filter((l) => l.ids.length === 1), ...lineas.filter((l) => l.ids.length > 1).sort((x, y) => y.ids.length - x.ids.length)]
}

/** El que sigue entre los iguales, dando la vuelta; null si no hay otro. */
export function otroIgual(ids: string[], id: string): string | null {
  const i = ids.indexOf(id)
  return i < 0 || ids.length < 2 ? null : ids[(i + 1) % ids.length]!
}
