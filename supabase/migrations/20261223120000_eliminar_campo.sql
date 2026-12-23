-- Eliminar un campo (Lau, 23/12).
--
-- Hasta acá, borrar un campo se llevaba su plata en cascada (también lo ya
-- pagado) sin avisar, dejaba los animales sin potrero y fallaba si había una
-- tarea o un problema anotado. Ahora hay una sola puerta, `eliminar_campo`:
-- hace todo junto o no hace nada, sólo para el dueño, y exige que se diga qué
-- pasa con los animales y con la plata.
--
-- - `campo_id` puede quedar vacío: es la plata guardada de un campo que ya no está.
-- - `campo_eliminado`: cómo se llamaba, para leerlo («La Loma (eliminado)»).
-- - La plata deja de borrarse en cascada: un borrado directo del campo con
--   movimientos falla. (Borrar la empresa entera sigue andando: la regla se
--   mira al final de la operación.)

alter table public.movimiento_financiero
  alter column campo_id drop not null,
  add column if not exists campo_eliminado text;

alter table public.movimiento_financiero
  drop constraint if exists movimiento_financiero_campo_id_fkey,
  add constraint movimiento_financiero_campo_id_fkey
    foreign key (campo_id) references public.campo(id) on delete no action;

-- Todo movimiento es de un campo, o de uno que se eliminó: nunca de ninguno.
alter table public.movimiento_financiero
  drop constraint if exists movimiento_con_campo,
  add constraint movimiento_con_campo check (campo_id is not null or campo_eliminado is not null);

-- Mover, vender o borrar un animal busca si es posible de una salida, y sin índice recorría
-- la tabla entera por cada uno: un campo de 1.200 animales tardaba 6 s, con el corte en 8.
create index if not exists salida_candidato_animal_idx on public.salida_candidato (animal_id);

-- Qué campo se eliminó y qué se decidió: sin esto, si se borra todo no queda rastro y el bot no
-- distingue un campo eliminado de un nombre mal escrito. Sin montos ni cantidades: lo ve todo el equipo.
create table if not exists public.campo_eliminado_registro (
  id uuid primary key default gen_random_uuid(),
  empresa_id uuid not null references public.empresa(id) on delete cascade,
  nombre text not null,
  eliminado_at timestamptz not null default now(),
  eliminado_por uuid default auth.uid(),
  animales text check (animales in ('movidos', 'borrados')),
  pagado text check (pagado in ('guardar', 'borrar')),
  pendiente text check (pendiente in ('guardar', 'borrar'))
);
create index if not exists campo_eliminado_registro_empresa_idx on public.campo_eliminado_registro (empresa_id, eliminado_at desc);
alter table public.campo_eliminado_registro enable row level security;
drop policy if exists campo_eliminado_registro_leer on public.campo_eliminado_registro;
create policy campo_eliminado_registro_leer on public.campo_eliminado_registro for select to authenticated
  using (empresa_id in (select public.auth_empresa_ids()));
-- Sólo lo escribe eliminar_campo.
revoke all on public.campo_eliminado_registro from public, anon, authenticated;
grant select on public.campo_eliminado_registro to authenticated;

