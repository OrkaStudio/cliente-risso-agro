// La vista previa del link de invitación (Lau, 05/12, muestra C): WhatsApp lee el HTML del link y muestra su título.
// La app es estática y su título es genérico; acá se sirve la misma página con el título de ESTA invitación
// («Lautaro te sumó a Orka Pruebas»). La lectura es la misma que hace la pantalla sin sesión (invitacion_por_token).
// Si algo falla, devuelve la página tal cual: el link nunca deja de abrir.
import { conVistaPrevia } from '../src/features/acceso/invitacion-textos.js'

declare const process: { env: Record<string, string | undefined> }

export const config = { runtime: 'edge' }

async function invitacion(token: string): Promise<{ invita: string; empresa: string } | null> {
  const url = process.env.VITE_SUPABASE_URL, clave = process.env.VITE_SUPABASE_PUBLISHABLE_KEY
  if (!url || !clave || !/^[0-9a-f]{16,64}$/i.test(token)) return null
  try {
    const r = await fetch(`${url}/rest/v1/rpc/invitacion_por_token`, {
      method: 'POST', headers: { apikey: clave, Authorization: `Bearer ${clave}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ p_token: token }), signal: AbortSignal.timeout(2500),
    })
    if (!r.ok) return null
    const [f] = (await r.json()) as { invita?: string; empresa?: string; vencida?: boolean; usada?: boolean }[]
    return f?.invita && f.empresa && !f.vencida && !f.usada ? { invita: f.invita, empresa: f.empresa } : null
  } catch {
    return null
  }
}

export default async function handler(req: Request): Promise<Response> {
  const u = new URL(req.url)
  const token = u.searchParams.get('token') ?? ''
  const pagina = await fetch(`${u.origin}/index.html`).then((r) => r.text())
  const inv = await invitacion(token)
  return new Response(conVistaPrevia(pagina, inv, `${u.origin}/invitacion/${token}`), {
    headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'public, max-age=0, must-revalidate' },
  })
}
