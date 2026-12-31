/**
 * El comprobante del plan por WhatsApp (TASK-083, 23/12): qué dice el bot al equipo y al dueño.
 * Sin red ni base. Los motivos son los mismos de `src/features/cobro/plan/rechazo.ts`.
 */
import type { Mensaje } from '../wa/tipos.ts'
import { pesos } from '../wa/texto.ts'

export const MOTIVOS = ['no_se_lee', 'no_llego', 'monto', 'otra_cuenta'] as const
export type Motivo = (typeof MOTIVOS)[number]

// ── Quiénes revisan ──────────────────────────────────────────────────────
export type Persona = { nombre: string; telefono: string }
/** El secreto WA_EQUIPO_PAGOS: «Nombre:549…, Nombre:549…». */
export function leerEquipo(s: string | undefined): Persona[] {
  return (s ?? '').split(',').flatMap((x) => {
    const [nombre, tel] = x.split(':')
    const telefono = (tel ?? '').replace(/\D/g, '')
    return nombre?.trim() && telefono.length >= 8 ? [{ nombre: nombre.trim(), telefono }] : []
  })
}

// ── Botones ──────────────────────────────────────────────────────────────
/** ver el archivo · ok confirmar · no rechazar · mo elegir motivo · si mandar lo que escribió */
export type AccionPago = 'ver' | 'ok' | 'no' | 'mo' | 'si'
export type BotonPago = { accion: AccionPago; orden: string; intento: string; dato: string }
const id = (accion: AccionPago, c: { orden: string; intento: string }, dato = '') => `pagotr|${accion}|${c.orden}|${c.intento}|${dato}`
export function leerBotonPago(s: string | undefined | null): BotonPago | null {
  const m = /^pagotr\|(ver|ok|no|mo|si)\|([0-9a-f-]{36})\|(\d{1,19})\|([a-z_0-9.]*)$/.exec(s ?? '')
  return m ? { accion: m[1] as AccionPago, orden: m[2], intento: m[3], dato: m[4] } : null
}
/** La foto que mandó el dueño: ¿es el pago del plan? */
export function leerBotonFoto(s: string | undefined | null): { plan: boolean; mensajeId: string } | null {
  const m = /^pagowa\|(si|no)\|([0-9a-f-]{36})$/.exec(s ?? '')
  return m ? { plan: m[1] === 'si', mensajeId: m[2] } : null
}

/** El monto que escribió el equipo. Sólo si el mensaje entero es un monto: otra cosa sigue su camino. */
export function leerMonto(texto: string): number | null {
  const t = texto.trim().toLowerCase().replace(/^\$\s*/, '').replace(/\s*(pesos|\$)$/, '')
  const mil = /^(\d{1,4}(?:,\d{1,2})?)\s*mil$/.exec(t)
  const n = mil ? Number(mil[1].replace(',', '.')) * 1000
    : /^(\d{1,3}(\.\d{3})+|\d+)(,\d{1,2})?$/.test(t) ? Number(t.replace(/\./g, '').replace(',', '.')) : NaN
  return Number.isFinite(n) && n > 0 && n < 1e10 ? Math.round(n * 100) / 100 : null
}

// ── Al equipo ────────────────────────────────────────────────────────────
export type Comprobante = { orden: string; intento: string; empresa: string; monto: number; aCuenta: number }

export const paraRevisar = (c: Comprobante, recordatorio = false): Mensaje => ({
  texto: `*${recordatorio ? 'Sigue sin revisar' : 'Comprobante para revisar'}*\n\n${c.empresa}\nPlan anual: ${pesos(c.monto)}${
    c.aCuenta > 0 ? `\nYa habían llegado ${pesos(c.aCuenta)}. Esta vez tienen que llegar *${pesos(c.monto - c.aCuenta)}*.` : ''
  }\n\nAntes de confirmar, entrá a la cuenta y fijate que la plata esté y que sea ese monto. Con el comprobante solo no alcanza.`,
  botones: [{ id: id('ok', c), titulo: 'Confirmar' }, { id: id('no', c), titulo: 'Rechazar' }],
})

