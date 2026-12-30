-- Días que la cuenta sigue activa, y que el fundador conserva su lugar, después de un pago que no
-- salió o de un año sin renovar (Lau, 28/12: pasan de 7 a 5). La app los repite en DIAS_DE_GRACIA.
create or replace function public.dias_de_gracia()
returns integer
language sql
immutable
set search_path = ''
as $$ select 5 $$;

-- El precio de fundador tiene fecha (Lau, 28/12): cinco días desde que terminó la prueba o lo pago.
-- El que no paga en ese plazo pasa al precio de lista, aunque queden lugares. Si el pago falló, son
-- los mismos cinco días en que la cuenta siguió activa: al pausarse ya lo perdió.
create or replace function interno.tipo_de_precio(p_empresa uuid)
returns text language plpgsql stable security definer set search_path = ''
as $$
declare s public.suscripcion;
begin
  select * into s from public.suscripcion where empresa_id = p_empresa;
  if interno.conserva_lugar(s) then return 'fundador'; end if;
  -- Dejó la tarjeta con el precio fundador y todavía no se le cobró.
  if s.fundador_at is null and s.mp_estado = 'authorized' and s.precio_aceptado = 'fundador' then return 'fundador'; end if;
  if coalesce(s.pagado_hasta, s.prueba_hasta) + make_interval(days => public.dias_de_gracia()) <= now() then return 'lista'; end if;
  return case when interno.lugares_libres() > 0 then 'fundador' else 'lista' end;
end;
$$;
