// Tu cuenta (CFG-04, auditoría del 7/12): lo que no se edita acá dice por qué y dónde se cambia.

/**
 * Por qué el número no lo cambia la persona (Lau, 25/11): es con lo que entra a la app y
 * con lo que el bot la reconoce. Cambiarlo solo dejaba el número viejo hablándole al bot
 * como esa persona; el equipo lo cambia en la cuenta y en el bot juntos.
 */
export const NUMERO_POR_EL_EQUIPO = 'Escribinos desde el número nuevo y lo cambiamos. Lo hace una persona del equipo, así el bot de WhatsApp deja de contestarle al número viejo.'

/** Qué ve y anota en el campo: quién lo elige. El dueño lo elige para los demás en Personas. */
export function textoTuAcceso({ dueno, empresa }: { dueno: boolean; empresa: string }): string {
  const campo = empresa.trim() || 'tu campo'
  if (dueno) return `Como dueño de ${campo}, mirás y anotás todo. Lo que ven los demás lo elegís en Personas.`
  return `Lo elige el dueño de ${campo}. Si te hace falta mirar o anotar algo más, pedíselo.`
}
