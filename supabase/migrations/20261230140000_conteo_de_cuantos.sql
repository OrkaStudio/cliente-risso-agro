-- Un conteo sólo dice algo contra lo que había en ese momento.
--
-- El 30/12 un encargado cargó un potrero por partes: «tengo 150 vacas», después 81 terneros, 73 terneras y 4 toros. El
-- conteo quedó en 150, sin decir que eran vacas, y la app lo comparaba contra los 308 de ahora: «Faltan 158». No faltaba
-- ninguno. Ahora la observación guarda qué se contó y cuántos había de eso al contar.
--
-- Lo ya anotado queda sin ese dato: no se sabe contra cuántos se contó, y entonces no se avisa.

alter table observacion_potrero
  add column conteo_categoria categoria_animal,
  add column conteo_de integer check (conteo_de is null or conteo_de >= 0);

comment on column observacion_potrero.conteo_categoria is 'Qué categoría se contó. null: todos los animales del potrero.';
comment on column observacion_potrero.conteo_de is 'Cuántos animales activos de esa categoría figuraban en el potrero al contar. Lo pone la base.';

-- security definer: quien recorre puede no ver Hacienda, y con su permiso daría cero.
create function public.conteo_de_cuantos() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.conteo is null then
    new.conteo_categoria := null;
    new.conteo_de := null;
  else
    select count(*) into new.conteo_de from public.animal a
     where a.potrero_id = new.potrero_id and a.empresa_id = new.empresa_id and a.estado = 'activo'
       and (new.conteo_categoria is null or a.categoria = new.conteo_categoria);
  end if;
  return new;
end $$;
revoke all on function public.conteo_de_cuantos() from public, anon, authenticated;

create trigger conteo_de_cuantos_al_anotar before insert on observacion_potrero
  for each row execute function public.conteo_de_cuantos();
-- Sólo si cambia lo contado: completar el agua más tarde no vuelve a contar.
create trigger conteo_de_cuantos_al_corregir before update on observacion_potrero
  for each row when (new.conteo is distinct from old.conteo or new.conteo_categoria is distinct from old.conteo_categoria)
  execute function public.conteo_de_cuantos();
