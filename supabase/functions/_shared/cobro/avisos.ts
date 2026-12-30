/**
 * Los textos de los avisos del plan por WhatsApp (COB-09; textos aprobados por Lau el 22/12,
 * construidos el 24/12, TASK-083). Le llegan sólo al dueño, con un botón que abre su plan.
 *
 * Dentro de las 24 h de su último mensaje va el texto; fuera, la plantilla de Meta con los mismos
 * datos. Las plantillas hay que crearlas y que Meta las apruebe: los textos están en la tarea.
 */

export type TipoAvisoCobro =
  | 'lanzamiento' | 'prueba_7' | 'prueba_2' | 'prueba_ultimo'
  | 'cobro_proximo' | 'entro_pago' | 'cobro_rechazado' | 'gracia_ultimo'
  | 'anual_15' | 'anual_7' | 'anual_2' | 'anual_hoy' | 'en_pausa'

export type DatosAviso = {
  tipo: TipoAvisoCobro
  nombre: string | null
  empresa: string
  /** La fecha de la que habla: fin de la prueba, el cobro o hasta cuándo está pago. */
  vence: string | Date
  /** Hasta cuándo hay tiempo para pagar antes de la pausa. */
  tope: string | Date
  /** Lo que se le cobra o lo que pagó, en pesos. */
  monto: number | null
  anual: boolean
  /** Todavía no pagó y le corresponde el precio de fundador. */
  oferta: boolean
  /** Su número, si ya es fundador. */
  fundador: number | null
  usd: number
  usdLista: number
  hoy: Date
}

const ZONA = 'America/Argentina/Buenos_Aires'
const decir = (d: Date | string, o: Intl.DateTimeFormatOptions) => new Date(d).toLocaleDateString('es-AR', { timeZone: ZONA, ...o })
export const fechaAviso = (d: Date | string) => decir(d, { day: 'numeric', month: 'long' })
const conAnio = (d: Date | string) => decir(d, { day: 'numeric', month: 'long', year: 'numeric' })
const conDia = (d: Date | string) => decir(d, { weekday: 'long', day: 'numeric' }).replace(',', '')
const pesos = (n: number) => `$${Math.round(n).toLocaleString('es-AR')}`
const dia = (d: Date | string) => Date.parse(new Date(d).toLocaleDateString('en-CA', { timeZone: ZONA }))
const faltan = (d: Date | string, hoy: Date) => Math.round((dia(d) - dia(hoy)) / 86_400_000)
/** «hoy», «mañana» o «el 27 de diciembre»: lo que dice la plantilla. */
function cuando(d: Date | string, hoy: Date): string {
  const n = faltan(d, hoy)
  return n === 0 ? 'hoy' : n === 1 ? 'mañana' : `el ${fechaAviso(d)}`
}

/** Las plantillas de Meta: cuántas variables lleva cada una, en orden. Todas con un botón fijo que abre el plan. */
export const PLANTILLA = {
  lanzamiento: { env: 'WA_PLANTILLA_COBRO_LANZAMIENTO', variables: 3 },
  fin_prueba: { env: 'WA_PLANTILLA_COBRO_FIN_PRUEBA', variables: 3 },
  cobro_proximo: { env: 'WA_PLANTILLA_COBRO_PROXIMO', variables: 3 },
  entro_pago: { env: 'WA_PLANTILLA_COBRO_ENTRO', variables: 3 },
  cobro_rechazado: { env: 'WA_PLANTILLA_COBRO_RECHAZADO', variables: 3 },
  anual_vence: { env: 'WA_PLANTILLA_COBRO_ANUAL', variables: 3 },
  en_pausa: { env: 'WA_PLANTILLA_COBRO_PAUSA', variables: 2 },
} as const

type Aviso = { plantilla: keyof typeof PLANTILLA; variables: string[]; texto: string; enlace: { titulo: string; url: string } }
const boton = (titulo: string) => ({ titulo, url: 'https://app.troppero.com/configuracion?tab=plan' })

