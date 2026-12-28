// Por dónde se confirma un celular (Fran, 22–24/12). `boton`: un WhatsApp con un botón (función confirmar-celular
// y plantillas util_alta_cuenta_v1 y util_volver_a_entrar_v1). `codigo`: los 6 números de siempre (hook enviar-codigo; por WhatsApp o por SMS).
// Se elige con VITE_CONFIRMAR_CON al compilar. Sin nada queda `codigo`: publicar esta rama no cambia el canal hasta
// que la plantilla, la función y el bot estén en producción.
export type Canal = 'boton' | 'codigo'
export const CANAL: Canal = import.meta.env.VITE_CONFIRMAR_CON === 'boton' ? 'boton' : 'codigo'

const TEXTOS = {
  boton: {
    pedir: 'Confirmar por WhatsApp',
    pidiendo: 'Mandando el WhatsApp…',
    alta: 'Te mandamos un WhatsApp para confirmar tu celular y elegís tu contraseña.',
    invitacion: 'Confirmás tu celular por WhatsApp, elegís tu contraseña y listo.',
    recuperar: 'Te mandamos un WhatsApp para confirmar que sos vos, y elegís una contraseña nueva.',
    asiLlega: 'Te llega un WhatsApp con un botón.',
    ayudaCelular: 'Te llega el mensaje para confirmar y los avisos del campo.',
    noSalio: 'No pudimos mandar el WhatsApp. Probá de nuevo en un rato.',
    tituloNoSalio: 'No salió el WhatsApp',
    ruta: '/login/whatsapp',
  },
  codigo: {
    pedir: 'Recibir el código',
    pidiendo: 'Enviando el código…',
    alta: 'Te mandamos un código para confirmar tu celular y elegís tu contraseña.',
    invitacion: 'Confirmás tu celular con un código y listo.',
    recuperar: 'Te mandamos un código para confirmar que el celular es tuyo, y elegís una contraseña nueva.',
    asiLlega: 'Te llega un código por WhatsApp.',
    ayudaCelular: 'Te llega el código y los avisos del campo.',
    noSalio: 'No pudimos mandar el código. Probá de nuevo en un rato.',
    tituloNoSalio: 'No salió el código',
    ruta: '/login/codigo',
  },
} as const

export const TEXTOS_CANAL = TEXTOS[CANAL]
