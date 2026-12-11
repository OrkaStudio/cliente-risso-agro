import { categoriaNombre, especiePorCategoria } from '@/features/hacienda/labels'
import type { CategoriaConteo } from '../api'

export type TotalesDelRodeo = {
  /** Las cabezas de toda la hacienda: el mismo número de la tarjeta Hacienda. */
  total: number
  /** Sólo los vacunos: lo que dibuja la pirámide del rodeo. */
  vacunos: number
  /** Las otras especies, para nombrarlas aparte (desc). */
  otras: CategoriaConteo[]
}

/**
 * La tarjeta Hacienda cuenta todas las especies y la pirámide sólo los vacunos
 * (INI-01, auditoría del 7/12: decía 209 cabezas arriba y 197 abajo). Las dos
 * cuentas salen de acá para que el número de abajo diga qué cuenta y cierre con
 * el de arriba.
 */
export function totalesDelRodeo(cats: CategoriaConteo[]): TotalesDelRodeo {
  let total = 0
  let vacunos = 0
  for (const c of cats) {
    total += c.cabezas
    if (especiePorCategoria[c.categoria] === 'bovino') vacunos += c.cabezas
  }
  const otras = cats
    .filter((c) => especiePorCategoria[c.categoria] !== 'bovino' && c.cabezas > 0)
    .sort((a, b) => b.cabezas - a.cabezas)
  return { total, vacunos, otras }
}

const miles = (n: number) => n.toLocaleString('es-AR')

/** «197 cabezas» si no hay otras especies; si las hay, «197 vacunos». */
export function rotuloDeLaPiramide({ vacunos, otras }: TotalesDelRodeo): string {
  if (!otras.length) return `${miles(vacunos)} ${vacunos === 1 ? 'cabeza' : 'cabezas'}`
  return `${miles(vacunos)} ${vacunos === 1 ? 'vacuno' : 'vacunos'}`
}

/**
 * «Además: 8 ovejas y 4 corderos. En total, 209 cabezas.» null si sólo hay
 * vacunos (ahí el número de la pirámide ya es el total).
 */
export function lineaDeOtrasEspecies({ total, otras }: TotalesDelRodeo): string | null {
  if (!otras.length) return null
  const xs = otras.map((c) => `${miles(c.cabezas)} ${categoriaNombre(c.categoria, c.cabezas).toLocaleLowerCase('es')}`)
  const lista = xs.length > 1 ? `${xs.slice(0, -1).join(', ')} y ${xs.at(-1)}` : xs[0]
  return `Además: ${lista}. En total, ${miles(total)} ${total === 1 ? 'cabeza' : 'cabezas'}.`
}
