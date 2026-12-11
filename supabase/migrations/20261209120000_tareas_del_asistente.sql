-- Tareas por el asistente de WhatsApp (09/12): crear, cerrar y Deshacer como cualquier carga.
--
-- Deshacer necesita dos pasos atrás que la regla de estados de campo_tarea no permitía:
--   1. Deshacer una tarea recién creada → estado nuevo «anulada» (no un DELETE). Se elige anular en vez de dar
--      permiso de borrar porque conserva la historia (el disparador de auditoría registra cada UPDATE, no los
--      DELETE), no abre un privilegio nuevo (authenticated ya puede actualizar estado/completada_at/version) y la
--      regla queda en la base: sólo quien la creó y mientras está abierta (pendiente o aceptada).
--   2. Deshacer «ya está hecha» → volver de completa a pendiente o aceptada, dentro de las 24 h de completada
--      (la misma ventana del Deshacer del chat). Quién puede: lo que ya dice la RLS de UPDATE (carga en Campos o
--      la persona responsable).
-- Todo lo demás queda igual: aceptar sólo la persona responsable desde pendiente; completar desde pendiente o
-- aceptada; versión +1 en cada cambio; una anulada no vuelve. Aditiva: no cambia filas existentes.
--
-- Quien lea tareas abiertas filtra estado in ('pendiente','aceptada'): una anulada no es una tarea.

begin;

do $$
declare c text;
begin
  -- El check de valores de estado (creado en línea en 20261015120000; el nombre lo pone Postgres).
  for c in select conname from pg_constraint
    where conrelid = 'public.campo_tarea'::regclass and contype = 'c'
      and pg_get_constraintdef(oid) ilike '%aceptada%' and pg_get_constraintdef(oid) not ilike '%completada_at%'
  loop
    execute format('alter table public.campo_tarea drop constraint %I', c);
  end loop;
end $$;
alter table public.campo_tarea add constraint campo_tarea_estado_check
  check (estado in ('pendiente', 'aceptada', 'completa', 'anulada'));

drop index if exists public.campo_tarea_pendientes;
create index campo_tarea_pendientes on public.campo_tarea(empresa_id, vence) where estado in ('pendiente', 'aceptada');

-- La misma función de 20261015120000; sólo cambia la rama de campo_tarea.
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
      -- Aceptar: la persona responsable, desde pendiente.
      (old.estado='pendiente' and new.estado='aceptada' and old.responsable_id=auth.uid())
      -- Completar: desde pendiente o aceptada.
      or (old.estado in ('pendiente','aceptada') and new.estado='completa')
      -- Deshacer la creación: quien la creó, mientras sigue abierta.
      or (old.estado in ('pendiente','aceptada') and new.estado='anulada' and old.created_by=auth.uid())
      -- Deshacer «ya está hecha»: vuelve a abierta dentro de las 24 h.
      or (old.estado='completa' and new.estado in ('pendiente','aceptada') and old.completada_at>now()-interval '24 hours')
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

commit;
