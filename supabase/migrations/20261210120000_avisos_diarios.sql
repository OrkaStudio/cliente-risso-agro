-- Avisos diarios por WhatsApp (spec del cerebro clientes/risso-agro/especificaciones/2026-12-07-avisos-pagos-recordatorios-invitacion,
-- decisiones del 09/12): pagos y cobros que vencen mañana (util_pago_v1 / util_cobro_v1) y tareas que vencen hoy
-- (util_recordatorio_v1). Cada persona elige en la app qué avisos recibe y a qué hora (7 a 10, Argentina).
--
-- Aditiva: tablas nuevas, una vista interna, una función de lectura y un permiso de columna. No cambia filas existentes
-- salvo copiar a la tabla nueva las suscripciones al resumen semanal que ya estaban activadas por el bot.
-- El cron NO va acá: se instala aparte (supabase/tests/wa/avisos/cron.sql) después de publicar la función y el token.
--
-- Las secciones marcadas «-- §» las aplica por separado el banco del resumen semanal (tests/wa/weekly/run.py).

-- § preferencias ────────────────────────────────────────────────────────────────────────────────────────────────────
-- Una fila por persona, cuenta y tipo de aviso. Sin fila vale el valor por defecto (aviso_preferencias_de):
-- pagos, cobros, tareas y urgente prendidos; repite y resumen apagados; hora 9.
--   · pagos / cobros: lo que vence mañana (dueños y Plata «Anota»).
--   · tareas: lo que vence hoy, a la persona responsable.
--   · urgente: la novedad urgente que carga otro (util_aviso_carga_v1, en el momento; no usa la hora).
--   · repite: reservado para repetir un aviso no atendido (todavía sin envío).
--   · resumen: el resumen semanal de los lunes 09:00 (no usa la hora).
create table public.aviso_preferencia (
  user_id uuid not null references auth.users(id) on delete cascade,
  empresa_id uuid not null references public.empresa(id) on delete cascade,
  tipo text not null check (tipo in ('pagos', 'cobros', 'tareas', 'urgente', 'repite', 'resumen')),
  activo boolean not null,
  hora smallint not null default 9 check (hora between 7 and 10),
  updated_at timestamptz not null default now(),
  primary key (user_id, empresa_id, tipo)
);

create or replace function public._aviso_preferencia_tocada() returns trigger
language plpgsql set search_path = '' as $$
begin
  new.updated_at := now();
  return new;
end $$;
create trigger aviso_preferencia_tocada before update on public.aviso_preferencia
  for each row execute function public._aviso_preferencia_tocada();

-- Cada uno lee y cambia sólo lo suyo, en las cuentas donde está (la cuenta pedida, como el resto de la app).
alter table public.aviso_preferencia enable row level security;
create policy aviso_preferencia_propia on public.aviso_preferencia for all to authenticated
  using (user_id = (select auth.uid()) and empresa_id in (select public.auth_empresa_ids()))
  with check (user_id = (select auth.uid()) and empresa_id in (select public.auth_empresa_ids()));
revoke all on public.aviso_preferencia from public, anon, authenticated;
grant select, insert, update, delete on public.aviso_preferencia to authenticated;
grant select, insert, update on public.aviso_preferencia to service_role;

-- Lo que vale para quien pregunta en esa cuenta, con los valores por defecto donde no eligió nada.
-- `elegida` dice si hay fila (la app puede mostrar «por defecto»).
create or replace function public.aviso_preferencias_de(p_empresa uuid)
returns table (tipo text, activo boolean, hora smallint, elegida boolean)
language sql stable security invoker set search_path = '' as $$
  select t.tipo, coalesce(p.activo, t.por_defecto), coalesce(p.hora, 9::smallint), p.tipo is not null
  from (values ('pagos', true, 1), ('cobros', true, 2), ('tareas', true, 3), ('urgente', true, 4), ('repite', false, 5), ('resumen', false, 6))
    as t(tipo, por_defecto, orden)
  left join public.aviso_preferencia p on p.tipo = t.tipo and p.empresa_id = p_empresa and p.user_id = (select auth.uid())
  where p_empresa in (select public.auth_empresa_ids())
  order by t.orden
$$;
revoke all on function public.aviso_preferencias_de(uuid) from public, anon;
grant execute on function public.aviso_preferencias_de(uuid) to authenticated;

-- Piloto (Lau, 10/12: «por el momento sólo lo vamos a habilitar para mí y para Fran»): quiénes ven la elección de
-- avisos en la app y reciben los avisos diarios. Se carga a mano en producción (no va en el repo, que es público).
create table interno.aviso_piloto (
  user_id uuid primary key references auth.users(id) on delete cascade,
  created_at timestamptz not null default now()
);
revoke all on interno.aviso_piloto from public, anon, authenticated;
grant select on interno.aviso_piloto to service_role;

