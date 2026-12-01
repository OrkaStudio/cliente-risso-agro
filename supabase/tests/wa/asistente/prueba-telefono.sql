-- Prueba desde el teléfono (TASK-077): cada mensaje con su tiempo exacto, sin cronometrar a mano.
-- Cambiar el teléfono y la hora de inicio en `parametros`. Sólo lectura.
--   espera_s      : desde que la persona mandó el mensaje (hora de WhatsApp) hasta que salió la primera respuesta.
--   ultima_s      : hasta que salió la última parte (imágenes, archivos).
--   llego_s       : hasta el último estado que confirmó WhatsApp (entregado o leído; si ya lo leyó, es la hora de lectura).
--   proceso_s     : lo que tardó el servidor en el turno del asistente (sin la red ni la cola).
with parametros as (
  select '5492244429015'::text as telefono, timestamptz '2026-11-30 19:39:00+00' as desde
),
mensajes as (
  select m.*, lead(m.created_at) over (order by m.created_at) as siguiente
  from public.wa_mensaje m
  join public.wa_vinculo v on v.id = m.vinculo_id
  where v.telefono = (select telefono from parametros) and m.created_at >= (select desde from parametros)
),
entrantes as (
  select e.id, e.tipo, e.created_at,
    to_timestamp((e.cuerpo->>'timestamp')::bigint) as enviado,
    coalesce(e.cuerpo->'text'->>'body', e.cuerpo->'interactive'->'button_reply'->>'title', e.cuerpo->'interactive'->'list_reply'->>'title',
      case e.tipo when 'audio' then '(audio)' when 'image' then '(foto)' when 'document' then '(archivo)' when 'location' then '(ubicación)' else e.tipo end) as dijo,
    (select min(x.created_at) from mensajes x where x.direccion = 'entrante' and x.created_at > e.created_at) as proximo
  from mensajes e where e.direccion = 'entrante'
)
select
  row_number() over (order by e.created_at) as n,
  to_char(e.enviado at time zone 'America/Argentina/Buenos_Aires', 'HH24:MI:SS') as hora,
  left(e.dijo, 60) as dijo,
  round(extract(epoch from min(s.created_at) - e.enviado)::numeric, 1) as espera_s,
  round(extract(epoch from max(s.created_at) - e.enviado)::numeric, 1) as ultima_s,
  round(extract(epoch from max(s.estado_at) - e.enviado)::numeric, 1) as llego_s,
  round(extract(epoch from t.updated_at - t.created_at)::numeric, 1) as proceso_s,
  count(s.id) filter (where s.tipo = 'image') as imagenes,
  bool_or(s.tipo = 'interactive') as con_botones,
  jsonb_array_length(t.pasos) as rondas,
  (select sum((p->'uso'->>'entrada')::int) from jsonb_array_elements(t.pasos) p) as tokens_entrada,
  (select sum((p->'uso'->>'salida')::int) from jsonb_array_elements(t.pasos) p) as tokens_salida,
  (select count(*) from jsonb_array_elements(t.pasos) p where p ? 'cierre') as rehechas,
  (select string_agg(l->>'herramienta', ', ') from jsonb_array_elements(t.pasos) p, jsonb_array_elements(coalesce(p->'llamadas', '[]')) l) as herramientas,
  t.estado as turno,
  left(string_agg(coalesce(s.cuerpo->'text'->>'body', s.cuerpo->'interactive'->'body'->>'text', s.cuerpo->'image'->>'caption'), ' ⏎ ' order by s.created_at), 400) as respondio
from entrantes e
left join mensajes s on s.direccion = 'saliente' and s.created_at > e.created_at and (e.proximo is null or s.created_at < e.proximo)
left join interno.wa_asistente_turno t on t.mensaje_id = e.id
group by e.id, e.created_at, e.enviado, e.dijo, t.mensaje_id, t.updated_at, t.created_at, t.pasos, t.estado
order by e.created_at;
