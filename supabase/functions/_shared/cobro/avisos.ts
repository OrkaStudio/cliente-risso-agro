/**
 * Los textos de los avisos del cobro por WhatsApp (COB-09, TRO-102; 14/12).
 *
 * Cada aviso tiene su plantilla de Meta (fuera de las 24 h es la única forma de
 * escribirle a alguien) y un texto igual para cuando está dentro de la ventana.
 * Las plantillas hay que crearlas y que Meta las apruebe: nombres y textos en el PR.
 */

export type TipoAvisoCobro = 'lanzamiento' | 'prueba_7' | 'prueba_2' | 'prueba_ultimo' | 'cobro_rechazado' | 'gracia_ultimo'

export type DatosAviso = {
  tipo: TipoAvisoCobro
  nombre: string | null
  empresa: string
  /** Fin de la prueba, o hasta cuándo hay tiempo para pagar. */
  vence: string
  precio: number
  /** El día del lanzamiento (para «lanzamiento»). */
  hoy: Date
}

const ZONA = 'America/Argentina/Buenos_Aires'
export const fechaAviso = (d: Date | string) =>
  new Date(d).toLocaleDateString('es-AR', { timeZone: ZONA, day: 'numeric', month: 'long' })
const pesos = (n: number) => `$${Math.round(n).toLocaleString('es-AR')}`

/** Las plantillas de Meta y cuántas variables lleva cada una (en orden). */
export const PLANTILLA: Record<'fin_prueba' | 'cobro_rechazado' | 'lanzamiento', { env: string; variables: number }> = {
  fin_prueba: { env: 'WA_PLANTILLA_COBRO_FIN_PRUEBA', variables: 4 },
  cobro_rechazado: { env: 'WA_PLANTILLA_COBRO_RECHAZADO', variables: 3 },
  lanzamiento: { env: 'WA_PLANTILLA_COBRO_LANZAMIENTO', variables: 4 },
}

export function armarAviso(d: DatosAviso): { plantilla: keyof typeof PLANTILLA; variables: string[]; texto: string } {
  const hola = d.nombre ? `Hola ${d.nombre}.` : 'Hola.'
  const quien = d.nombre ?? 'productor'
  const vence = fechaAviso(d.vence)
  const precio = pesos(d.precio)
  switch (d.tipo) {
    case 'lanzamiento':
      return {
        plantilla: 'lanzamiento',
        variables: [quien, fechaAviso(d.hoy), precio, vence],
        texto: `${hola} Desde el ${fechaAviso(d.hoy)} Troppero pasa a ser pago: ${precio} por mes por toda la cuenta, sin importar hectáreas ni personas. Como ya lo venías usando, seguís gratis hasta el ${vence}. Si querés seguir, te suscribís desde Configuración → Plan. Si no, podés pedirnos la copia de tus datos o darte de baja, sin costo.`,
      }
    case 'cobro_rechazado':
    case 'gracia_ultimo':
      return {
        plantilla: 'cobro_rechazado',
        variables: [quien, d.empresa, vence],
        texto: `${hola} No pudimos cobrar el plan de Troppero de ${d.empresa}. Mercado Pago lo vuelve a intentar. Si no se cobra antes del ${vence}, la cuenta se pausa. Podés pagar con otra tarjeta desde Configuración → Plan.`,
      }
    default:
      return {
        plantilla: 'fin_prueba',
        variables: [quien, d.empresa, vence, precio],
        texto: `${hola} La prueba gratis de Troppero para ${d.empresa} termina el ${vence}. Para seguir usándolo, suscribite desde Configuración → Plan: ${precio} por mes por toda la cuenta.`,
      }
  }
}
