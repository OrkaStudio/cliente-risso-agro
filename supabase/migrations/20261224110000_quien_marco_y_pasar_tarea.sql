-- Ronda 9 del bot (TASK-084): dos cosas chicas de la base.
--
-- 1) B3: «la ficha no dice quién marcó el cobro». Al pasar un pago o cobro de pendiente a pagado, la base anota sola
--    quién, cuándo y por dónde (app o WhatsApp), igual que ya hace con lo anulado (20261211180000).
--    - Si vuelve a quedar sin pagar, se borra: ese rastro ya no aplica.
--    - Lo que se carga ya pagado no lo lleva: quién lo cargó ya está en la ficha.
--    - Lo marcado antes de esta migración queda en null: no hay de dónde sacarlo, y la app no lo inventa.
--
-- 2) B6: «Pasarla de día» y su Deshacer. Hasta acá la fecha de una tarea abierta sólo podía ir para adelante, así que
--    Deshacer era imposible. No cambian los permisos: la siguen moviendo las mismas personas (RLS tarea_actualizar).

alter table public.movimiento_financiero
  add column if not exists liquidado_at timestamptz,
  add column if not exists liquidado_por uuid references auth.users(id) on delete set null,
  add column if not exists liquidado_canal text;

create or replace function public.movimiento_anotar_liquidacion()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.estado = 'liquidado' and old.estado = 'pendiente' then
    new.liquidado_at := now();
    new.liquidado_por := auth.uid();
    new.liquidado_canal := case when current_setting('troppero.canal', true) = 'whatsapp' then 'whatsapp' else 'app' end;
  elsif new.estado = 'pendiente' then
    new.liquidado_at := null;
    new.liquidado_por := null;
    new.liquidado_canal := null;
  else
    -- Corregirlo o anularlo no cambia quién lo marcó, y desde el cliente no se pisa.
    new.liquidado_at := old.liquidado_at;
    new.liquidado_por := old.liquidado_por;
    new.liquidado_canal := old.liquidado_canal;
  end if;
  return new;
end;
$$;

drop trigger if exists movimiento_anotar_liquidacion on public.movimiento_financiero;
create trigger movimiento_anotar_liquidacion before update on public.movimiento_financiero
  for each row execute function public.movimiento_anotar_liquidacion();

-- La misma función de 20261210120000_avisos_diarios; sólo cambia la rama que mueve la fecha.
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
      -- Pasarla de día (24/12): sigue abierta en el mismo estado y cambia la fecha, para adelante o para atrás (Deshacer).
      (old.estado in ('pendiente','aceptada') and new.estado=old.estado and new.vence<>old.vence)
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
