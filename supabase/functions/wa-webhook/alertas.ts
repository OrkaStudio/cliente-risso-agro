// Aviso al equipo cuando el bot falla (TASK-077; 03/12: «nadie se entera si el bot se cae»).
// Siempre queda en los logs (`ALERTA wa-webhook`); si WA_ALERTA_TELEFONOS tiene números, también por WhatsApp.
// Nunca lleva el contenido del mensaje del productor: sólo el motivo, la cuenta y el final del número.
// Ojo: WhatsApp entrega un texto libre sólo si ese número le escribió al bot en las últimas 24 h (si no, hace falta
// una plantilla aprobada por Meta).
import * as meta from './meta.ts'
import * as db from './db.ts'

const ultimos = new Map<string, number>()
const ESPERA_MS = 30 * 60_000

/** `clave` agrupa las fallas iguales (p. ej. «proveedor»): se avisa una vez cada 30 min por instancia, no por mensaje. */
export async function alertarEquipo(motivo: string, v: { empresa_id: string; telefono: string } | null, clave?: string): Promise<void> {
  const texto = `Troppero · alerta del bot: ${motivo}.${v ? ` Cuenta ${v.empresa_id}, número terminado en ${v.telefono.slice(-4)}.` : ''}`
  console.error('ALERTA wa-webhook', texto)
  if (clave) {
    const antes = ultimos.get(clave)
    if (antes && Date.now() - antes < ESPERA_MS) return
    ultimos.set(clave, Date.now())
  }
  for (const tel of (Deno.env.get('WA_ALERTA_TELEFONOS') ?? '').split(',').map((t) => t.trim()).filter(Boolean)) {
    try {
      for (const parte of meta.prepararMensajes({ texto })) {
        const r = await meta.enviar(tel, parte)
        await db.guardarSaliente({ wamid: r.wamid, telefono: tel, vinculo: null, cuerpo: r.cuerpo })
      }
    } catch (e) { console.error('alerta equipo', e) }
  }
}

/** Sólo para pruebas: olvida los avisos recientes (el freno de 30 min es por instancia). */
export const olvidarAvisos = () => ultimos.clear()
