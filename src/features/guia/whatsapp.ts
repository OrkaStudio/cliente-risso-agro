/** WhatsApp de soporte de Troppero (E.164 sin "+"). Sin la variable, no se ofrece. */
const WHATSAPP = (import.meta.env.VITE_WHATSAPP_SOPORTE as string | undefined)?.replace(
  /\D/g,
  '',
)

/** Link a WhatsApp con el mensaje ya escrito: quién es, de qué empresa y en
 *  qué pantalla estaba. El equipo responde sin preguntar lo obvio. */
export function linkWhatsapp(datos: {
  nombre: string | null
  empresa: string | null
  seccion: string | null
  /** Lo que escribió y el asistente no supo contestar: va ya escrito. */
  consulta?: string
}): string | null {
  if (!WHATSAPP) return null
  const quien = [datos.nombre, datos.empresa ? `de ${datos.empresa}` : null]
    .filter(Boolean)
    .join(' ')
  const donde = datos.seccion ? ` Estoy en ${datos.seccion}.` : ''
  const texto = `Hola, ${quien ? `soy ${quien}. ` : ''}Uso Troppero.${donde} Tengo una consulta: ${datos.consulta?.trim() ?? ''}`
  return `https://wa.me/${WHATSAPP}?text=${encodeURIComponent(texto)}`
}

/** El chat con una persona del equipo, con el mensaje ya escrito. null si no hay número cargado. */
export const linkSoporte = (texto: string): string | null => (WHATSAPP ? `https://wa.me/${WHATSAPP}?text=${encodeURIComponent(texto)}` : null)

/** El botón de las pantallas que fallan. Va a una persona, no al bot: si lo caído es el bot, sigue habiendo a quién escribirle (30/12). */
export function avisoSoporte(texto: string): { texto: string; href: string } | undefined {
  const href = linkSoporte(texto)
  return href ? { texto: 'Hablar con soporte', href } : undefined
}
