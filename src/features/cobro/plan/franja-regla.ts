/**
 * El aviso del plan arriba del Inicio: cuándo aparece, qué dice y cuánto pesa (Lau, 23/12).
 * Uno solo por vez, y cambia de tono a medida que se acerca la fecha:
 *   renueva    → se cobra en tres días: que revise la tarjeta. Se cierra hasta el próximo cobro.
 *   revision   → mandó una transferencia: en qué paso está. Se cierra.
 *   invitacion → todavía hay tiempo. «Ahora no» lo guarda hasta mañana.
 *   pausa      → últimos 3 días antes de pausarse: cuenta atrás, no se cierra.
 *   problema   → algo no se pagó: lo único en rojo, no se cierra.
 * Informa y dice qué hacer; de plata no habla: eso va en la pantalla de Plan (Lau, 23/12).
 * Sin red ni React.
 */
import { diasQueQuedan, type EstadoCuenta } from '../reglas'
import { diasHasta, fecha, momentoDelPlan, type MiPlan, type Momento } from './momento'
import { quePaso } from './rechazo'

export type Franja = {
  forma: 'renueva' | 'revision' | 'invitacion' | 'pausa' | 'problema'
  titulo: string
  texto: string
  boton: string | null
  /** La fecha de la que habla; en la pausa, hasta cuándo corre la cuenta atrás. */
  iso: string | null
  /** Qué abre al llegar al Plan. */
  abre?: 'transferencia'
  cierra: 'hasta-manana' | 'del-todo' | null
}

export type Transferencia = { estado: string; resuelta_at: string | null; motivo?: string | null; monto?: number } | null | undefined

const DIAS_ANTES_DEL_COBRO = 3
/** Desde acá el aviso deja de ser una invitación y muestra la cuenta atrás. */
const DIAS_DE_CUENTA_ATRAS = 3
const SEMANA = 7

/** «hoy», «mañana» o «el viernes 25». */
const cuando = (iso: string, ahora: Date) => {
  const d = diasHasta(iso, ahora)
  return d === 0 ? 'hoy' : d === 1 ? 'mañana' : `el ${fecha.corta(iso)}`
}

const LE_FALTA_PAGAR: Momento[] = ['prueba', 'ultimos_dias', 'por_vencer', 'no_salio', 'vencido', 'dejo_de_pagar', 'pausada']

/** Le rechazamos una transferencia hace poco y todavía le falta pagar. Uno viejo no se arrastra. */
export function rechazoAbierto(p: MiPlan, t: Transferencia, ahora: Date = new Date()): boolean {
  return t?.estado === 'rechazada' && !!t.resuelta_at && ahora.getTime() - new Date(t.resuelta_at).getTime() < SEMANA * 86_400_000 && LE_FALTA_PAGAR.includes(momentoDelPlan(p, ahora))
}

/** Qué se pierde, con nombre: «seguís con todo» no decía nada (Lau, 23/12). */
const LO_SUYO = 'tu hacienda, tus campos y tu plata'

