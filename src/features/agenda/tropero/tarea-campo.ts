import type { Aviso, PotreroAtencion } from '@/features/inicio/para-atender-api'
import { haceLabel } from '@/features/inicio/para-atender-api'

/** «1 animal», «60 animales» (AGE-05: antes decía «1 animales»). */
export const cuantosAnimales = (n: number) => `${n} ${n === 1 ? 'animal' : 'animales'}`

/** Lo que anotó a mano el que recorrió, si el aviso es una novedad y dice algo. */
export const notaDeNovedad = (a: Pick<Aviso, 'tipo' | 'detalle'>) => (a.tipo === 'novedad' ? a.detalle?.trim() || undefined : undefined)

/** Qué pasa, con la nota de la novedad si la hay: «Novedad: eléctrico cortado». La usan el Inicio y el Hoy. */
export const queConNota = (que: string, nota?: string) => (nota ? `${que}: ${nota}` : que)

/**
 * Cómo se lee en la Agenda una tarea del campo (AGE-05, auditoría 07/12).
 * Antes decía «Novedad en el 8B · La Porteña · 1 animales adentro»: no decía
 * cuál era la novedad y erraba el plural. La novedad es lo que anotó el que
 * recorrió, así que va en el título: «Novedad en el 8B: eléctrico cortado».
 * El título lo usa también el Inicio (`cosasParaHoy`).
 */
export function textoTarea(p: Pick<PotreroAtencion, 'potrero' | 'campo' | 'cabezas' | 'hace'>, a: Pick<Aviso, 'tipo' | 'titulo' | 'detalle'>) {
  const nota = notaDeNovedad(a)
  const titulo = `${a.titulo} en el ${p.potrero}${nota ? `: ${nota}` : ''}`
  const detalle = [p.campo || null, p.cabezas > 0 ? `${cuantosAnimales(p.cabezas)} adentro` : null, `lo vio la recorrida ${haceLabel(p.hace)}`]
    .filter(Boolean)
    .join(' · ')
  return { titulo, detalle }
}
