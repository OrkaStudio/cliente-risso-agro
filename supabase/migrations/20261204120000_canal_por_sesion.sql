-- Ronda 7 (TASK-077): lo que el bot carga en Hacienda quedaba con canal «app».
-- Las funciones de Hacienda (crear_animales_masivo, salida_por_cantidad, dar_baja_animal, mover_animales,
-- asignar_caravanas) insertan con el valor por defecto. `evento` es de sólo agregar (sin política de UPDATE), así que el
-- canal se fija al insertar: quien abre la transacción declara su canal con
--   select set_config('troppero.canal', 'whatsapp', true);
-- y estos disparadores lo usan. Sin esa variable, todo sigue igual («app»).

create or replace function public._canal_de_la_sesion()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.canal = 'app' and current_setting('troppero.canal', true) = 'whatsapp' then
    new.canal := 'whatsapp';
  end if;
  return new;
end
$$;

drop trigger if exists canal_de_la_sesion on public.evento;
create trigger canal_de_la_sesion before insert on public.evento for each row execute function public._canal_de_la_sesion();
drop trigger if exists canal_de_la_sesion on public.animal;
create trigger canal_de_la_sesion before insert on public.animal for each row execute function public._canal_de_la_sesion();
drop trigger if exists canal_de_la_sesion on public.salida_pendiente;
create trigger canal_de_la_sesion before insert on public.salida_pendiente for each row execute function public._canal_de_la_sesion();
drop trigger if exists canal_de_la_sesion on public.caravana;
create trigger canal_de_la_sesion before insert on public.caravana for each row execute function public._canal_de_la_sesion();
