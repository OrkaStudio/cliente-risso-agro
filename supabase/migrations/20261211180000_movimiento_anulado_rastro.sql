-- El rastro de lo anulado (auditoría del 7/12, PLA-05).
--
-- Anular un movimiento no lo borra: deja de contar en Plata y en la Agenda, y
-- la app promete que «queda el rastro». Hasta acá el rastro era sólo
-- `estado = 'anulado'`: nadie guardaba quién lo anuló ni cuándo, y la lista lo
-- escondía. Desde ahora la base lo anota sola en el momento de anular, venga de
-- la app, de «Cancelar la serie» o del bot (que corre con el usuario: auth.uid()).
--
-- - `anulado_at`: cuándo se anuló.
-- - `anulado_por`: quién (null si no hay usuario, p. ej. una corrección a mano).
--
-- Lo ya anulado antes de esta migración queda con los dos en null: no hay de
-- dónde sacarlo (updated_at no se mantiene en esta tabla). La app lo muestra
-- como «Anulado», sin quién ni cuándo.

alter table public.movimiento_financiero
  add column if not exists anulado_at timestamptz,
  add column if not exists anulado_por uuid references auth.users(id) on delete set null;

create or replace function public.movimiento_anotar_anulacion()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.estado = 'anulado' and old.estado is distinct from 'anulado' then
    new.anulado_at := now();
    new.anulado_por := auth.uid();
  elsif new.estado is distinct from 'anulado' then
    -- Si vuelve a contar, deja de estar anulado: el rastro de anulación no aplica.
    new.anulado_at := null;
    new.anulado_por := null;
  else
    -- Ya estaba anulado: lo anotado no se pisa desde el cliente.
    new.anulado_at := old.anulado_at;
    new.anulado_por := old.anulado_por;
  end if;
  return new;
end;
$$;

drop trigger if exists movimiento_anotar_anulacion on public.movimiento_financiero;
create trigger movimiento_anotar_anulacion before update on public.movimiento_financiero
  for each row execute function public.movimiento_anotar_anulacion();
