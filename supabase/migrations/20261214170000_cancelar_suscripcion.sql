-- Cancelar y dar de baja cortan el cobro (COB-08, TRO-101; 14/12).
--
-- La baja promete «Desde ese día no se cobra nada». La base no le puede hablar a
-- Mercado Pago: lo hace la función mp-cancelar, que la app llama al cancelar y
-- al pedir la baja. Por si esa llamada no llega (sin señal, se cerró la app),
-- mp-cancelar también barre, con su token, las cuentas con la baja en curso que
-- siguen con la suscripción activa: conviene programarla cada hora.

create or replace function interno.suscripciones_a_cancelar()
returns table (empresa_id uuid, mp_preapproval_id text)
language sql
stable
security definer
set search_path = ''
as $$
  select s.empresa_id, s.mp_preapproval_id
  from public.suscripcion s
  where s.mp_preapproval_id is not null
    and s.mp_estado in ('pending', 'authorized', 'paused')
    and exists (select 1 from public.baja b where b.empresa_id = s.empresa_id and b.deshecha_at is null)
  limit 50
$$;
revoke all on function interno.suscripciones_a_cancelar() from public, anon, authenticated;
