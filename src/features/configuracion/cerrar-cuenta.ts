/**
 * Cerrar la cuenta (CFG-01, auditoría del 7/12). Antes decía «Dar de baja», el mismo verbo
 * que la ficha del animal en Hacienda: ahora es «Cerrar la cuenta de …» y, para confirmar,
 * hay que escribir el nombre de la cuenta. En la base sigue siendo la misma baja
 * (pedir_baja / deshacer_baja): sólo cambian los textos y la confirmación.
 */

/** Para comparar lo que escribió con el nombre: sin mayúsculas, tildes ni espacios de más. */
function normal(t: string): string {
  return t
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim()
}

/** ¿Escribió el nombre de la cuenta? Perdona mayúsculas, tildes y espacios; nada más. */
export function confirmaCierre(escrito: string, empresa: string): boolean {
  const nombre = normal(empresa)
  return nombre.length > 0 && normal(escrito) === nombre
}

export const textosCierre = {
  titulo: (empresa: string) => `Cerrar la cuenta de ${empresa}`,
  bajada: 'Si ya no querés usar Troppero, cerrás la cuenta acá. Es la cuenta entera, no un animal ni un campo. Tenés 30 días para arrepentirte o pedir una copia de tus datos.',
  boton: 'Cerrar la cuenta',
  pregunta: (empresa: string) => `¿Cerrás la cuenta de ${empresa}?`,
  preguntaBajada: 'Se cierra la cuenta entera, para vos y para tu gente. Lo podés deshacer durante 30 días.',
  etiqueta: (empresa: string) => `Para confirmar, escribí el nombre de la cuenta: ${empresa}`,
  falta: (empresa: string) => `Escribí «${empresa}» tal cual, para cerrar la cuenta.`,
  confirmar: 'Sí, cerrar la cuenta',
  pedido: (fecha: string) => `Pediste cerrar la cuenta el ${fecha}`,
  deshacer: 'No cerrar la cuenta',
  chip: 'Cierre pedido',
} as const
