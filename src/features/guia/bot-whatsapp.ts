import { WHATSAPP_TROPERO } from '@/features/acceso/reglas'

/**
 * El bot de Troppero por WhatsApp, visto desde el asistente del celular (MOV-02, TRO-8).
 *
 * El bot tiene dos versiones. El asistente nuevo (supabase/functions/wa-webhook/asistente.ts)
 * prepara cada carga y la guarda cuando la persona toca «Confirmar»: altas de hacienda,
 * salidas por muerte o venta, mover animales con caravana, vacunaciones, tareas y cobros,
 * además de lo del bot anterior. El bot anterior anota la recorrida, la lluvia, los gastos
 * y las notas, y en todas las cuentas.
 *
 * Qué cuentas tienen el asistente nuevo lo decide el servidor (el secreto
 * `WA_ASISTENTE_EMPRESAS` de la función), y la app no lo puede leer: no hay columna,
 * vista ni variable pública que lo diga. Por eso, hasta que Fran decida (opciones en TRO-8),
 * se ofrece en todas las cuentas. Si se suma un dato en la base, se cambia sólo acá.
 */
export function tieneAsistenteNuevo(empresaId: string | null | undefined): boolean {
  // Cuando la base lo diga, se mira por la cuenta; hoy no hay de dónde leerlo.
  void empresaId
  return true
}

/** «whatsapp:texto»: el WhatsApp de Troppero con el mensaje empezado, como en el Inicio (el-dia.tsx). */
export const ES_WHATSAPP = 'whatsapp:'

/** El link al WhatsApp de Troppero de un destino «whatsapp:texto»; null si el destino es una pantalla. */
export function hrefWhatsapp(destino: string): string | null {
  if (!destino.startsWith(ES_WHATSAPP)) return null
  const texto = destino.slice(ES_WHATSAPP.length)
  return `https://wa.me/${WHATSAPP_TROPERO}${texto ? `?text=${encodeURIComponent(texto)}` : ''}`
}