export const elegirMotivo = (c: Comprobante): Mensaje => ({
  texto: `¿Qué pasó con la transferencia de *${c.empresa}*? Le explico cómo resolverlo.`,
  lista: {
    boton: 'Elegir motivo',
    filas: [
      { id: id('mo', c, 'no_se_lee'), titulo: 'No se lee', detalle: 'Le pido otro comprobante' },
      { id: id('mo', c, 'no_llego'), titulo: 'No nos llegó', detalle: 'El CBU está bien, pero la plata no está en la cuenta' },
      { id: id('mo', c, 'monto'), titulo: 'Llegó otro monto', detalle: 'De más o de menos: te pregunto cuánto llegó' },
      { id: id('mo', c, 'otra_cuenta'), titulo: 'Fue a otra cuenta', detalle: 'En el comprobante, el CBU o el alias no es el nuestro' },
      { id: id('mo', c, 'otro'), titulo: 'Otro motivo', detalle: 'Lo escribís vos' },
    ],
  },
})

export const preguntarCuanto = (c: Comprobante): Mensaje => ({ texto: `¿Cuánto llegó esta vez de *${c.empresa}*?\n\nEscribime sólo el monto. Por ejemplo: 203.500` })
export const preguntarMotivo = (c: Comprobante): Mensaje => ({ texto: `¿Qué le digo a *${c.empresa}*? Escribilo como querés que lo lea.` })

/** Lo que entendió, antes de avisarle: un número mal leído le pide plata de más. */
export function confirmarCuanto(c: Comprobante, llego: number): Mensaje {
  const falta = c.monto - c.aCuenta - llego
  const corregir = { id: id('mo', c, 'monto'), titulo: 'Corregir' }
  if (falta > 0) return { texto: `De *${c.empresa}* llegaron ${pesos(llego)} y faltan *${pesos(falta)}*.\n\nLe pido que transfiera sólo la diferencia.`, botones: [{ id: id('si', c, `m${llego}`), titulo: 'Sí, avisarle' }, corregir] }
  return {
    texto: `Con ${pesos(llego)}, el plan de *${c.empresa}* queda completo.${falta < 0 ? `\n\nSobran ${pesos(-falta)}: queda anotado para devolverlo.` : ''}`,
    botones: [{ id: id('ok', c, `${llego}`), titulo: 'Confirmar el pago' }, corregir],
  }
}
export const confirmarMotivo = (c: Comprobante, texto: string): Mensaje => ({
  texto: `A *${c.empresa}* le va a llegar así:\n\n«${texto}»`,
  botones: [{ id: id('si', c, 'texto'), titulo: 'Sí, avisarle' }, { id: id('mo', c, 'otro'), titulo: 'Corregir' }],
})

export const quedoResuelto = (empresa: string, confirmada: boolean, avisado: boolean, por?: string): Mensaje => ({
  texto: `${por ? `*${por}* ${confirmada ? 'confirmó' : 'rechazó'} la transferencia de ${empresa}.` : confirmada ? `Listo: el plan de *${empresa}* quedó confirmado.` : `Listo: rechazada la transferencia de *${empresa}*.`} ${
    avisado ? 'Ya le avisé por WhatsApp.' : 'No le pude avisar por WhatsApp: lo ve en la app.'}`,
})
export const yaResuelto = (por: string | null, estado: string | null): Mensaje => ({ texto: `Ya estaba resuelto: ${por ?? 'alguien del equipo'} ${estado === 'confirmada' ? 'la confirmó' : 'la rechazó'}. No cambié nada.` })
export const VIEJO: Mensaje = { texto: 'Ese comprobante ya no es el último que mandó. No cambié nada.' }