export function armarAviso(d: DatosAviso): Aviso {
  const hola = d.nombre ? `Hola ${d.nombre}. ` : 'Hola. '
  const listo = d.nombre ? `Listo, ${d.nombre}. ` : 'Listo. '
  const quien = d.nombre ?? 'productor'
  const monto = d.monto === null ? '' : pesos(d.monto)
  const n = faltan(d.vence, d.hoy)
  const finPrueba = { plantilla: 'fin_prueba' as const, variables: [quien, d.empresa, cuando(d.vence, d.hoy)] }
  const anual = { plantilla: 'anual_vence' as const, variables: [quien, d.empresa, fechaAviso(d.vence)], enlace: boton('Renovar el año') }
  switch (d.tipo) {
    case 'lanzamiento':
      return {
        plantilla: 'lanzamiento', variables: [quien, d.empresa, fechaAviso(d.vence)], enlace: boton('Ver el plan'),
        texto: `${hola}Troppero pasa a tener un plan pago. Como ya lo venías usando, *${d.empresa}* sigue gratis hasta el *${fechaAviso(d.vence)}*.\n\nPara seguir después de ese día, elegí tu plan cuando quieras. Lo que cargaste queda guardado.`,
      }
    case 'prueba_7':
      return {
        ...finPrueba, enlace: boton('Ver el plan'),
        texto: `${hola}${n > 1 ? `Te quedan *${n} días* de prueba en Troppero.` : `Tu prueba de Troppero termina ${cuando(d.vence, d.hoy)}.`}\n\n${
          d.oferta ? `Si querés seguir, dejá la tarjeta ahora y te asegurás *USD ${d.usd} por mes en vez de USD ${d.usdLista}*. ` : 'Si querés seguir, ya podés dejar la tarjeta. '}El primer pago recién sale el *${fechaAviso(d.vence)}*.`,
      }
    case 'prueba_2':
      return { ...finPrueba, enlace: boton('Ver el plan'), texto: `${hola}La prueba de ${d.empresa} termina el *${conDia(d.vence)}*.\n\nSi elegís tu plan antes, seguís sin cortes.` }
    case 'prueba_ultimo':
      return {
        ...finPrueba, enlace: boton('Seguir con Troppero'),
        texto: `${hola}*${n <= 0 ? 'Hoy' : 'Mañana'} termina tu prueba.* Si no elegís tu plan, la cuenta se pausa.\n\nLo que cargaste queda guardado.`,
      }
    case 'cobro_proximo':
      return {
        plantilla: 'cobro_proximo', variables: [quien, fechaAviso(d.vence), monto], enlace: boton('Ver mi plan'),
        texto: `${hola}El *${fechaAviso(d.vence)}* te cobramos *${monto}* (USD ${d.usd}) por Troppero.\n\nSe cobra solo. Fijate que tu tarjeta tenga saldo y no esté vencida.`,
      }
    case 'entro_pago':
      return {
        plantilla: 'entro_pago', variables: [quien, monto, conAnio(d.vence)], enlace: boton('Ver mi plan'),
        texto: `${listo}Entró tu pago de *${monto}*.\n\n${d.anual
          ? `${d.fundador === null ? '' : `${d.empresa} es fundadora N° ${d.fundador}. `}Usás Troppero hasta el *${conAnio(d.vence)}*.`
          : `El próximo es el *${fechaAviso(d.vence)}*. Te avisamos 3 días antes.`}`,
      }
    case 'cobro_rechazado':
      return {
        plantilla: 'cobro_rechazado', variables: [quien, d.empresa, fechaAviso(d.tope)], enlace: boton('Usar otra tarjeta'),
        texto: `${hola}No pudimos cobrar tu plan de Troppero. Puede ser la tarjeta o el saldo.\n\nTenés hasta el *${fechaAviso(d.tope)}*. Hasta ese día tu cuenta sigue activa${d.fundador === null ? '' : ' y conservás tu lugar de fundador'}.`,
      }
    case 'gracia_ultimo':
      return {
        plantilla: 'cobro_rechazado', variables: [quien, d.empresa, fechaAviso(d.tope)], enlace: boton('Pagar ahora'),
        texto: `${hola}*${faltan(d.tope, d.hoy) <= 0 ? 'Hoy es el último día' : 'Tenés hasta mañana'}* para pagar tu plan.\n\nDespués la cuenta se pausa${d.fundador === null ? '' : ' y tu lugar de fundador queda libre'}. Lo que cargaste queda guardado.`,
      }
    case 'anual_15':
      return { ...anual, texto: `${hola}Tu año de Troppero vence el *${fechaAviso(d.vence)}*.\n\nSi renovás ahora no perdés días: el año nuevo arranca cuando termina este.` }
    case 'anual_7':
      return {
        ...anual,
        texto: `${hola}${n > 1 ? `En *${n} días* vence` : `El ${fechaAviso(d.vence)} vence`} tu año de Troppero.\n\n${
          d.fundador === null ? 'Renovando seguís sin cortes.' : `Renovando seguís siendo fundador y pagás ${Math.round((1 - d.usd / d.usdLista) * 100)}% menos.`}`,
      }
    case 'anual_2':
      return { ...anual, texto: `${hola}Tu año vence el *${conDia(d.vence)}*.\n\nRenová y seguís igual, sin cortes.` }
    case 'anual_hoy':
      return {
        ...anual,
        texto: `${hola}*${n === 0 ? 'Hoy vence tu año.' : 'Venció tu año.'}* Tenés hasta el *${fechaAviso(d.tope)}* para renovar.\n\nHasta ese día tu cuenta sigue activa${d.fundador === null ? '' : ' y conservás tu lugar de fundador'}.`,
      }
    case 'en_pausa':
      return {
        plantilla: 'en_pausa', variables: [quien, d.empresa], enlace: boton('Volver a Troppero'),
        texto: `${hola}*${d.empresa} quedó en pausa.*\n\n${d.oferta ? `Tenés hasta el *${fechaAviso(new Date(new Date(d.tope).getTime() + 5 * 86_400_000))}* para volver con ${Math.round((1 - d.usd / d.usdLista) * 100)}% menos. Después pagás el precio normal.\n\n` : ''}No se borró nada. Pagás y seguís donde la dejaste.`,
      }
  }
}
