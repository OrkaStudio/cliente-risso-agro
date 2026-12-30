// Aviso al equipo cuando el bot falla (TASK-077; 03/12: «nadie se entera si el bot se cae»).
// Siempre queda en los logs (`ALERTA wa-webhook`); si WA_ALERTA_TELEFONOS tiene números, también por WhatsApp, y si
// está el link del canal (Vault `slack_alertas_webhook`, o el secreto WA_SLACK_AVISOS), también en Slack (30/12).
// Nunca lleva el contenido del mensaje del productor: sólo el motivo, quién es y cómo escribirle. En los logs, ni eso.
// Ojo: WhatsApp entrega un texto libre sólo si ese número le escribió al bot en las últimas 24 h (si no, hace falta
// una plantilla aprobada por Meta).
import * as meta from './meta.ts'
import * as db from './db.ts'
import { enVentana, horaAR } from './avisos.ts'
import { avisoSlack } from '../_shared/wa/aviso-slack.ts'

const ultimos = new Map<string, number>()
const ESPERA_MS = 30 * 60_000

/** El motivo en palabras, con mayúscula inicial (va en la plantilla util_alerta_equipo_v1). */
export function motivoLegible(motivo: string): string {
  const m = /credit balance|crédito/i.test(motivo) ? 'Sin crédito en la API'
    : /\b529\b|overloaded|saturad/i.test(motivo) ? 'La API de Anthropic está saturada'
    : motivo
  return m.charAt(0).toUpperCase() + m.slice(1)
}

/** Slack no puede demorar la respuesta al productor: si no contesta en 4 s, sigue sin él. */
async function avisarSlack(texto: string): Promise<void> {
  const url = Deno.env.get('WA_SLACK_AVISOS')?.trim()
  try {
    // El link vive en un solo lugar, el Vault: lo manda la base, igual que el resto de la vigilancia. El secreto queda por
    // si hace falta avisar aunque la base no conteste.
    if (!url?.startsWith('https://hooks.slack.com/')) {
      await Promise.race([db.sql`select interno.avisar_slack(${texto})`, new Promise((_, no) => setTimeout(() => no(new Error('tardó')), 4_000))])
      return
    }
    const r = await fetch(url, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ text: texto }), signal: AbortSignal.timeout(4_000) })
    if (!r.ok) console.error('aviso Slack', r.status)
  } catch (e) { console.error('aviso Slack', e instanceof Error ? e.name : 'error') } // sin el link: es una clave
}

/**
 * `clave` agrupa las fallas iguales (p. ej. «proveedor»): se avisa una vez cada 30 min por instancia, no por mensaje.
 * Mismo formato que la plantilla util_alerta_equipo_v1 («Bot sin responder»; {{1}} la hora, {{2}} el motivo). Fuera de
 * las 24 h sale la plantilla si WA_PLANTILLA_ALERTA_EQUIPO tiene su nombre; si no, se intenta el texto libre.
 */
export async function alertarEquipo(motivo: string, v: { empresa_id: string; telefono: string } | null, clave?: string, mensajeId?: string): Promise<void> {
  console.error('ALERTA wa-webhook', motivo, v ? `cuenta ${v.empresa_id}, número …${v.telefono.slice(-4)}` : '')
  if (clave) {
    const antes = ultimos.get(clave)
    if (antes && Date.now() - antes < ESPERA_MS) return
    ultimos.set(clave, Date.now())
  }
  const hora = horaAR()
  const slack = avisarSlack(avisoSlack({ hora, motivo: motivoLegible(motivo), mensajeId }))
  // Quién es y el link para escribirle (Lau, 30/12): el equipo lo contacta en el momento. Lo que escribió sigue sin viajar.
  const de = v ? await db.quienEs(v).catch(() => null) : null
  const porQue = `${motivoLegible(motivo)}${v ? ` (${de ?? `cuenta ${v.empresa_id}`}). Escribile: https://wa.me/${v.telefono.replace(/\D/g, '')}` : ''}`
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
  await slack
}

/** Sólo para pruebas: olvida los avisos recientes (el freno de 30 min es por instancia). */
export const olvidarAvisos = () => ultimos.clear()