const A_REVISAR: Record<string, string> = {
  pago_doble: 'Pagó dos veces. Le contamos los dos, pero puede querer que le devuelvan uno.',
  mensual_despues_del_anual: 'Se le cobró un mes después de pagar el año. Le sumamos el mes: miren si hay que devolverlo.',
  devuelto: 'Mercado Pago devolvió o le discutieron este pago. La cuenta sigue igual hasta que lo decidan.',
  sobrante: 'Hay plata de más de una transferencia: hay que devolverla.',
}
export const paraDevolver = (r: { empresa: string; motivo: string; monto: number | null; referencia: string }): Mensaje => ({
  texto: `*Plata para revisar*\n\n${r.empresa}${r.monto === null ? '' : `: ${pesos(r.monto)}`}\n${A_REVISAR[r.motivo] ?? r.motivo}\n\nReferencia: ${r.referencia}`,
})

// ── Al dueño ─────────────────────────────────────────────────────────────
const PLAN = 'https://app.troppero.com/configuracion?tab=plan'
const dia = (iso: string | Date) => new Date(iso).toLocaleDateString('es-AR', { timeZone: 'America/Argentina/Buenos_Aires', day: 'numeric', month: 'long', year: 'numeric' })
export type Resultado = { estado: string; motivo: string | null; monto: number; aCuenta: number; pagadoHasta: string | Date | null; fundador: number | null }

/** Qué pasó, en una línea: va en el mensaje y en la plantilla. */
export function quePaso(r: Resultado): string {
  switch (r.motivo) {
    case 'no_se_lee': return 'El comprobante no se lee bien. Mandanos otro, sin transferir de nuevo.'
    case 'no_llego': return 'La transferencia no nos llegó. Fijate en tu banco si salió y mandanos el comprobante.'
    case 'monto': return `Llegó menos de lo que era. Transferí sólo la diferencia: ${pesos(r.monto - r.aCuenta)}.`
    case 'otra_cuenta': return 'La plata fue a otra cuenta. No transfieras de nuevo todavía: escribinos y te ayudamos.'
    default: return r.motivo?.trim() || 'Hay algo en el comprobante que no pudimos confirmar. Escribinos y lo vemos.'
  }
}
export function avisoResultado(r: Resultado): Mensaje {
  if (r.estado === 'confirmada')
    return {
      texto: `*Tu plan quedó confirmado*\n\n${r.pagadoHasta ? `Está pago hasta el ${dia(r.pagadoHasta)}.` : 'Ya recibimos tu transferencia.'}${r.fundador !== null ? `\nTu lugar de fundador es el N° ${r.fundador}.` : ''}`,
      enlace: { titulo: 'Ver mi plan', url: PLAN },
    }
  return { texto: `*No pudimos confirmar tu transferencia*\n\n${quePaso(r)}`, enlace: { titulo: 'Resolverlo', url: `${PLAN}&transferencia=ver` } }
}
export const esDelPlan = (mensajeId: string, monto: number): Mensaje => ({
  texto: `¿Esto es el pago de tu plan de Troppero (${pesos(monto)})?`,
  botones: [{ id: `pagowa|si|${mensajeId}`, titulo: 'Sí, es del plan' }, { id: `pagowa|no|${mensajeId}`, titulo: 'No, es del campo' }],
})
export const RECIBIDO: Mensaje = { texto: '*Recibimos tu comprobante*\n\nLo revisamos en hasta 3 días hábiles y te avisamos por acá.' }

/** Las plantillas de Meta, para escribir pasadas las 24 horas. Falta crearlas y que las aprueben. */
export const PLANTILLAS = {
  equipo: { env: 'WA_PLANTILLA_COMPROBANTE_EQUIPO', cuerpo: 2, botones: 1 },
  confirmada: { env: 'WA_PLANTILLA_TRANSFERENCIA_OK', cuerpo: 1, botones: 1 },
  rechazada: { env: 'WA_PLANTILLA_TRANSFERENCIA_REVISAR', cuerpo: 1, botones: 1 },
} as const
export const botonVer = (c: { orden: string; intento: string }) => id('ver', c)
export const fechaLarga = dia
