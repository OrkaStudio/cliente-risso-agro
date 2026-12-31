// Hablar con una persona del equipo (Lau, 30/12): ante una falla o una demora, el productor no queda esperando.
// El botón abre un chat con el número de soporte y el mensaje ya escrito, para que no tenga que explicar de nuevo.
import type { Mensaje } from './tipos.ts'

/** Desde acá una respuesta es lenta. En diciembre de 2026, 4 de 337 mensajes tardaron más. */
export const DEMORA_MS = 25_000

export const TEXTOS_SOPORTE = {
  pidio: 'Escribinos y lo vemos con vos.',
  demora: 'Esto me está llevando más de lo normal. Si no querés esperar, escribinos y lo resolvemos con vos.',
  falla: 'No pude contestarte y no quiero hacerte esperar. Escribinos y lo resolvemos con vos.',
  sinCuenta: 'Hola. Tu número no está vinculado a una cuenta de Troppero. Escribinos y te damos acceso.',
}

/** `numero` es el secreto WA_SOPORTE_NUMERO (E.164, con o sin «+»). Sin él, queda el mail: nunca un botón que no abre. */
export function mensajeSoporte(numero: string | undefined, texto: string, consulta?: string | null): Mensaje {
  const n = (numero ?? '').replace(/\D/g, '')
  if (!n) return { texto: `${texto}\n\nNuestro mail: francisco@troppero.com` }
  const letras = [...(consulta ?? '').replace(/\s+/g, ' ').trim()]
  const dicho = letras.length > 200 ? `${letras.slice(0, 199).join('')}…` : letras.join('')
  const escrito = dicho ? `Hola, le escribí al bot de Troppero «${dicho}» y necesito ayuda.` : 'Hola, necesito ayuda con Troppero.'
  return { texto, enlace: { titulo: 'Hablar con soporte', url: `https://wa.me/${n}?text=${encodeURIComponent(escrito)}` } }
}

/** «soporte», «quiero hablar con una persona», «necesito ayuda de alguien»: el mensaje entero, no una carga que lo nombra. */
export function pideSoporte(texto: string): boolean {
  const t = texto.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[¿?¡!.,]+/g, ' ').replace(/\s+/g, ' ').trim()
  return /^(hola )?((quiero|necesito|puedo|quisiera|me gustaria) )?((hablar|comunicarme|contactarme) con )?(el |un |una )?(soporte|persona|humano|asesor|alguien del equipo|equipo de troppero)( por favor)?$/.test(t) && t !== 'persona' && t !== 'una persona'
}
