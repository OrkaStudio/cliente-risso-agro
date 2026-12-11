import type { Aviso, PotreroAtencion } from '@/features/inicio/para-atender-api'
import { haceLabel } from '@/features/inicio/para-atender-api'

/**
 * Cómo se lee en la Agenda una tarea del campo (AGE-05, auditoría 07/12).
 * Antes decía «Novedad en el 8B · La Porteña · 1 animales adentro»: no decía
 * cuál era la novedad y erraba el plural. La novedad es lo que anotó el que
 * recorrió, así que va en el título: «Novedad en el 8B: eléctrico cortado».
 */
export function textoTarea(p: Pick<PotreroAtencion, 'potrero' | 'campo' | 'cabezas' | 'hace'>, a: Pick<Aviso, 'tipo' | 'titulo' | 'detalle'>) {
  const nota = a.tipo === 'novedad' ? a.detalle?.trim() : undefined
  const titulo = `${a.titulo} en el ${p.potrero}${nota ? `: ${nota}` : ''}`
  const detalle = [
    p.campo || null,
    p.cabezas > 0 ? `${p.cabezas} ${p.cabezas === 1 ? 'animal' : 'animales'} adentro` : null,
    `lo vio la recorrida ${haceLabel(p.hace)}`,
  ]
    .filter(Boolean)
    .join(' · ')
  return { titulo, detalle }
}
