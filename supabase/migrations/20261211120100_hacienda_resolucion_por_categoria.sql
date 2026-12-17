-- Corrige las salidas pendientes sin cambiar las firmas que usa la app.
-- Las RPC conservan SECURITY INVOKER y las reglas RLS de cada tabla.
create or replace function _salidas_sin_lugar(p_empresa_id uuid)
returns table (potrero_id uuid, categoria categoria_animal, motivo text, fecha date, pendientes int, posibles int)
language sql
stable
security invoker
set search_path = public
as $$
  with abiertas as (
    select s.potrero_id, s.categoria, count(*)::int as pendientes,
           min(s.motivo) as motivo, max(s.fecha) as fecha
      from salida_pendiente s
     where s.empresa_id = p_empresa_id and s.resuelta_en is null
     group by s.potrero_id, s.categoria
  )
  select ab.potrero_id, ab.categoria, ab.motivo, ab.fecha, ab.pendientes,
         (select count(distinct c.animal_id)::int
            from salida_candidato c
            join salida_pendiente s on s.salida_id = c.salida_id and s.resuelta_en is null
            join animal a on a.id = c.animal_id
           where s.empresa_id = p_empresa_id and s.potrero_id = ab.potrero_id and s.categoria = ab.categoria
             and a.empresa_id = s.empresa_id and a.categoria = s.categoria and a.potrero_id = s.potrero_id
             and not c.descartado and a.estado = 'activo') as posibles
    from abiertas ab
$$;

create or replace function _resolver_pendiente(p_pendiente uuid, p_animal uuid, p_como text)
returns void
language plpgsql
security invoker
set search_path = public
as $$
declare
  v_p      salida_pendiente;
  v_estado estado_animal;
begin
  select * into v_p from salida_pendiente where id = p_pendiente and resuelta_en is null for update;
  if v_p.id is null then raise exception 'Esa salida ya estaba resuelta'; end if;
  v_estado := case v_p.motivo when 'venta' then 'vendido' else 'muerto' end::estado_animal;

  perform set_config('tropero.resolviendo', '1', true);
  update animal set estado = v_estado, updated_at = now() where id = p_animal and empresa_id = v_p.empresa_id and categoria = v_p.categoria and estado = 'activo';
  if not found then raise exception 'Ese animal ya no está en el rodeo'; end if;
  perform set_config('tropero.resolviendo', '', true);

  insert into evento (empresa_id, animal_id, tipo, fecha, nota, datos)
  values (v_p.empresa_id, p_animal, 'baja', v_p.fecha,
          case p_como when 'sin_saber' then 'Dada de baja sin identificar: no se supo cuál fue' end,
          jsonb_build_object('estado', v_estado, 'motivo', v_p.motivo, 'salida_id', v_p.salida_id,
                             case p_como when 'sin_saber' then 'sin_identificar' else 'identificada' end, true));

  update salida_pendiente
     set resuelta_animal_id = p_animal, resuelta_como = p_como, resuelta_en = now()
   where id = p_pendiente;

  -- Si también era posible de otra salida, ésa no puede quedar sin candidatas.
  if exists (select 1 from _salidas_sin_lugar(v_p.empresa_id) g where g.posibles < g.pendientes) then
    raise exception 'Ese animal era la única posible de otra salida sin identificar: resolvé esa primero.';
  end if;
end $$;

create or replace function identificar_animal(p_animal_id uuid, p_salida_id uuid default null)
returns void
language plpgsql
security invoker
set search_path = public
as $$
declare
  v_salida uuid := p_salida_id;
  v_pendiente uuid;
