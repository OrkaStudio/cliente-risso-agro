// Aviso al equipo cuando el bot falla (TASK-077; 03/12: «nadie se entera si el bot se cae»).
// Siempre queda en los logs (`ALERTA wa-webhook`); si WA_ALERTA_TELEFONOS tiene números, también por WhatsApp.
// Nunca lleva el contenido del mensaje del productor: sólo el motivo, la cuenta y el final del número.
// Ojo: WhatsApp entrega un texto libre sólo si ese número le escribió al bot en las últimas 24 h (si no, hace falta
// una plantilla aprobada por Meta).
import * as meta from './meta.ts'
import * as db from './db.ts'
import { enVentana, horaAR } from './avisos.ts'

const ultimos = new Map<string, number>()
const ESPERA_MS = 30 * 60_000

/** El motivo en palabras, con mayúscula inicial (va en la plantilla util_alerta_equipo_v1). */
export function motivoLegible(motivo: string): string {
  const m = /credit balance|crédito/i.test(motivo) ? 'Sin crédito en la API'
    : /\b529\b|overloaded|saturad/i.test(motivo) ? 'La API de Anthropic está saturada'
    : motivo
  return m.charAt(0).toUpperCase() + m.slice(1)
}

/**
 * `clave` agrupa las fallas iguales (p. ej. «proveedor»): se avisa una vez cada 30 min por instancia, no por mensaje.
 * Mismo formato que la plantilla util_alerta_equipo_v1 («Bot sin responder»; {{1}} la hora, {{2}} el motivo). Fuera de
 * las 24 h sale la plantilla si WA_PLANTILLA_ALERTA_EQUIPO tiene su nombre; si no, se intenta el texto libre.
 */
export async function alertarEquipo(motivo: string, v: { empresa_id: string; telefono: string } | null, clave?: string): Promise<void> {
  console.error('ALERTA wa-webhook', motivo, v ? `cuenta ${v.empresa_id}, número …${v.telefono.slice(-4)}` : '')
  if (clave) {
    const antes = ultimos.get(clave)
    if (antes && Date.now() - antes < ESPERA_MS) return
    ultimos.set(clave, Date.now())
  }
  const hora = horaAR()
  const porQue = `${motivoLegible(motivo)}${v ? ` (cuenta ${v.empresa_id}, número terminado en ${v.telefono.slice(-4)})` : ''}`
  const texto = `*Bot sin responder*\n\nEl bot no responde desde las *${hora}*.\n\n⚠️ ${porQue}\n\n¿Lo revisás en Supabase?`
  const plantilla = Deno.env.get('WA_PLANTILLA_ALERTA_EQUIPO')?.trim()
  for (const tel of (Deno.env.get('WA_ALERTA_TELEFONOS') ?? '').split(',').map((t) => t.trim()).filter(Boolean)) {
    try {
      if (plantilla && !(await enVentana(tel))) {
        const r = await meta.enviarPlantilla(tel, plantilla, [hora, porQue])
        await db.guardarSaliente({ wamid: r.wamid, telefono: tel, vinculo: null, cuerpo: r.cuerpo })
        continue
      }
      for (const parte of meta.prepararMensajes({ texto })) {
        const r = await meta.enviar(tel, parte)
        await db.guardarSaliente({ wamid: r.wamid, telefono: tel, vinculo: null, cuerpo: r.cuerpo })
      }
    } catch (e) { console.error('alerta equipo', e) }
  }
}

/** Sólo para pruebas: olvida los avisos recientes (el freno de 30 min es por instancia). */
export const olvidarAvisos = () => ultimos.clear()
