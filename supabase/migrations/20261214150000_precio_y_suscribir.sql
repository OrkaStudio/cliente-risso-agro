-- El precio y suscribirse con Mercado Pago (COB-05, TRO-98; Lau, 14/12).
--
-- Precio fijo por cuenta, en pesos, que se ajusta según el contexto: cada
-- cambio es una fila nueva con su fecha, y rige la última que ya empezó. El
-- descuento de fundador vive en la suscripción (porcentaje), así sigue valiendo
-- cuando cambia el precio de lista.
--
-- La suscripción la crea la función mp-suscribir (con la clave de Mercado Pago,
-- que nunca va a la app). Estas funciones son las piezas de la base que usa:
-- interno.preparar_suscripcion (qué cuenta, cuánto, desde cuándo) e
-- interno.guardar_preapproval (lo que devolvió Mercado Pago).

create table public.precio_plan (
  desde timestamptz primary key,
  monto numeric(12, 2) not null check (monto > 0),
  nota text
);
comment on table public.precio_plan is 'Precio de lista mensual por cuenta, en pesos. Rige la última fila con desde <= now() (COB-05).';
alter table public.precio_plan enable row level security;
create policy precio_plan_lo_ve_cualquiera on public.precio_plan for select to authenticated using (true);
revoke insert, update, delete on public.precio_plan from anon, authenticated;

-- A CONFIRMAR por Lau antes de aplicar en prod: lo último que se habló el 14/12.
insert into public.precio_plan (desde, monto, nota)
values ('2026-12-01T00:00:00-03:00', 32900, 'Lista inicial (propuesta del 14/12, a confirmar)');

create or replace function public.precio_de_lista()
returns numeric
language sql
stable
security definer
set search_path = ''
as $$
  select monto from public.precio_plan where desde <= now() order by desde desc limit 1
$$;

-- Lo que paga una cuenta: lista menos su descuento, redondeado a pesos.
create or replace function interno.monto_de_cuenta(p_empresa uuid)
returns numeric
language sql
stable
security definer
set search_path = ''
as $$
  select round(public.precio_de_lista() * (1 - coalesce(s.descuento_pct, 0) / 100))
  from public.suscripcion s where s.empresa_id = p_empresa
$$;

-- El plan de la cuenta propia, para la pantalla de Plan (COB-07). Sólo el dueño.
create or replace function public.mi_plan()
returns table (
  empresa_id uuid,
  estado text,
  precio_lista numeric,
  descuento_pct numeric,
  precio numeric,
  prueba_hasta timestamptz,
  pagado_hasta timestamptz,
  mp_estado text,
  payer_email text
)
language sql
stable
security definer
set search_path = ''
as $$
  select s.empresa_id, interno.estado_de_cuenta(s.empresa_id), public.precio_de_lista(), s.descuento_pct,
         interno.monto_de_cuenta(s.empresa_id), s.prueba_hasta, s.pagado_hasta, s.mp_estado, s.payer_email
  from public.miembro_empresa m
  join public.suscripcion s on s.empresa_id = m.empresa_id
  where m.user_id = auth.uid() and m.rol = 'dueno'
$$;
revoke all on function public.mi_plan() from public, anon;
grant execute on function public.mi_plan() to authenticated;
grant execute on function public.precio_de_lista() to authenticated;

-- Para mp-suscribir: la cuenta propia de quien pide, cuánto paga y desde cuándo.
create or replace function interno.preparar_suscripcion(p_user uuid)
returns table (empresa_id uuid, nombre text, monto numeric, prueba_hasta timestamptz, exenta boolean, mp_preapproval_id text, mp_estado text)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  return query
  select e.id, e.nombre, interno.monto_de_cuenta(e.id), s.prueba_hasta, s.exenta, s.mp_preapproval_id, s.mp_estado
  from public.miembro_empresa m
  join public.empresa e on e.id = m.empresa_id
  join public.suscripcion s on s.empresa_id = e.id
  where m.user_id = p_user and m.rol = 'dueno';
  if not found then
    raise exception 'Sólo el dueño de la cuenta se puede suscribir.' using errcode = 'P0001';
  end if;
end;
$$;

-- Lo que devolvió Mercado Pago al crear la suscripción.
create or replace function interno.guardar_preapproval(p_empresa uuid, p_preapproval text, p_estado text, p_email text, p_monto numeric)
returns void
language sql
security definer
set search_path = ''
as $$
  update public.suscripcion
  set mp_preapproval_id = p_preapproval, mp_estado = p_estado, payer_email = p_email, monto = p_monto,
      cancelada_at = null, actualizado_at = now()
  where empresa_id = p_empresa
$$;

revoke all on function interno.monto_de_cuenta(uuid) from public, anon, authenticated;
revoke all on function interno.preparar_suscripcion(uuid) from public, anon, authenticated;
revoke all on function interno.guardar_preapproval(uuid, text, text, text, numeric) from public, anon, authenticated;
