// Edge function: wa-avisos-cobro (COB-09, TRO-102; 14/12)
//
// Avisos por WhatsApp al dueño: fin de la prueba (días 23, 28 y 30), cobro
// rechazado, último día antes de que se pause, y el aviso de lanzamiento a las
// cuentas de antes. Lo llama pg_cron (propuesta: cada hora de 9 a 20) con su
// token. Cada aviso sale una sola vez (interno.aviso_cobro_enviado).
//
// Dentro de las 24 h de su último mensaje va como texto; fuera, hace falta la
// plantilla aprobada por Meta. Sin plantilla aprobada no se manda y queda
// anotado como 'sin_plantilla' para volver a intentar en la corrida siguiente.
//
// Secretos: WA_AVISOS_COBRO_JOB_TOKEN, WA_AVISOS_COBRO_ENABLED=true y los nombres
// de las plantillas (WA_PLANTILLA_COBRO_FIN_PRUEBA, _RECHAZADO, _LANZAMIENTO).

import { secretoValido } from '../_shared/wa/servicios.ts'
import { armarAviso, PLANTILLA, type TipoAvisoCobro } from '../_shared/cobro/avisos.ts'
import * as meta from '../wa-webhook/meta.ts'
import * as db from '../wa-webhook/db.ts'
import { enVentana } from '../wa-webhook/avisos.ts'

const sql = db.sql

type Pendiente = {
  empresa_id: string; empresa: string; vinculo_id: string; telefono: string; user_id: string; nombre: string | null
  tipo: TipoAvisoCobro; clave: string; vence: string; precio: string
}

async function plantillaLista(cual: keyof typeof PLANTILLA, cache: Map<string, Promise<string | null>>): Promise<string | null> {
  if (!cache.has(cual)) cache.set(cual, (async () => {
    const nombre = Deno.env.get(PLANTILLA[cual].env)?.trim()
    if (!nombre) return null
    const ok = await meta.plantillaAprobada(nombre, { cuerpo: PLANTILLA[cual].variables, encabezado: 0, botones: 0 }).catch(() => false)
    return ok ? nombre : null
  })())
  return cache.get(cual)!
}

Deno.serve(async (req) => {
  if (req.method !== 'POST') return new Response('method not allowed', { status: 405 })
  const recibido = req.headers.get('authorization')?.replace(/^Bearer /, '') ?? null
  if (!secretoValido(Deno.env.get('WA_AVISOS_COBRO_JOB_TOKEN'), recibido)) return new Response('forbidden', { status: 401 })
  if (Deno.env.get('WA_AVISOS_COBRO_ENABLED') !== 'true') return Response.json({ status: 'desactivado' })

  const hoy = new Date()
  const plantillas = new Map<string, Promise<string | null>>()
  const resultados: { empresa_id: string; tipo: string; resultado: string }[] = []
  try {
    for (const p of await sql<Pendiente[]>`select * from interno.avisos_de_cobro_pendientes()`) {
      const aviso = armarAviso({ tipo: p.tipo, nombre: p.nombre, empresa: p.empresa, vence: p.vence, precio: Number(p.precio), hoy })
      const v: db.Vinculo = { id: p.vinculo_id, telefono: p.telefono, user_id: p.user_id, empresa_id: p.empresa_id, pendiente: null, pendiente_at: null }
      let resultado: string
      try {
        if (await enVentana(p.telefono)) {
          const r = await meta.enviar(p.telefono, { texto: aviso.texto })
          await db.guardarSaliente({ ...r, telefono: p.telefono, vinculo: v }).catch(() => {})
          resultado = 'enviado_texto'
        } else {
          const nombre = await plantillaLista(aviso.plantilla, plantillas)
          if (!nombre) {
            resultados.push({ empresa_id: p.empresa_id, tipo: p.tipo, resultado: 'sin_plantilla' })
            continue // No se marca: se reintenta cuando la plantilla esté aprobada.
          }
          const r = await meta.enviarPlantilla(p.telefono, nombre, aviso.variables)
          await db.guardarSaliente({ ...r, telefono: p.telefono, vinculo: v }).catch(() => {})
          resultado = 'enviado_plantilla'
        }
      } catch (e) {
        console.error('wa-avisos-cobro: no salió', p.tipo, e instanceof Error ? e.message : e)
        resultados.push({ empresa_id: p.empresa_id, tipo: p.tipo, resultado: 'error' })
        continue
      }
      await sql`select interno.marcar_aviso_de_cobro(${p.empresa_id}::uuid, ${p.tipo}, ${p.clave}::date, ${p.vinculo_id}::uuid, ${resultado})`
      resultados.push({ empresa_id: p.empresa_id, tipo: p.tipo, resultado })
    }
    return Response.json({ status: 'ok', resultados })
  } catch (e) {
    console.error('wa-avisos-cobro: corrida fallida', e instanceof Error ? e.message : e)
    return Response.json({ error: 'avisos no completados' }, { status: 500 })
  }
})
