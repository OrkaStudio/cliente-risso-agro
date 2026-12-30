/**
 * El nombre de un potrero es un número y la letra de su campo (1A, 12B). El número lo elige el productor; la letra no
 * se toca (Fran, 30/12). La base fuerza lo mismo (trigger potrero_asignar_nombre) y no deja repetirlo en el campo.
 */

/** Lo que se escribe en el campo del número: sólo cifras, hasta 3 y sin ceros adelante («01» sería otro 1A). */
export const escribirNumero = (texto: string) => texto.replace(/\D/g, '').replace(/^0+/, '').slice(0, 3)

/** «12B» → el número y la letra. */
export function partirNombre(nombre: string): { numero: string; letra: string } {
  return { numero: nombre.replace(/\D/g, ''), letra: nombre.replace(/\d/g, '') }
}

/** Por qué no se puede usar ese número, o null si se puede. `otros`: los nombres de los demás potreros del campo. */
export function numeroMal(numero: string, letra: string, otros: string[]): string | null {
  if (!numero) return 'Escribí el número del potrero.'
  return otros.includes(`${numero}${letra}`) ? `Ya hay un ${numero}${letra} en este campo. Elegí otro número.` : null
}