create or replace function public.eliminar_campo(
  p_campo_id uuid,
  p_potrero_destino uuid default null,
  p_borrar_animales boolean default false,
  p_pagado text default null,
  p_pendiente text default null
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_empresa uuid;
  v_nombre  text;
  v_dest_campo uuid;
  v_dest_nombre text;
  v_ids  uuid[];
  v_n    int;
  v_pagados int;
  v_pendientes int;
begin
  select c.empresa_id, c.nombre into v_empresa, v_nombre
    from public.campo c
    where c.id = p_campo_id and c.empresa_id in (select public.empresas_como_dueno())
    for update;
  if v_empresa is null then
    raise exception 'Sólo el dueño puede eliminar un campo.';
  end if;

  -- El campo entero se va con sus salidas sin identificar: los posibles de cada una siguen
  -- siendo los mismos, así que `_descartar_posible` no tiene nada que decidir. Abierto hasta
  -- el final: al borrar los potreros también pasan por ahí los ya vendidos o muertos.
  perform set_config('tropero.resolviendo', '1', true);

  -- ── Los animales ──────────────────────────────────────────────────
  select coalesce(array_agg(s.id), '{}') into v_ids from (
    select a.id from public.animal a
      join public.potrero p on p.id = a.potrero_id
      where p.campo_id = p_campo_id and a.estado = 'activo'
      for update of a
  ) s;
  v_n := cardinality(v_ids);

  if v_n > 0 then
    if (p_potrero_destino is not null) = coalesce(p_borrar_animales, false) then
      raise exception 'Falta decir qué pasa con los animales.';
    end if;

    if p_potrero_destino is not null then
      select p.campo_id, p.nombre into v_dest_campo, v_dest_nombre
        from public.potrero p
        where p.id = p_potrero_destino and p.empresa_id = v_empresa and p.campo_id <> p_campo_id;
      if v_dest_campo is null then
        raise exception 'Elegí un potrero de otro campo.';
      end if;

      -- Queda en la historia de cada animal, como cualquier movimiento.
      insert into public.evento (empresa_id, animal_id, tipo, fecha, datos)
      select v_empresa, a.id, 'movimiento', (now() at time zone 'America/Argentina/Buenos_Aires')::date,
        jsonb_strip_nulls(jsonb_build_object(
          'potrero_origen_id', a.potrero_id, 'potrero_origen', p.nombre,
          'lote_origen_id', a.lote_id, 'lote_origen', l.nombre,
          'potrero_destino_id', p_potrero_destino, 'potrero_destino', v_dest_nombre,
          'lote_destino_id', a.lote_id, 'lote_destino', l.nombre,
          'campo_eliminado', v_nombre))
      from public.animal a
      join public.potrero p on p.id = a.potrero_id
      left join public.lote l on l.id = a.lote_id
      where a.id = any(v_ids);

      update public.animal set potrero_id = p_potrero_destino, updated_at = now() where id = any(v_ids);
      -- Las salidas sin identificar van con ellos: si no, el destino contaría animales de más.
      update public.salida_pendiente set potrero_id = p_potrero_destino
        where potrero_id in (select id from public.potrero where campo_id = p_campo_id);
      -- Las tropas con animales se mudan enteras; las vacías se van con el campo.
      update public.lote l set campo_id = v_dest_campo
        where l.campo_id = p_campo_id
          and exists (select 1 from public.animal a where a.lote_id = l.id and a.estado = 'activo');
      insert into public.lote_potrero (lote_id, potrero_id, empresa_id)
        select distinct a.lote_id, p_potrero_destino, v_empresa
        from public.animal a where a.id = any(v_ids) and a.lote_id is not null
        on conflict do nothing;
    else
      delete from public.animal where id = any(v_ids);
    end if;
  end if;

  -- Una tropa de este campo con animales en otro lado no se pierde: queda sin campo.
  update public.lote l set campo_id = null
    where l.campo_id = p_campo_id
      and exists (select 1 from public.animal a where a.lote_id = l.id and a.estado = 'activo');

  -- ── La plata ──────────────────────────────────────────────────────
  select count(*) filter (where estado = 'liquidado'), count(*) filter (where estado = 'pendiente')
    into v_pagados, v_pendientes
    from public.movimiento_financiero where campo_id = p_campo_id;
  if v_pagados > 0 and (p_pagado is null or p_pagado not in ('guardar', 'borrar')) then
    raise exception 'Falta decir si se guarda lo ya pagado.';
  end if;
  if v_pendientes > 0 and (p_pendiente is null or p_pendiente not in ('guardar', 'borrar')) then
    raise exception 'Falta decir si se guarda lo que falta pagar.';
  end if;

  update public.movimiento_financiero
    set campo_id = null, potrero_id = null, campo_eliminado = v_nombre
    where campo_id = p_campo_id
      and ((estado = 'liquidado' and p_pagado = 'guardar')
        or (estado = 'pendiente' and p_pendiente = 'guardar')
        -- Lo anulado no cuenta: acompaña a lo ya pagado.
        or (estado = 'anulado' and p_pagado = 'guardar'));
  delete from public.movimiento_financiero where campo_id = p_campo_id;

  -- ── El resto ──────────────────────────────────────────────────────
  delete from public.campo_incidencia where campo_id = p_campo_id
    or potrero_id in (select id from public.potrero where campo_id = p_campo_id);
  delete from public.campo_tarea where campo_id = p_campo_id
    or potrero_id in (select id from public.potrero where campo_id = p_campo_id);
  delete from public.wa_recorrida_sesion where campo_id = p_campo_id;
  -- Potreros, lluvias, recorridas, labores y tropas vacías se van en cascada.
  delete from public.campo where id = p_campo_id;
  perform set_config('tropero.resolviendo', '', true);

  insert into public.campo_eliminado_registro (empresa_id, nombre, animales, pagado, pendiente)
  values (v_empresa, v_nombre,
    case when v_n = 0 then null when p_potrero_destino is not null then 'movidos' else 'borrados' end,
    case when v_pagados > 0 then p_pagado end,
    case when v_pendientes > 0 then p_pendiente end);

  return jsonb_build_object('nombre', v_nombre, 'animales', v_n, 'pagados', v_pagados, 'pendientes', v_pendientes);
end;
$$;

revoke all on function public.eliminar_campo(uuid, uuid, boolean, text, text) from public, anon;
grant execute on function public.eliminar_campo(uuid, uuid, boolean, text, text) to authenticated;
