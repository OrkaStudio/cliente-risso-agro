// Avisos diarios por WhatsApp (10/12): pagos y cobros que vencen mañana, tareas que vencen hoy. Lo llama pg_cron cada
// 10 minutos de 7 a 10 (Argentina) con un token propio; cada persona recibe lo suyo a la hora que eligió, una vez por
// día y tipo. No acepta destinatarios, fechas ni horas por el body.
import { enHorarioDeAvisos, FORMA } from '../_shared/wa/avisos-diarios.ts'
import { secretoValido } from '../_shared/wa/servicios.ts'
import { enLaCuenta } from '../_shared/wa/cuentas.ts'
import * as meta from '../wa-webhook/meta.ts'
import * as db from '../wa-webhook/db.ts'
import { enVentana } from '../wa-webhook/avisos.ts'
import { correrAvisos, type Envio } from './servicio.ts'

const PLANTILLAS = { pago: 'WA_PLANTILLA_PAGO', cobro: 'WA_PLANTILLA_COBRO', recordatorio: 'WA_PLANTILLA_RECORDATORIO' } as const

function envioReal(): Envio {
  const aprobadas = new Map<string, Promise<string | null>>()
  const registrar = (v: db.Vinculo, r: { wamid: string; cuerpo: Record<string, unknown> }) =>
    db.guardarSaliente({ ...r, telefono: v.telefono, vinculo: v }).catch(() => console.error('wa-avisos: registro técnico pendiente'))
  return {
    enVentana: (v) => enVentana(v.telefono),
    enviarTexto: async (v, a) => {
      let wamid = ''
      for (const parte of meta.prepararMensajes(enLaCuenta(a.mensaje, v.cuenta))) {
        const r = await meta.enviar(v.telefono, parte)
        wamid = r.wamid
        await registrar(v, r)
      }
      return wamid
    },
    enviarPlantilla: async (v, nombre, a) => {
      const r = await meta.enviarPlantilla(v.telefono, nombre, a.variables, a.botones, a.encabezado)
      await registrar(v, r)
      return r.wamid
    },
    // Una consulta a Meta por plantilla y corrida. Si no está aprobada o tiene otra forma, no se manda nada con ella.
    plantilla: (cual) => {
      if (!aprobadas.has(cual)) aprobadas.set(cual, (async () => {
        const nombre = Deno.env.get(PLANTILLAS[cual])?.trim()
        if (!nombre) return null
        const ok = await meta.plantillaAprobada(nombre, FORMA[cual]).catch((e) => (console.error('wa-avisos plantilla', cual, e instanceof Error ? e.message : e), false))
        if (!ok) console.warn('wa-avisos: plantilla no aprobada o con otra forma', JSON.stringify({ cual, nombre, forma: FORMA[cual] }))
        return ok ? nombre : null
      })())
      return aprobadas.get(cual)!
    },
  }
}

Deno.serve(async (req) => {
  if (req.method !== 'POST') return new Response('method not allowed', { status: 405 })
  const recibido = req.headers.get('authorization')?.replace(/^Bearer /, '') ?? null
  if (!secretoValido(Deno.env.get('WA_AVISOS_JOB_TOKEN'), recibido)) return new Response('forbidden', { status: 401 })
  if (Deno.env.get('WA_AVISOS_DIARIOS_ENABLED') !== 'true') return Response.json({ status: 'desactivado' })
  const ahora = new Date()
  if (!enHorarioDeAvisos(ahora)) return Response.json({ status: 'fuera_de_horario', timezone: 'America/Argentina/Buenos_Aires' })
  // Sólo las cuentas habilitadas (empieza por Orka Pruebas, decisión 6). Sin lista, nadie.
  const empresas = (Deno.env.get('WA_AVISOS_DIARIOS_EMPRESAS') ?? '').split(',').map((s) => s.trim())
    .filter((s) => /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(s))
  if (!empresas.length) return Response.json({ status: 'sin_cuentas' })
  try {
    const results = await correrAvisos(ahora, empresas, envioReal())
    return Response.json({ status: 'ok', results })
  } catch (e) {
    console.error('wa-avisos: corrida fallida; revisar estados internos', e instanceof Error ? e.message : e)
    return Response.json({ error: 'avisos no completados' }, { status: 500 })
  }
})
