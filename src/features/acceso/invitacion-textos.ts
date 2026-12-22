import type { Nivel, Niveles, SeccionConPermiso } from '../empresa/secciones'

// La invitación en palabras de quien la recibe (Lau, 05/12: «debemos mejorar esta vista y este link»).
// Puro: lo usan la pantalla del link, el mensaje de WhatsApp y la vista previa que arma el servidor.

/** «Ver la hacienda», «Mandar gastos por WhatsApp · La plata de la cuenta no la ves». Sin jerga de permisos. */
const TEXTOS: Record<SeccionConPermiso, Record<Exclude<Nivel, 'no'>, { texto: string; aclara?: string }>> = {
  hacienda: {
    ve: { texto: 'Ver la hacienda' },
    carga: { texto: 'Ver la hacienda y mandar lo nuevo por WhatsApp' },
    solo_manda: { texto: 'Mandar lo de la hacienda por WhatsApp', aclara: 'Lo que cargan otros no lo ves' },
  },
  campos: {
    ve: { texto: 'Ver los campos y el mapa' },
    carga: { texto: 'Ver los campos y mandar lo nuevo por WhatsApp' },
    solo_manda: { texto: 'Mandar lo que ves en el campo por WhatsApp', aclara: 'Lo que cargan otros no lo ves' },
  },
  plata: {
    ve: { texto: 'Ver la plata y la Agenda' },
    carga: { texto: 'Ver la plata y mandar gastos por WhatsApp' },
    solo_manda: { texto: 'Mandar gastos por WhatsApp', aclara: 'La plata de la cuenta no la ves' },
  },
}

const ORDEN: SeccionConPermiso[] = ['hacienda', 'campos', 'plata']

export type Puede = { seccion: SeccionConPermiso; nivel: Exclude<Nivel, 'no'>; texto: string; aclara?: string }

/** Lo que va a poder hacer, primero lo que ve o carga y al final lo que sólo avisa. */
export function loQuePuede(niveles: Niveles): Puede[] {
  const xs = ORDEN.flatMap((s) => {
    const nivel = niveles[s]
    return nivel && nivel !== 'no' ? [{ seccion: s, nivel, ...TEXTOS[s][nivel] }] : []
  })
  return [...xs.filter((x) => x.nivel !== 'solo_manda'), ...xs.filter((x) => x.nivel === 'solo_manda')]
}

/** El nombre de pila, para saludar («Susana Pérez» → «Susana»). */
export const pila = (nombre: string) => nombre.trim().split(/\s+/)[0] ?? ''

/** El mensaje que manda el dueño por WhatsApp (muestra C): corto, con negrita y el link una vez. */
export function textoInvitacion(p: { nombre: string; empresa: string; link: string }) {
  const hola = pila(p.nombre)
  return `Hola${hola ? ` ${hola}` : ''} 👋 Te sumé a *${p.empresa}* en Troppero. Tocá el link para entrar con tu celular, sin contraseña.\n\n${p.link}`
}

const html = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')

/**
 * La vista previa del link (muestra C): el servidor reemplaza el título y la descripción genéricos de la app por los de
 * esta invitación, para que WhatsApp muestre «Lautaro te sumó a Orka Pruebas». Sin invitación, queda la genérica.
 */
export function conVistaPrevia(pagina: string, inv: { invita: string; empresa: string } | null, url: string): string {
  if (!inv) return pagina
  const titulo = html(`${inv.invita} te sumó a ${inv.empresa}`)
  const descripcion = html('Entrá con tu celular, sin contraseña.')
  return pagina
    .replace(/<title>[^<]*<\/title>/, `<title>${titulo}</title>`)
    .replace(/<meta property="og:title" content="[^"]*"\s*\/?>/, `<meta property="og:title" content="${titulo}" />`)
    .replace(/<meta property="og:description" content="[^"]*"\s*\/?>/, `<meta property="og:description" content="${descripcion}" />`)
    .replace(/<meta property="og:url" content="[^"]*"\s*\/?>/, `<meta property="og:url" content="${html(url)}" />`)
    .replace(/<meta name="twitter:title" content="[^"]*"\s*\/?>/, `<meta name="twitter:title" content="${titulo}" />`)
    .replace(/<meta name="description" content="[^"]*"\s*\/?>/, `<meta name="description" content="${descripcion}" />`)
}
