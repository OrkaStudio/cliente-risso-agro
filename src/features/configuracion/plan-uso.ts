// Lo que usás, en el Plan (CFG-03, auditoría del 7/12): «1.817 ha · 26 potreros» al lado de
// «220 cabezas en 13 potreros» parecía no cerrar. Los 26 son todos los potreros y los 13, los
// que tienen hacienda: el detalle de las cabezas lo dice.

/** Dónde están las cabezas, contra el total de potreros: «en 13 de los 26 potreros». */
export function detallePotreros(conHacienda: number, total: number): string | null {
  if (conHacienda <= 0) return null
  if (total <= 0 || conHacienda > total) return `en ${conHacienda} ${conHacienda === 1 ? 'potrero' : 'potreros'}`
  if (conHacienda === total) return total === 1 ? 'en su único potrero' : `en los ${total} potreros`
  return `en ${conHacienda} de los ${total} potreros`
}
