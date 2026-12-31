import { sql,type Vinculo } from './db.ts'
import {empresaEnPiloto} from '../_shared/wa/servicios.ts'
export const colaHabilitada = (empresaId?:string) => Deno.env.get('WA_QUEUE_ENABLED') === 'true' && (!empresaId || empresaEnPiloto(Deno.env.get('WA_PILOT_TENANTS'),empresaId))

/** La clave con la que la base despierta la cola: la crea la migración en el Vault y no sale de ahí. */
export async function claveDeColaValida(recibida: string | null): Promise<boolean> {
  if (!recibida || recibida.length < 32) return false
  const [r] = await sql<{ vale: boolean }[]>`select exists(select 1 from vault.decrypted_secrets where name='wa_queue_job_token' and decrypted_secret=${recibida}) as vale`
  return r?.vale === true
}

export async function tomarTrabajo(vinculoId: string): Promise<{ mensajeId: string; cuerpo: unknown; token: string } | null> {
  return await sql.begin(async tx => {
    await tx`select pg_advisory_xact_lock(hashtextextended(${vinculoId},712))`
    // Un proceso muerto puede haber escrito. No repetirlo automáticamente.
    await tx`update interno.wa_cola q set estado='revision' from wa_mensaje m where q.mensaje_id=m.id and q.vinculo_id=${vinculoId}
      and ((q.estado='procesando' and q.tomado_at<now()-interval '5 minutes') or (q.estado='pendiente' and m.created_at<now()-interval '23 hours'))`
    // Un mensaje en revisión ya no frena a los siguientes (TASK-077, 30/11): en el asistente escribir no guarda
    // (sólo el botón, atómico e idempotente) y en el recorrido anterior guardado y confirmación también son atómicos.
    // Bloquear dejaba muda la cuenta para siempre por un solo turno caído (26/11, «CPU Time exceeded»).
    const ocupados = await tx`select 1 from interno.wa_cola where vinculo_id=${vinculoId} and estado='procesando' limit 1`
    if (ocupados.length) return null
    const [job] = await tx<{ mensaje_id: string; cuerpo: unknown }[]>`
      select q.mensaje_id,m.cuerpo from interno.wa_cola q join wa_mensaje m on m.id=q.mensaje_id
      where q.vinculo_id=${vinculoId} and q.estado='pendiente' order by q.secuencia limit 1 for update of q`
    if (!job) return null
    const token = crypto.randomUUID()
    await tx`update interno.wa_cola set estado='procesando',token=${token},tomado_at=now() where mensaje_id=${job.mensaje_id}`
    return { mensajeId: job.mensaje_id, cuerpo: job.cuerpo, token }
  }) as { mensajeId: string; cuerpo: unknown; token: string } | null
}
export async function terminarTrabajo(mensajeId: string, token: string, revisar = false): Promise<void> {
  await sql`update interno.wa_cola set estado=${revisar ? 'revision' : 'completo'},terminado_at=now()
    where mensaje_id=${mensajeId} and token=${token} and estado='procesando'`
}
export type MensajeCaido = { mensajeId: string; tipo: string; texto: string | null; tomado: boolean; turnoAsistente: boolean; salida: string | null }
/** Los mensajes que quedaron en revisión sin aviso (proceso caído o sin tomar en 23 h). Los reclama una sola vez:
 * `terminado_at` marca que ya se avisó, así dos procesos no mandan la misma disculpa. */
export async function reclamarCaidos(vinculoId: string): Promise<MensajeCaido[]> {
  return await sql.begin(async tx => {
    await tx`select pg_advisory_xact_lock(hashtextextended(${vinculoId},712))`
    return await tx<MensajeCaido[]>`
      update interno.wa_cola q set terminado_at=now()
      from wa_mensaje m
      where q.mensaje_id=m.id and q.vinculo_id=${vinculoId} and q.estado='revision' and q.terminado_at is null
      returning q.mensaje_id as "mensajeId", m.tipo, m.cuerpo->'text'->>'body' as texto, q.tomado_at is not null as tomado,
        exists(select 1 from interno.wa_asistente_turno t where t.mensaje_id=q.mensaje_id) as "turnoAsistente",
        (select t.salida_estado from interno.wa_asistente_turno t where t.mensaje_id=q.mensaje_id) as salida`
  }) as MensajeCaido[]
}
/** Un turno del asistente que murió sin enviar respuesta: se cierra para que nunca se reenvíe a ciegas. */
export async function cerrarTurnoCaido(mensajeId: string): Promise<void> {
  await sql`update interno.wa_asistente_turno set estado='error',salida_estado='revision',updated_at=now(),
    respuesta=coalesce(respuesta,'{}'::jsonb)||'{"error":"proceso_caido"}'::jsonb
    where mensaje_id=${mensajeId} and estado='procesando'`
}
export const canalesConTrabajo = () => sql<Vinculo[]>`select v.id,v.telefono,v.user_id,v.empresa_id,v.pendiente,v.pendiente_at from wa_vinculo v
 where v.activo
 and exists(select 1 from interno.wa_cola q where q.vinculo_id=v.id and (q.estado='pendiente' or (q.estado='procesando' and q.tomado_at<now()-interval '5 minutes')))
 order by v.id limit 3`
