// Lecturas y turnos de los avisos diarios. Lo que es del productor (pagos, cobros, tareas, su nombre) se lee como la
// persona (db.comoUsuario: RLS de su cuenta); lo interno (turnos, «Avisame mañana»), con el rol del servidor.
import { sql, comoUsuario, type Vinculo } from '../wa-webhook/db.ts'
import type { Niveles } from '../_shared/wa/permisos.ts'
import { movimientoDe, type FilaPreferencia, type TareaAviso, type TipoEnvio, type Vencimiento } from '../_shared/wa/avisos-diarios.ts'

export type Candidato = { vinculo: Vinculo; rol: string | null; niveles: Niveles | undefined; preferencias: FilaPreferencia[] }

/** Cada número vinculado y activo del piloto (interno.aviso_piloto), por cada cuenta habilitada donde la persona está, con sus preferencias guardadas. */
export async function candidatos(empresas: string[]): Promise<Candidato[]> {
  if (!empresas.length) return []
  const filas = await sql<{ id: string; telefono: string; user_id: string; empresa_id: string; cuenta: string; varias: boolean; rol: string | null
    niveles: Niveles | undefined; preferencias: FilaPreferencia[] }[]>`
    select v.id, v.telefono, v.user_id, m.empresa_id, e.nombre as cuenta, m.rol, m.niveles,
      (select count(*) from public.miembro_empresa x where x.user_id = v.user_id) > 1 as varias,
      coalesce((select jsonb_agg(jsonb_build_object('tipo', p.tipo, 'activo', p.activo, 'hora', p.hora)) from public.aviso_preferencia p
        where p.user_id = v.user_id and p.empresa_id = m.empresa_id), '[]'::jsonb) as preferencias
    from public.wa_vinculo v
    join public.miembro_empresa m on m.user_id = v.user_id
    join public.empresa e on e.id = m.empresa_id
    where v.activo and m.empresa_id = any(${empresas}::uuid[])
      and interno.estado_de_cuenta(m.empresa_id) <> 'pausada'
      and exists (select 1 from interno.aviso_piloto ap where ap.user_id = v.user_id)
    order by v.id, m.empresa_id`
  return filas.map((f) => ({
    vinculo: { id: f.id, telefono: f.telefono, user_id: f.user_id, empresa_id: f.empresa_id, pendiente: null, pendiente_at: null, varias: f.varias, cuenta: f.varias ? f.cuenta : null },
    rol: f.rol, niveles: f.niveles ?? undefined, preferencias: f.preferencias,
  }))
}

/**
 * Lo pendiente de ese tipo que vence `fecha`, como la persona. Para `*_hoy`, sólo lo que esta persona pidió que le
 * recuerde hoy («Avisame mañana»).
 */
export async function vencimientos(v: Vinculo, tipo: Exclude<TipoEnvio, 'tareas'>, fecha: string): Promise<Vencimiento[]> {
  let solo: string[] | null = null
  if (tipo.endsWith('_hoy')) {
    solo = (await sql<{ movimiento_id: string }[]>`select movimiento_id from interno.wa_aviso_pospuesto
      where user_id = ${v.user_id} and empresa_id = ${v.empresa_id} and fecha = ${fecha}`).map((r) => r.movimiento_id)
    if (!solo.length) return []
  }
  return await comoUsuario(v, (tx) => tx<Vencimiento[]>`select m.id, m.monto::float8 as monto, m.contraparte, m.descripcion, c.nombre as categoria,
      m.fecha_vencimiento::text as fecha
    from movimiento_financiero m left join categoria_movimiento c on c.id = m.categoria_id
    where m.empresa_id = ${v.empresa_id} and m.tipo = ${movimientoDe(tipo)} and m.estado = 'pendiente' and m.fecha_vencimiento = ${fecha}
      ${solo ? tx`and m.id = any(${solo}::uuid[])` : tx``}
    order by m.monto desc, m.id`)
}

/** Las tareas abiertas que vencen hoy y son de esta persona. */
export async function tareas(v: Vinculo, hoy: string): Promise<TareaAviso[]> {
  return await comoUsuario(v, (tx) => tx<TareaAviso[]>`select t.id, t.descripcion, c.nombre as campo, p.nombre as potrero
    from campo_tarea t join campo c on c.id = t.campo_id left join potrero p on p.id = t.potrero_id
    where t.empresa_id = ${v.empresa_id} and t.responsable_id = ${v.user_id} and t.estado in ('pendiente', 'aceptada') and t.vence = ${hoy}
    order by t.created_at, t.id`)
}

/** El nombre de pila, como lo ve la cuenta («Alguien» no cuenta). */
export async function nombre(v: Vinculo): Promise<string> {
  try {
    const [r] = await comoUsuario(v, (tx) => tx<{ nombre: string }[]>`select nombre from nombres_de_empresa() where user_id = ${v.user_id}`)
    const n = r?.nombre?.trim().split(/\s+/)[0]
    return n && n !== 'Alguien' ? n : ''
  } catch { return '' }
}

const vigente = (v: Vinculo) => sql`exists(select 1 from public.wa_vinculo x join public.miembro_empresa m on m.user_id = x.user_id and m.empresa_id = ${v.empresa_id}
  where x.id = ${v.id} and x.user_id = ${v.user_id} and x.activo)`

/**
 * El turno del día: uno por persona, cuenta, tipo y fecha. Sólo se retoma una preparación fallida (hasta 3 intentos)
 * o trabada más de 10 minutos; lo enviado, lo que se está enviando o lo incierto no se repite.
 */
export async function reclamar(v: Vinculo, tipo: TipoEnvio, fecha: string, objetos: string[]): Promise<{ id: string; lease: string } | null> {
  const rows = await sql<{ id: string; lease: string }[]>`insert into interno.wa_aviso_envio (vinculo_id, empresa_id, user_id, tipo, fecha, objetos, estado)
    select ${v.id}, ${v.empresa_id}, ${v.user_id}, ${tipo}, ${fecha}, ${objetos}::uuid[], 'preparando' where ${vigente(v)}
    on conflict on constraint wa_aviso_envio_uno_por_dia do update set estado = 'preparando', intentos = wa_aviso_envio.intentos + 1,
      lease = gen_random_uuid(), error = null, objetos = excluded.objetos, actualizado_at = now()
    where wa_aviso_envio.user_id = excluded.user_id and wa_aviso_envio.intentos < 3 and (wa_aviso_envio.estado = 'error_preparacion'
      or wa_aviso_envio.estado = 'preparando' and wa_aviso_envio.actualizado_at < now() - interval '10 minutes')
    returning id, lease`
  return rows[0] ?? null
}

/** Pasa a «enviando» sólo con el turno vigente y la persona todavía vinculada y en la cuenta. */
export async function marcarEnviando(v: Vinculo, id: string, lease: string): Promise<boolean> {
  const rows = await sql`update interno.wa_aviso_envio set estado = 'enviando', actualizado_at = now()
    where id = ${id} and lease = ${lease} and estado = 'preparando' and ${vigente(v)} returning id`
  return rows.length === 1
}

export async function estado(id: string, lease: string, estado: string, d: { wamid?: string | null; como?: string | null; error?: string | null } = {}): Promise<void> {
  await sql`update interno.wa_aviso_envio set estado = ${estado}, wamid = coalesce(${d.wamid ?? null}, wamid), como = coalesce(${d.como ?? null}, como),
    error = ${d.error ?? null}, actualizado_at = now() where id = ${id} and lease = ${lease}`
}
