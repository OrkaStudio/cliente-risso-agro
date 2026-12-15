// Campos en el celular · lo que dice cada fila de potrero, siempre con el mismo formato (MOV-10, auditoría del 7/12).
// Antes, la última recorrida se marcaba con un punto verde sin explicación que sólo tenían algunas filas, y la fila
// parecía distinta de las otras. Ahora va en palabras, en su propio renglón debajo de las hectáreas y los días
// (en el mismo renglón, a 390 px se cortaba la fecha). Puro.

const DIA = 86_400_000

/** «Recorrida hoy» / «Recorrida ayer» / «Recorrida el 10/12». `fecha` y `hoy` en 'YYYY-MM-DD'. */
export function textoRecorrida(fecha: string, hoy: string): string {
  const f = fecha.slice(0, 10)
  const d = Math.round((Date.parse(hoy) - Date.parse(f)) / DIA)
  if (d <= 0) return 'Recorrida hoy'
  if (d === 1) return 'Recorrida ayer'
  return `Recorrida el ${f.slice(8, 10)}/${f.slice(5, 7)}`
}

/** El renglón de abajo de la fila: lo que haya, en este orden, separado por « · ». */
export function metaFila(partes: (string | null | undefined)[]): string {
  return partes.filter((x): x is string => !!x).join(' · ')
}
