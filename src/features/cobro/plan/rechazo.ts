/**
 * Una transferencia que no pudimos confirmar: qué pasó y cómo se resuelve, en pasos (Lau, 23/12).
 * El equipo elige el motivo al rechazar y se guarda con estas claves en `orden_pago.motivo`
 * (con `monto`, también cuánto llegó). Si escribe otra cosa, se muestra tal cual.
 */
import { pesos } from '../reglas'

export const MOTIVOS = ['no_se_lee', 'no_llego', 'monto', 'otra_cuenta'] as const
export type MotivoRechazo = (typeof MOTIVOS)[number]

export type QuePaso = {
  motivo: MotivoRechazo | null
  titulo: string
  /** Para el aviso del Inicio: qué pasó y qué hacer, sin plata. */
  corto: string
  /** El botón de ese aviso: qué va a encontrar al tocarlo (Lau, 30/12: «Resolverlo» no decía a dónde lleva). */
  boton: string
  pasos: { titulo: string; texto: string }[]
  /** Lo primero que le conviene hacer. */
  hace: 'subir' | 'transferir' | 'escribir'
  /** Lo que va escrito en el WhatsApp, para que no tenga que explicarlo. */
  consulta: string
}

export function quePaso(motivo: string | null | undefined, monto: number, recibido?: number | null): QuePaso {
  const mia = `no me confirmaron la transferencia de ${pesos(monto)} del plan`
  switch (motivo as MotivoRechazo) {
    case 'no_se_lee':
      return {
        motivo: 'no_se_lee',
        titulo: 'Mandanos otro comprobante',
        corto: 'El que mandaste no se lee bien. No hace falta que transfieras de nuevo.',
        boton: 'Mandar el comprobante',
        pasos: [
          { titulo: 'Abrí la transferencia en tu banco', texto: 'En la app o en la web.' },
          { titulo: 'Guardá el comprobante', texto: 'En PDF, o con una captura donde se vea entero.' },
          { titulo: 'Mandalo desde acá', texto: 'No hace falta que transfieras de nuevo.' },
        ],
        hace: 'subir',
        consulta: `${mia} porque no se lee el comprobante.`,
      }
    case 'no_llego':
      return {
        motivo: 'no_llego',
        titulo: 'Tu transferencia no nos llegó',
        corto: 'Fijate en tu banco si salió y mandanos el comprobante.',
        boton: 'Ver cómo encontrarla',
        pasos: [
          { titulo: 'Buscala en tu banco', texto: 'Fijate si salió o si te la devolvieron.' },
          { titulo: 'Si salió, mandanos el comprobante', texto: 'Con eso la buscamos de nuestro lado.' },
          { titulo: 'Si te la devolvieron, escribinos', texto: 'Te pasamos los datos para hacerla otra vez.' },
        ],
        hace: 'subir',
        consulta: `${mia} porque no les llegó.`,
      }
    case 'monto': {
      // Lo que llegó queda a cuenta: transfiere sólo lo que falta (Lau, 23/12).
      const falta = recibido ? pesos(monto - recibido) : null
      return {
        motivo: 'monto',
        titulo: 'Llegó menos de lo que era',
        corto: 'Llegó menos de lo que era. Transferí sólo la diferencia.',
        boton: 'Ver cuánto falta',
        pasos: [
          { titulo: `Transferí ${falta ?? 'la diferencia'}`, texto: 'Lo que ya llegó queda a cuenta de tu plan.' },
          { titulo: 'Mandanos el comprobante', texto: 'Lo subís ahí mismo, al terminar.' },
          { titulo: 'Confirmamos tu plan', texto: 'Lo ves acá mismo, apenas llegue.' },
        ],
        hace: 'transferir',
        consulta: `${mia}${recibido ? `: llegaron ${pesos(recibido)}` : ' porque llegó menos'}.`,
      }
    }
    case 'otra_cuenta':
      return {
        motivo: 'otra_cuenta',
        titulo: 'La plata fue a otra cuenta',
        corto: 'La plata fue a otra cuenta. Escribinos y te ayudamos.',
        boton: 'Ver cómo recuperarla',
        pasos: [
          { titulo: 'No transfieras todavía', texto: 'Primero veamos a dónde fue.' },
          { titulo: 'Escribinos', texto: 'Te ayudamos a ver cómo reclamarla en tu banco.' },
          { titulo: 'Transferí a la cuenta de Troppero', texto: 'Te pasamos los datos y confirmamos tu plan cuando llegue.' },
        ],
        hace: 'escribir',
        consulta: `${mia} porque fue a otra cuenta.`,
      }
    default:
      return {
        motivo: null,
        titulo: 'No pudimos confirmar tu pago',
        corto: 'Escribinos y lo resolvemos.',
        boton: 'Ver qué pasó',
        pasos: [
          { titulo: 'Qué vimos', texto: motivo?.trim() || 'Hay algo en el comprobante que no pudimos confirmar.' },
          { titulo: 'Escribinos', texto: 'El mensaje ya va escrito. No transfieras de nuevo todavía.' },
        ],
        hace: 'escribir',
        consulta: `${mia}.`,
      }
  }
}
