/** Qué números de página mostrar: con muchas, la primera, la última y las de al lado de la actual. */
export function numerosDePagina(actual: number, paginas: number): (number | '…')[] {
  if (paginas <= 5) return Array.from({ length: paginas }, (_, i) => i)
  const cerca = new Set([0, paginas - 1, actual - 1, actual, actual + 1].filter((p) => p >= 0 && p < paginas))
  const orden = [...cerca].sort((a, b) => a - b)
  return orden.flatMap((p, i) => (i > 0 && p - orden[i - 1]! > 1 ? ['…' as const, p] : [p]))
}