export function franjaDelPlan(p: MiPlan, ahora: Date = new Date(), transferencia?: Transferencia): Franja | null {
  const m = momentoDelPlan(p, ahora)
  const suyo = p.fundador_numero !== null
  const puedeSerFundador = !suyo && p.tipo_precio === 'fundador' && p.lugares_libres > 0

  const quedan = p.lugares_libres === 1 ? 'Queda 1 lugar de fundador. Obtené tu plan y es tuyo.' : `Quedan ${p.lugares_libres} lugares de fundador. Obtené tu plan y uno es tuyo.`

  // Creyó que había pagado: esto va antes que cualquier otra cosa.
  if (m !== 'pausada' && rechazoAbierto(p, transferencia, ahora)) {
    const hasta = p.tope_para_pagar ?? p.pagado_hasta ?? p.prueba_hasta
    return { forma: 'problema', titulo: 'No pudimos confirmar tu transferencia', texto: quePaso(transferencia?.motivo, transferencia?.monto ?? 0).corto, boton: 'Resolverlo', abre: 'transferencia', iso: hasta, cierra: null }
  }

  switch (m) {
    case 'ultimos_dias': {
      const d = diasQueQuedan(p.prueba_hasta, ahora) ?? 0
      if (d <= DIAS_DE_CUENTA_ATRAS)
        return {
          forma: 'pausa',
          titulo: `Tu cuenta se pausa ${cuando(p.prueba_hasta!, ahora)}`,
          texto: puedeSerFundador ? 'Obtené tu plan antes y sumate a los fundadores.' : `Obtené tu plan y no dejes de ver ${LO_SUYO}.`,
          boton: 'Obtener plan',
          iso: p.prueba_hasta,
          cierra: null,
        }
      return {
        forma: 'invitacion',
        titulo: `Te quedan ${d}\u00a0días gratis`,
        texto: puedeSerFundador ? quedan : `Obtené tu plan y seguí llevando ${LO_SUYO} acá.`,
        boton: 'Obtener plan',
        iso: p.prueba_hasta,
        cierra: 'hasta-manana',
      }
    }
    case 'suscripto':
    case 'al_dia_mes': {
      const cobro = m === 'suscripto' ? p.prueba_hasta : p.pagado_hasta
      if (!cobro || diasHasta(cobro, ahora) > DIAS_ANTES_DEL_COBRO) return null
      const c = cuando(cobro, ahora)
      return {
        forma: 'renueva',
        titulo: `${c.charAt(0).toUpperCase() + c.slice(1)} se ${m === 'suscripto' ? 'activa' : 'renueva'} tu plan`,
        texto: 'Revisá que tu tarjeta tenga saldo y no esté vencida.',
        boton: 'Ver mi plan',
        iso: cobro,
        cierra: 'del-todo',
      }
    }
    case 'por_vencer': {
      const d = diasHasta(p.pagado_hasta!, ahora)
      return {
        forma: 'invitacion',
        titulo: d <= 1 || d > SEMANA ? `Tu año vence ${d > SEMANA ? `el ${fecha.diaMes(p.pagado_hasta!)}` : cuando(p.pagado_hasta!, ahora)}` : `Tu año vence en ${d} días`,
        texto: suyo ? `Renovalo y conservá tu lugar de fundador N°\u00a0${p.fundador_numero}.` : 'Renovalo ahora: los días que te quedan se suman.',
        boton: 'Renovar plan',
        iso: p.pagado_hasta,
        cierra: d > SEMANA ? 'hasta-manana' : null,
      }
    }
    case 'dejo_de_pagar': {
      // Dejó de pagar: no tiene días de gracia, se pausa cuando termina lo pago.
      const d = diasHasta(p.pagado_hasta!, ahora)
      if (d > SEMANA) return null
      return {
        forma: d <= DIAS_DE_CUENTA_ATRAS ? 'pausa' : 'invitacion',
        titulo: `Tu cuenta se pausa ${cuando(p.pagado_hasta!, ahora)}`,
        texto: suyo ? `Reactivá tu plan y conservá tu lugar de fundador N°\u00a0${p.fundador_numero}.` : `Reactivá tu plan y no dejes de ver ${LO_SUYO}.`,
        boton: 'Reactivar plan',
        iso: p.pagado_hasta,
        cierra: d <= DIAS_DE_CUENTA_ATRAS ? null : 'hasta-manana',
      }
    }
    case 'en_revision':
      return { forma: 'revision', titulo: 'Recibimos tu comprobante', texto: 'Te avisamos por WhatsApp cuando esté confirmado.', boton: null, iso: null, cierra: 'del-todo' }
    case 'no_salio':
    case 'vencido': {
      const hasta = p.tope_para_pagar
      const c = hasta && cuando(hasta, ahora)
      return {
        forma: 'problema',
        titulo: m === 'vencido' ? 'Tu plan anual venció' : 'No pudimos cobrar tu plan',
        texto: `${c ? `Tenés hasta ${c}` : 'Todavía estás a tiempo'} para ${m === 'vencido' ? 'renovarlo' : 'pagarlo'} y ${suyo ? 'conservar tu lugar de fundador' : 'que tu cuenta no se pause'}.`,
        boton: m === 'vencido' ? 'Renovar plan' : 'Pagar ahora',
        iso: hasta,
        cierra: null,
      }
    }
    default:
      return null
  }
}

/** El que no es dueño no puede pagar: sólo se entera si hay riesgo de que se pause, para avisarle. */
export function franjaDelInvitado(estado: EstadoCuenta | null | undefined): Franja | null {
  if (estado !== 'pago_pendiente') return null
  return { forma: 'problema', titulo: 'Falta pagar el plan de esta cuenta', texto: 'Avisale al dueño para que no se pause.', boton: null, iso: null, cierra: null }
}

/** Fuera del Inicio sólo se ve lo que no puede esperar. */
export const vaEnTodasLasPantallas = (f: Franja) => f.forma === 'pausa' || f.forma === 'problema'

/** Con qué nombre se recuerda que lo cerró: si cambia la fecha o la forma, aparece de nuevo. */
export function claveDeCierre(f: Franja, empresa: string, ahora: Date = new Date()): string {
  const hoy = ahora.toLocaleDateString('en-CA', { timeZone: 'America/Argentina/Buenos_Aires' })
  return `${empresa}|${f.forma}|${f.iso?.slice(0, 10) ?? f.titulo}${f.cierra === 'hasta-manana' ? `|${hoy}` : ''}`
}
