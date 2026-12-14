-- Los avisos de Mercado Pago y el registro de los pagos (COB-06, TRO-99; 14/12).
--
-- Mercado Pago avisa (webhook) cuando una suscripción se autoriza, se pausa o
-- se cancela, y cuando se intenta cada cobro. El aviso no trae los datos: la
-- función mp-webhook consulta el recurso en la API y le pasa a la base el estado
-- real con estas funciones. Pueden llegar repetidos: cada función se puede
-- correr dos veces con lo mismo sin cambiar el resultado.
--
-- Un cobro aprobado deja la cuenta paga un mes más, desde lo que ya estaba pago,
-- el fin de la prueba o el día del cobro, lo que sea más tarde. Un cobro
-- rechazado no cambia nada acá: la cuenta pasa sola a «pago pendiente» cuando
-- vence lo pago, con 7 días de gracia (estado_de_cuenta, COB-01).

create table public.pago (
  id bigint generated always as identity primary key,
  empresa_id uuid not null references public.empresa (id) on delete cascade,
  -- El cobro de la suscripción en Mercado Pago (authorized_payment).
  mp_cobro_id text not null unique,
  mp_preapproval_id text not null,
  -- El pago de ese cobro, cuando lo hay.
  mp_payment_id text,
  estado text not null,
  monto numeric(12, 2),
  fecha timestamptz,
  aprobado_at timestamptz,
  created_at timestamptz not null default now(),
  actualizado_at timestamptz not null default now()
);
comment on table public.pago is 'Cada cobro de la suscripción en Mercado Pago y cómo salió. La escribe sólo mp-webhook (COB-06).';
create index pago_de_la_empresa on public.pago (empresa_id, fecha desc);
alter table public.pago enable row level security;
create policy pago_del_dueno on public.pago for select to authenticated
  using (exists (select 1 from public.miembro_empresa m where m.empresa_id = pago.empresa_id and m.user_id = auth.uid() and m.rol = 'dueno'));
revoke insert, update, delete on public.pago from anon, authenticated;

-- Cada aviso que llegó, tal cual, para revisar si algo no cierra.
create table interno.mp_notificacion (
  id bigint generated always as identity primary key,
  tipo text,
  recurso_id text,
  request_id text,
  firma_ok boolean not null,
  cuerpo jsonb,
  recibida_at timestamptz not null default now(),
  procesada_at timestamptz,
  error text
);
revoke all on interno.mp_notificacion from public, anon, authenticated;

-- La suscripción cambió de estado en Mercado Pago.
create or replace function interno.registrar_estado_preapproval(p_preapproval text, p_empresa uuid, p_estado text)
returns boolean
language sql
security definer
set search_path = ''
as $$
  with cambio as (
    update public.suscripcion
    set mp_estado = p_estado,
        cancelada_at = case when p_estado = 'cancelled' then coalesce(cancelada_at, now()) else null end,
        actualizado_at = now()
    where mp_preapproval_id = p_preapproval
      and (p_empresa is null or empresa_id = p_empresa)
      and p_estado in ('pending', 'authorized', 'paused', 'cancelled')
    returning 1
  )
  select exists (select 1 from cambio)
$$;

-- Un cobro de la suscripción. Devuelve si dejó la cuenta paga un mes más.
create or replace function interno.registrar_cobro(
  p_preapproval text, p_cobro text, p_payment text, p_estado text, p_aprobado boolean, p_monto numeric, p_fecha timestamptz
)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  s public.suscripcion;
  v_antes timestamptz;
begin
  select * into s from public.suscripcion where mp_preapproval_id = p_preapproval;
  if not found then
    raise exception 'Cobro de una suscripción que no es de ninguna cuenta: %', p_preapproval;
  end if;

  select aprobado_at into v_antes from public.pago where mp_cobro_id = p_cobro;

  insert into public.pago (empresa_id, mp_cobro_id, mp_preapproval_id, mp_payment_id, estado, monto, fecha, aprobado_at)
  values (s.empresa_id, p_cobro, p_preapproval, p_payment, p_estado, p_monto, p_fecha, case when p_aprobado then now() end)
  on conflict (mp_cobro_id) do update
  set mp_payment_id = coalesce(excluded.mp_payment_id, pago.mp_payment_id),
      estado = excluded.estado,
      monto = coalesce(excluded.monto, pago.monto),
      fecha = coalesce(excluded.fecha, pago.fecha),
      aprobado_at = coalesce(pago.aprobado_at, excluded.aprobado_at),
      actualizado_at = now();

  -- Ya estaba aprobado: el aviso repetido no suma otro mes.
  if not p_aprobado or v_antes is not null then
    return false;
  end if;

  update public.suscripcion
  set pagado_hasta = greatest(
        coalesce(pagado_hasta, '-infinity'::timestamptz),
        coalesce(prueba_hasta, '-infinity'::timestamptz),
        coalesce(p_fecha, now())
      ) + interval '1 month',
      actualizado_at = now()
  where empresa_id = s.empresa_id;
  return true;
end;
$$;

revoke all on function interno.registrar_estado_preapproval(text, uuid, text) from public, anon, authenticated;
revoke all on function interno.registrar_cobro(text, text, text, text, boolean, numeric, timestamptz) from public, anon, authenticated;
