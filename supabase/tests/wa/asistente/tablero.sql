-- Tablero de turnos reales del asistente (TASK-077). Sólo lectura.
-- Correr en el editor SQL de Supabase o con el MCP. Cada bloque es una consulta independiente.

-- 1. Por cuenta y semana: volumen, velocidad, costo y calidad de cierre.
select e.nombre as cuenta,
  date_trunc('week', t.created_at)::date as semana,
  count(*) as turnos,
  count(*) filter (where t.estado = 'error') as errores,
  count(*) filter (where t.estado = 'procesando' and t.created_at < now() - interval '5 minutes') as colgados,
  round((percentile_cont(0.5) within group (order by extract(epoch from t.updated_at - t.created_at)))::numeric, 1) as seg_p50,
  round((percentile_cont(0.9) within group (order by extract(epoch from t.updated_at - t.created_at)))::numeric, 1) as seg_p90,
  round(avg(jsonb_array_length(t.pasos))::numeric, 1) as rondas_prom,
  round(avg((select sum((p->'uso'->>'entrada')::int) from jsonb_array_elements(t.pasos) p))::numeric) as tokens_entrada_prom,
  count(*) filter (where exists (select 1 from jsonb_array_elements(t.pasos) p where p ? 'cierre')) as rehechas,
  round(avg(length(t.respuesta->'mensaje'->>'texto'))::numeric) as largo_prom,
  count(*) filter (where t.respuesta->'mensaje'->>'texto' ~ '\*\*') as con_markdown
from interno.wa_asistente_turno t
join public.empresa e on e.id = t.empresa_id
group by 1, 2
order by 2 desc, 1;

-- 2. Propuestas: cuántas se confirman, descartan o quedan colgadas.
select e.nombre as cuenta, p.seccion, p.estado, count(*) as propuestas,
  count(*) filter (where p.estado in ('propuesta', 'incompleta') and p.created_at < now() - interval '2 days') as viejas_sin_resolver
from interno.wa_asistente_propuesta p
join public.empresa e on e.id = p.empresa_id
group by 1, 2, 3
order by 1, 2, 3;

-- 3. Señales de que la persona no entendió o se trabó (para leer a mano).
select to_char(t.created_at at time zone 'America/Argentina/Buenos_Aires', 'DD/MM HH24:MI') as hora,
  e.nombre as cuenta, left(t.texto, 160) as dijo
from interno.wa_asistente_turno t
join public.empresa e on e.id = t.empresa_id
where t.texto ~* '(no (veo|entiendo|entendí|me (llegó|aparece))|qué pasó|que paso|no anda|otra vez|ya te dije|\?\?)'
order by t.created_at desc
limit 50;

-- 4. ALARMA: números bloqueados. Un mensaje en «revisión» frena todos los siguientes de ese número.
select v.telefono, e.nombre as cuenta,
  count(*) filter (where q.estado = 'revision') as en_revision,
  count(*) filter (where q.estado = 'pendiente') as esperando,
  min(m.created_at) filter (where q.estado = 'revision') as bloqueado_desde
from interno.wa_cola q
join public.wa_vinculo v on v.id = q.vinculo_id
join public.empresa e on e.id = v.empresa_id
join public.wa_mensaje m on m.id = q.mensaje_id
where q.estado <> 'completo'
group by 1, 2
having count(*) filter (where q.estado = 'revision') > 0;