begin
  if v_salida is null then
    select s.salida_id into v_salida
      from salida_pendiente s
      join salida_candidato c on c.salida_id = s.salida_id and c.animal_id = p_animal_id and not c.descartado
      join animal a on a.id = c.animal_id and a.empresa_id = s.empresa_id and a.categoria = s.categoria
     where s.resuelta_en is null and a.estado = 'activo'
     order by s.created_at, s.id
     limit 1;
  end if;

  if v_salida is null then raise exception 'Ese animal no es una de las posibles de una salida sin identificar'; end if;
  perform pg_advisory_xact_lock(hashtextextended(v_salida::text, 0));

  select s.id into v_pendiente
    from salida_pendiente s
    join animal a on a.id = p_animal_id and a.empresa_id = s.empresa_id and a.categoria = s.categoria
   where s.salida_id = v_salida and s.resuelta_en is null and a.estado = 'activo'
     and (p_salida_id is not null or exists (
       select 1 from salida_candidato c where c.salida_id = s.salida_id and c.animal_id = a.id and not c.descartado
     ))
   order by s.created_at, s.id
   limit 1 for update of s;

  if v_pendiente is null then raise exception 'No hay una salida pendiente de la categoría de ese animal'; end if;
  perform _resolver_pendiente(v_pendiente, p_animal_id, 'identificada');
end $$;

create or replace function resolver_sin_saber(p_salida_id uuid, p_animal_ids uuid[] default null)
returns int
language plpgsql
security invoker
set search_path = public
as $$
declare
  v_p salida_pendiente;
  v_animal uuid;
  v_categoria categoria_animal;
  v_n int := 0;
  v_cantidad int;
  v_indicados int := cardinality(p_animal_ids);
begin
  perform pg_advisory_xact_lock(hashtextextended(p_salida_id::text, 0));

  if p_animal_ids is not null then
    if v_indicados = 0 then raise exception 'No hay animales elegidos para resolver'; end if;

    select a.categoria into v_categoria from animal a where a.id = p_animal_ids[1];
    select count(*) into v_cantidad
      from salida_pendiente s
     where s.salida_id = p_salida_id and s.categoria = v_categoria and s.resuelta_en is null;

    if v_categoria is null or v_cantidad <> v_indicados then
      raise exception 'Cambió la cantidad pendiente de esa categoría. Volvé a revisar.';
    end if;
  end if;

  for v_p in
    select s.* from salida_pendiente s
     where s.salida_id = p_salida_id and s.resuelta_en is null
       and (p_animal_ids is null or s.categoria = v_categoria)
     order by s.created_at, s.id
     for update
  loop
    select a.id into v_animal
      from salida_candidato c
      join animal a on a.id = c.animal_id and a.empresa_id = v_p.empresa_id
     where c.salida_id = v_p.salida_id and not c.descartado and a.estado = 'activo'
       and a.categoria = v_p.categoria and a.potrero_id = v_p.potrero_id
       and (p_animal_ids is null or a.id = p_animal_ids[v_n + 1])
     order by a.created_at, a.id
     limit 1;

    if v_animal is null then raise exception 'Ese animal ya no es una de las posibles de esa categoría'; end if;
    perform _resolver_pendiente(v_p.id, v_animal, 'sin_saber');
    v_n := v_n + 1;
  end loop;
  return v_n;
end $$;

create or replace function corregir_salida(
  p_salida_id uuid,
  p_categoria categoria_animal,
  p_potrero_id uuid,
  p_cantidad int
) returns jsonb
language plpgsql
security invoker
set search_path = public
as $$
declare
  v_p salida_pendiente;
begin
  if p_cantidad is null or p_cantidad < 0 then raise exception 'La cantidad pendiente no es válida'; end if;
  perform pg_advisory_xact_lock(hashtextextended(p_salida_id::text, 0));

  select * into v_p from salida_pendiente
   where salida_id = p_salida_id and categoria = p_categoria and resuelta_en is null
   order by created_at, id limit 1 for update;
  if v_p.id is null then raise exception 'Esa salida ya no está abierta'; end if;

  -- La corrección desde pendientes sólo cambia la parte que queda pendiente.
  -- Las bajas que ya se asociaron a una ficha conservan su identidad e historial.
  update salida_pendiente set resuelta_como = 'anulada', resuelta_en = now()
   where salida_id = p_salida_id and categoria = p_categoria and resuelta_en is null;

  if p_cantidad = 0 then return null; end if;
  return salida_por_cantidad(
    v_p.empresa_id, p_potrero_id,
    jsonb_build_array(jsonb_build_object('categoria', p_categoria, 'cantidad', p_cantidad)),
    v_p.motivo, v_p.fecha, v_p.nota
  );
end $$;
