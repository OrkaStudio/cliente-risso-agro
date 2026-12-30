/**
 * Lo que el asistente de siempre contesta sobre el plan. En la pantalla de Plan no va: ahí la respuesta está escrita
 * donde hace falta (Lau, 29/12). Sin modelo: sale del estado de la cuenta y de reglas que son ciertas hoy. Si cambia
 * una regla del cobro, cambia acá.
 */
import { normalizar } from '@/features/guia/buscar'
import { pesos } from '../reglas'
import { fecha, momentoDelPlan, type MiPlan } from './momento'

export type Duda = { id: string; pregunta: string; respuesta: string }

const dudas = (p: MiPlan) => {
  const suyo = p.fundador_numero !== null
  return {
    pausa: { id: 'pausa', pregunta: '¿Qué pasa si no pago?', respuesta: `Tu cuenta se pausa: no podés ver ni cargar nada, y por WhatsApp tampoco te contesto.${suyo ? ' También perdés tu lugar de fundador.' : ''} Lo que cargaste queda guardado.` },
    guardado: { id: 'guardado', pregunta: '¿Sigue todo lo que cargué?', respuesta: 'Sí, está todo guardado. Pagás y lo ves como lo dejaste.' },
    cuanto: { id: 'cuanto', pregunta: '¿Cuánto tarda en abrirse?', respuesta: 'Se abre apenas Mercado Pago confirma el pago. Puede tardar unos minutos.' },
    rechazo: { id: 'rechazo', pregunta: '¿Por qué no pasó mi tarjeta?', respuesta: 'Suele ser por saldo, por el límite o porque venció. El motivo exacto te lo dice tu banco. Probá con otra y listo.' },
    transferencia: p.transferencia ? { id: 'transferencia', pregunta: '¿Puedo transferir?', respuesta: 'Sí, si pagás el año. Transferís, nos mandás el comprobante y lo revisamos en hasta 3 días hábiles.' } : null,
    dolar: { id: 'dolar', pregunta: '¿Me cobran en dólares?', respuesta: 'No, pagás en pesos. El precio está en dólares y se pasa a pesos al tipo de cambio.' },
    cancelar: { id: 'cancelar', pregunta: '¿Puedo cancelar?', respuesta: 'Cuando quieras y sin costo, desde esta pantalla. Seguís usando Troppero hasta que termine lo que ya pagaste.' },
    dias: { id: 'dias', pregunta: '¿Pierdo los días gratis?', respuesta: 'Por mes, no: hoy dejás la tarjeta y pagás recién cuando termina la prueba. Por año pagás hoy y los días que te quedan se suman.' },
    suman: { id: 'suman', pregunta: '¿Pierdo los días que me quedan?', respuesta: 'No. El año nuevo empieza cuando termina el que ya pagaste.' },
    seguro: { id: 'seguro', pregunta: '¿Es seguro?', respuesta: 'Sí. La tarjeta la ponés en Mercado Pago y nosotros nunca la vemos.' },
    tarda: { id: 'tarda', pregunta: '¿Tengo que hacer algo?', respuesta: 'No, ya está de tu lado. Usá Troppero como siempre.' },
    error: { id: 'error', pregunta: '¿Y si mandé mal el comprobante?', respuesta: 'Escribinos y lo cambiamos.' },
    demora: { id: 'demora', pregunta: '¿Y si pasan los 3 días?', respuesta: 'Escribinos y lo vemos en el momento.' },
  } satisfies Record<string, Duda | null>
}
const solo = (...x: (Duda | null)[]) => x.filter((d): d is Duda => d !== null)

/** Las dudas que más frenan, según el momento. Van abajo del pago y en el asistente de siempre. */
export function dudasDelPlan(p: MiPlan, ahora: Date = new Date()): Duda[] {
  const d = dudas(p)
  switch (momentoDelPlan(p, ahora)) {
    case 'prueba':
      return solo(d.dias, d.cancelar, d.dolar, d.seguro)
    case 'ultimos_dias':
      return solo(d.dias, d.pausa, d.cancelar, d.dolar)
    case 'en_revision':
      return solo(d.tarda, d.demora, d.error)
    case 'por_vencer':
      return solo(d.suman, d.transferencia, d.dolar, d.pausa)
    case 'no_salio':
      return solo(d.rechazo, d.pausa, d.transferencia)
    case 'vencido':
      return solo(d.pausa, d.transferencia, d.dolar)
    case 'dejo_de_pagar':
      return solo(d.pausa, d.dolar, d.seguro)
    case 'pausada':
      return solo(d.guardado, d.cuanto, d.transferencia, d.dolar)
    case 'suscripto':
    case 'al_dia_mes':
    case 'al_dia_anio':
      return solo(d.dolar, d.cancelar, d.seguro)
    default:
      return []
  }
}

/** El que le pregunta por el plan al asistente de siempre: la misma respuesta que en la pantalla. */
export function responderDelPlan(texto: string, p: MiPlan | null | undefined): string | null {
  if (!p) return null
  const t = normalizar(texto)
  const todas = solo(...Object.values(dudas(p)))
  const igual = todas.find((d) => normalizar(d.pregunta) === t)
  if (igual) return igual.respuesta
  // Sólo si nombra el plan o Troppero: «cuánto pagué de alquiler» es de su plata, no de esto.
  if (!/\b(plan|suscripcion|fundador|mercado pago|troppero)\b/.test(t)) return null
  if (/\b(cancel|dar de baja|darme de baja)/.test(t)) return dudas(p).cancelar.respuesta
  if (/\b(vence|renueva|renovar|hasta cuando)/.test(t)) {
    const fin = p.pagado_hasta ?? p.prueba_hasta
    return fin ? `${p.estado === 'prueba' ? 'Tu prueba termina' : 'Tu plan vence'} el ${fecha.larga(fin)}.` : null
  }
  if (/\b(cuanto|precio|sale|cuesta|vale)\b/.test(t) && p.mensual !== null && p.anual !== null) return `Por mes, ${pesos(p.mensual)}. Por año, ${pesos(p.anual)}: pagás 10 meses y usás 12.`
  if (/\b(no pago|pausa)/.test(t)) return dudas(p).pausa.respuesta
  return null
}