create or replace function public.avisos_habilitados()
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from interno.aviso_piloto where user_id = (select auth.uid()))
$$;
revoke all on function public.avisos_habilitados() from public, anon;
grant execute on function public.avisos_habilitados() to authenticated;

-- § envios ──────────────────────────────────────────────────────────────────────────────────────────────────────────
-- Turno de cada aviso diario: uno por persona (vínculo), cuenta, tipo y día. Igual que interno.wa_resumen_envio:
-- preparando → enviando → enviado; si falla antes de Meta, error_preparacion (hasta 3 intentos); si falla durante el
-- envío, incierto (no se repite solo); una preparación trabada más de 10 minutos se puede retomar con otro lease.
-- `objetos`: los movimientos o tareas que lleva el mensaje (para «Ya está» con varios). `como`: texto, plantilla.
create table interno.wa_aviso_envio (
  id uuid primary key default gen_random_uuid(),
  vinculo_id uuid not null references public.wa_vinculo(id) on delete cascade,
  empresa_id uuid not null references public.empresa(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  tipo text not null check (tipo in ('pagos', 'cobros', 'tareas', 'pagos_hoy', 'cobros_hoy')),
  fecha date not null,
  objetos uuid[] not null default '{}',
  estado text not null check (estado in ('preparando', 'enviando', 'enviado', 'error_preparacion', 'incierto', 'cancelado')),
  intentos integer not null default 1 check (intentos between 1 and 3),
  lease uuid not null default gen_random_uuid(),
  como text check (como in ('texto', 'plantilla')),
  wamid text,
  error text,
  creado_at timestamptz not null default now(),
  actualizado_at timestamptz not null default now(),
  constraint wa_aviso_envio_uno_por_dia unique (vinculo_id, empresa_id, tipo, fecha)
);

-- «Avisame mañana» de un pago o cobro: vuelve a avisar el día del vencimiento, una sola vez (PK sin fecha).
create table interno.wa_aviso_pospuesto (
  user_id uuid not null references auth.users(id) on delete cascade,
  empresa_id uuid not null references public.empresa(id) on delete cascade,
  movimiento_id uuid not null,
  fecha date not null,
  creado_at timestamptz not null default now(),
  primary key (user_id, empresa_id, movimiento_id)
);
create index wa_aviso_pospuesto_fecha on interno.wa_aviso_pospuesto (empresa_id, fecha);

alter table interno.wa_aviso_envio enable row level security;
alter table interno.wa_aviso_pospuesto enable row level security;
revoke all on interno.wa_aviso_envio, interno.wa_aviso_pospuesto from public, anon, authenticated;
grant select, insert, update on interno.wa_aviso_envio, interno.wa_aviso_pospuesto to service_role;

-- § resumen ─────────────────────────────────────────────────────────────────────────────────────────────────────────
-- El resumen semanal tiene dos puertas: el comando del bot («activar resumen semanal», interno.wa_resumen_config, por
-- vínculo) y ahora la preferencia de la app ('resumen', por persona). Vale la última que se tocó: el bot escribe las
-- dos, la app sólo la preferencia (más nueva). Las suscripciones de antes se copian a la preferencia para que la app
-- muestre lo que ya está activo.
insert into public.aviso_preferencia (user_id, empresa_id, tipo, activo, updated_at)
select distinct on (v.user_id, c.empresa_id) v.user_id, c.empresa_id, 'resumen', c.activo, c.actualizado_at
from interno.wa_resumen_config c join public.wa_vinculo v on v.id = c.vinculo_id
order by v.user_id, c.empresa_id, c.actualizado_at desc
on conflict do nothing;

create or replace view interno.wa_resumen_suscripcion as
select distinct on (vinculo_id, empresa_id) vinculo_id, empresa_id, activo
from (
  select c.vinculo_id, c.empresa_id, c.activo, c.actualizado_at as cuando from interno.wa_resumen_config c
  union all
  select v.id, p.empresa_id, p.activo, p.updated_at from public.aviso_preferencia p
    join public.wa_vinculo v on v.user_id = p.user_id
    where p.tipo = 'resumen'
) s
order by vinculo_id, empresa_id, cuando desc;
revoke all on interno.wa_resumen_suscripcion from public, anon, authenticated;
grant select on interno.wa_resumen_suscripcion to service_role;

-- § tareas ──────────────────────────────────────────────────────────────────────────────────────────────────────────
-- «Recordámelo mañana» corre el vencimiento de una tarea abierta un día, como la persona (RLS de UPDATE: carga en
-- Campos o la persona responsable). La regla de estados (wa_piloto_integridad) suma ese paso: mismo estado abierto,
-- vencimiento sólo hacia adelante, versión +1. Cualquier otra transición mantiene el vencimiento.
grant update (vence) on public.campo_tarea to authenticated;

-- La misma función de 20261209120000_tareas_del_asistente; sólo cambia la rama de campo_tarea.
create or replace function public.wa_piloto_integridad() returns trigger language plpgsql security definer
set search_path=public,pg_temp as $$
declare obs jsonb;
begin
  if tg_op='UPDATE' and (new.empresa_id<>old.empresa_id or new.campo_id<>old.campo_id) then
    raise exception 'No se puede cambiar la pertenencia del registro' using errcode='23514';
  end if;
  if not exists(select 1 from campo where id=new.campo_id and empresa_id=new.empresa_id) then
    raise exception 'Campo ajeno a la empresa' using errcode='23514';
  end if;
  if tg_table_name in ('campo_incidencia','campo_tarea') then
    if new.potrero_id is not null and not exists(select 1 from potrero where id=new.potrero_id and campo_id=new.campo_id and empresa_id=new.empresa_id) then
      raise exception 'Potrero ajeno al campo' using errcode='23514';
    end if;
  end if;
  if tg_table_name='campo_incidencia' then
    if tg_op='UPDATE' and (old.estado<>'abierta' or new.estado<>'resuelta' or new.resuelta_por<>auth.uid() or new.version<>old.version+1) then
      raise exception 'Transición de incidencia inválida' using errcode='23514';
    end if;
    if new.infraestructura_id is not null and not exists(select 1 from infraestructura where id=new.infraestructura_id and campo_id=new.campo_id and empresa_id=new.empresa_id) then
      raise exception 'Equipo ajeno al campo' using errcode='23514';
    end if;
  elsif tg_table_name='campo_tarea' then
    if tg_op='INSERT' and new.estado='anulada' then
      raise exception 'Una tarea no se crea anulada' using errcode='23514';
    end if;
    if tg_op='UPDATE' and (new.version<>old.version+1 or not (
      -- Posponer (10/12): sigue abierta en el mismo estado y vence más adelante.
      (old.estado in ('pendiente','aceptada') and new.estado=old.estado and new.vence>old.vence)
      or (new.vence=old.vence and (
        -- Aceptar: la persona responsable, desde pendiente.
        (old.estado='pendiente' and new.estado='aceptada' and old.responsable_id=auth.uid())
        -- Completar: desde pendiente o aceptada.
        or (old.estado in ('pendiente','aceptada') and new.estado='completa')
        -- Deshacer la creación: quien la creó, mientras sigue abierta.
        or (old.estado in ('pendiente','aceptada') and new.estado='anulada' and old.created_by=auth.uid())
        -- Deshacer «ya está hecha»: vuelve a abierta dentro de las 24 h.
        or (old.estado='completa' and new.estado in ('pendiente','aceptada') and old.completada_at>now()-interval '24 hours')
      ))
    )) then
      raise exception 'Transición de tarea inválida' using errcode='23514';
    end if;
    if not exists(select 1 from miembro_empresa where user_id=new.responsable_id and empresa_id=new.empresa_id) then
      raise exception 'Responsable ajeno a la empresa' using errcode='23514';
    end if;
  elsif tg_table_name='wa_recorrida_sesion' then
    if not (new.borrador @> '{"tipo":"recorrida"}'::jsonb) or
      new.borrador->>'cerrarSesion'='true' or
      (new.borrador->>'campoId') is distinct from new.campo_id::text or
      (new.borrador->>'fecha') is distinct from new.fecha::text or
      jsonb_typeof(new.borrador->'observaciones') is distinct from 'array' then
      raise exception 'Borrador de sesión inválido' using errcode='23514';
    end if;
    if jsonb_array_length(new.borrador->'observaciones')>60 then raise exception 'Demasiadas observaciones' using errcode='23514';end if;
    for obs in select jsonb_array_elements(new.borrador->'observaciones') loop
      if jsonb_typeof(obs)<>'object' or ((obs->>'campoId') is not null and obs->>'campoId'<>new.campo_id::text) then
        raise exception 'Observación de otro campo' using errcode='23514';
      end if;
      if obs->>'potreroId' is not null and not exists(select 1 from potrero where id::text=obs->>'potreroId' and campo_id=new.campo_id and empresa_id=new.empresa_id) then
        raise exception 'Potrero ajeno a la sesión' using errcode='23514';
      end if;
    end loop;
  end if;
  return new;
end $$;
revoke all on function public.wa_piloto_integridad() from public,anon,authenticated;
