// Edge function: wa-comprobantes (TASK-083, 23/12)
//
// Manda al equipo los comprobantes del plan que esperan revisión y al dueño cómo salió; también
// al equipo, la plata que hay que mirar o devolver. Lo llama pg_cron
// (propuesta: cada minuto) con su token. Lo que contestan entra por wa-webhook. Cada mensaje sale una vez.
//
// Secretos: WA_COMPROBANTES_JOB_TOKEN, WA_EQUIPO_PAGOS y las plantillas para pasadas las 24 horas
// (WA_PLANTILLA_COMPROBANTE_EQUIPO, WA_PLANTILLA_TRANSFERENCIA_OK, WA_PLANTILLA_TRANSFERENCIA_REVISAR).
import { secretoValido } from '../_shared/wa/servicios.ts'
import { avisarAlEquipo, avisarARevisar, avisarResultados } from '../wa-webhook/comprobantes.ts'

Deno.serve(async (req) => {
  if (req.method !== 'POST') return new Response('method not allowed', { status: 405 })
  const recibido = req.headers.get('authorization')?.replace(/^Bearer /, '') ?? null
  if (!secretoValido(Deno.env.get('WA_COMPROBANTES_JOB_TOKEN'), recibido)) return new Response('forbidden', { status: 401 })
  try {
    return Response.json({ status: 'ok', equipo: await avisarAlEquipo(), resultados: await avisarResultados(), aRevisar: await avisarARevisar() })
  } catch (e) {
    console.error('wa-comprobantes: corrida fallida', e instanceof Error ? e.message : e)
    return Response.json({ error: 'comprobantes no completados' }, { status: 500 })
  }
})
