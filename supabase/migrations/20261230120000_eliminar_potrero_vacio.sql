-- Eliminar un potrero vacío (30/12).
--
-- Un borrado directo de `potrero` se lleva en cascada sus novedades, labores y salidas, y deja a los animales
-- sin potrero, todo sin avisar. Esta puerta sólo deja eliminar el que no tiene nada cargado, y sólo al dueño.
-- El motivo de cada «no» lo lee el productor: va en castellano y dice qué hacer.

create or replace function public.eliminar_potrero_vacio(p_potrero_id uuid)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_campo  uuid;
  v_nombre text;
  v_n      int;
  v_tiene  text;
begin
  -- Se traba primero el campo: dos borrados a la vez no pueden dejarlo sin ningún potrero.
  select c.id into v_campo
    from public.campo c
    where c.id = (select p.campo_id from public.potrero p where p.id = p_potrero_id)
      and c.empresa_id in (select public.empresas_como_dueno())
    for update;
  if v_campo is null then
    raise exception 'Sólo el dueño puede eliminar un potrero.';
  end if;
  -- Y el potrero: nada que esté entrando por WhatsApp se le puede colgar mientras se mira.
  select p.nombre into v_nombre from public.potrero p where p.id = p_potrero_id for update;
  if v_nombre is null then
    raise exception 'Ese potrero ya no está.';
  end if;

  select count(*) into v_n from public.animal where potrero_id = p_potrero_id and estado = 'activo';
  if v_n > 0 then
    raise exception 'El % tiene %. Pasá la hacienda a otro potrero antes de eliminarlo.', v_nombre,
      case when v_n = 1 then '1 animal' else v_n || ' animales' end;
  end if;

  v_tiene := case
    when exists (select 1 from public.animal where potrero_id = p_potrero_id) then 'animales que ya salieron'
    when exists (select 1 from public.salida_pendiente where potrero_id = p_potrero_id) then 'salidas de hacienda'
    when exists (select 1 from public.observacion_potrero where potrero_id = p_potrero_id) then 'novedades cargadas'
    when exists (select 1 from public.labor_potrero where potrero_id = p_potrero_id) then 'labores cargadas'
    when exists (select 1 from public.movimiento_financiero where potrero_id = p_potrero_id) then 'plata cargada'
    when exists (select 1 from public.campo_tarea where potrero_id = p_potrero_id) then 'tareas cargadas'
    when exists (select 1 from public.campo_incidencia where potrero_id = p_potrero_id) then 'problemas anotados'
    when exists (select 1 from public.lote where potrero_id = p_potrero_id)
      or exists (select 1 from public.lote_potrero where potrero_id = p_potrero_id) then 'una tropa asignada'
    when exists (select 1 from public.marca_senal where potrero_id = p_potrero_id) then 'marcas en el mapa'
  end;
  if v_tiene is not null then
    raise exception 'El % tiene %: no está vacío y no se puede eliminar.', v_nombre, v_tiene;
  end if;

  if not exists (select 1 from public.potrero where campo_id = v_campo and id <> p_potrero_id) then
    raise exception 'El % es el único potrero del campo. Dibujá otro antes de eliminarlo.', v_nombre;
  end if;

  delete from public.potrero where id = p_potrero_id;
  return v_nombre;
end;
$$;

revoke all on function public.eliminar_potrero_vacio(uuid) from public, anon;
grant execute on function public.eliminar_potrero_vacio(uuid) to authenticated;
