-- El estado de cada cuenta para el cobro (COB-01, TRO-94; Lau, 14/12).
--
-- Troppero se paga por cuenta (empresa), con un precio fijo por mes. Los
-- primeros 30 días desde que se crea la cuenta son gratis y sin tarjeta. Al
-- terminar, si no se suscribió, la cuenta queda pausada: no se carga nada (eso
-- lo hace cumplir COB-02) y la app muestra la pantalla para pagar o pedir la
-- copia de los datos (COB-03). Las cuentas que ya existían tienen 30 días desde
-- el lanzamiento: hasta entonces no tienen fecha y andan como siempre.
--
-- Un solo lugar decide el estado: `estado_cuenta(empresa)`. La app, el bot y
-- los avisos le preguntan a esa función, nunca calculan por su cuenta.
--
-- Plan: «Troppero: prueba de 30 días, bloqueo y pago con Mercado Pago» (14/12).

-- ── La suscripción de cada cuenta ─────────────────────────────────────────
create table public.suscripcion (
  empresa_id uuid primary key references public.empresa (id) on delete cascade,
  -- Hasta cuándo es gratis. Se guarda (no se calcula) para poder estirarla a
  -- mano. null = todavía no arrancó: las cuentas de antes del lanzamiento.
  prueba_hasta timestamptz,
  -- No paga nunca: Risso Agro, cuentas de prueba, E2E. Se marca a mano.
  exenta boolean not null default false,
  -- Precio de fundador: se guarda el porcentaje, no el monto, para que siga
  -- valiendo cuando cambie el precio de lista.
  descuento_pct numeric(5, 2) not null default 0 check (descuento_pct >= 0 and descuento_pct < 100),
  -- Mercado Pago (COB-05 y COB-06).
  mp_preapproval_id text unique,
  mp_estado text check (mp_estado in ('pending', 'authorized', 'paused', 'cancelled')),
  payer_email text,
  monto numeric(12, 2) check (monto > 0),
  -- Hasta cuándo está pago: lo mueve cada cobro aprobado (o Orka, a mano, para
  -- un pago anual por transferencia).
  pagado_hasta timestamptz,
  cancelada_at timestamptz,
  created_at timestamptz not null default now(),
  actualizado_at timestamptz not null default now()
);

comment on table public.suscripcion is
  'Una por cuenta: prueba gratis, exención, descuento y estado de Mercado Pago. La escriben sólo las funciones (COB-01).';

alter table public.suscripcion enable row level security;

-- La ve el dueño de la cuenta. Nadie la escribe desde la app: sólo las
-- funciones y el rol de servicio (el webhook de Mercado Pago).
create policy suscripcion_del_dueno on public.suscripcion
  for select to authenticated
  using (exists (
    select 1 from public.miembro_empresa m
    where m.empresa_id = suscripcion.empresa_id and m.user_id = auth.uid() and m.rol = 'dueno'
  ));

revoke insert, update, delete on public.suscripcion from anon, authenticated;

-- ── Cada cuenta nueva arranca con 30 días gratis ─────────────────────────
create or replace function public.suscripcion_al_crear_empresa()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.suscripcion (empresa_id, prueba_hasta)
  values (new.id, new.created_at + interval '30 days')
  on conflict (empresa_id) do nothing;
  return new;
end;
$$;

create trigger empresa_crea_suscripcion
  after insert on public.empresa
  for each row execute function public.suscripcion_al_crear_empresa();

-- Las que ya existen: sin fecha. Andan como siempre hasta el lanzamiento.
insert into public.suscripcion (empresa_id, prueba_hasta)
select id, null from public.empresa
on conflict (empresa_id) do nothing;

-- ── El estado ────────────────────────────────────────────────────────────
-- Días que la cuenta sigue andando después de un cobro que no salió, mientras
-- Mercado Pago lo reintenta (propuesta del plan: 7).
create or replace function public.dias_de_gracia()
returns integer
language sql
immutable
set search_path = ''
as $$ select 7 $$;

-- 'baja'           hay una baja en curso (manda la baja, como hoy).
-- 'exenta'         no paga nunca.
-- 'al_dia'         hay un pago que cubre hoy.
-- 'pago_pendiente' venció lo pago (o la prueba) con la suscripción activa en
--                  Mercado Pago y todavía no pasaron los días de gracia.
-- 'prueba'         dentro de los 30 días gratis.
-- 'sin_fecha'      cuenta de antes del lanzamiento: anda como siempre.
-- 'pausada'        nada de lo anterior: no se puede cargar.
--
-- `interno.estado_de_cuenta` no mira quién pregunta: la usan las funciones y
-- los triggers de la base (COB-02) y el bot. La app usa `estado_cuenta`, que a
-- quien no es de la cuenta le devuelve null.
create or replace function interno.estado_de_cuenta(p_empresa uuid)
returns text
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  s public.suscripcion;
  v_gracia interval := make_interval(days => public.dias_de_gracia());
begin
  if exists (select 1 from public.baja b where b.empresa_id = p_empresa and b.deshecha_at is null) then
    return 'baja';
  end if;

  select * into s from public.suscripcion where empresa_id = p_empresa;
  if not found then
    -- No debería pasar (el trigger la crea). Ante la duda, no se bloquea.
    return 'sin_fecha';
  end if;

  if s.exenta then
    return 'exenta';
  end if;

  if s.pagado_hasta is not null and s.pagado_hasta > now() then
    return 'al_dia';
  end if;

  -- Venció lo pago: si la suscripción sigue activa, Mercado Pago reintenta.
  if s.pagado_hasta is not null then
    if s.mp_estado = 'authorized' and now() < s.pagado_hasta + v_gracia then
      return 'pago_pendiente';
    end if;
    return 'pausada';
  end if;

  if s.prueba_hasta is null then
    return 'sin_fecha';
  end if;

  if now() < s.prueba_hasta then
    return 'prueba';
  end if;

  -- Terminó la prueba con la suscripción ya autorizada y el primer cobro
  -- todavía sin salir.
  if s.mp_estado = 'authorized' and now() < s.prueba_hasta + v_gracia then
    return 'pago_pendiente';
  end if;

  return 'pausada';
end;
$$;

revoke all on function interno.estado_de_cuenta(uuid) from public, anon, authenticated;

create or replace function public.estado_cuenta(p_empresa uuid)
returns text
language sql
stable
security definer
set search_path = ''
as $$
  select case
    when auth.uid() is null or exists (
      select 1 from public.miembro_empresa m where m.empresa_id = p_empresa and m.user_id = auth.uid()
    ) then interno.estado_de_cuenta(p_empresa)
  end
$$;

create or replace function public.cuenta_habilitada(p_empresa uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(public.estado_cuenta(p_empresa), 'pausada') <> 'pausada'
$$;

revoke all on function public.estado_cuenta(uuid) from public, anon;
revoke all on function public.cuenta_habilitada(uuid) from public, anon;
grant execute on function public.estado_cuenta(uuid) to authenticated;
grant execute on function public.cuenta_habilitada(uuid) to authenticated;

-- ── El lanzamiento ───────────────────────────────────────────────────────
-- Lau, 14/12: las cuentas que ya existen tienen 30 días desde el lanzamiento.
-- Lo corre Orka una vez, el día que se lanza (rol de servicio). Devuelve
-- cuántas cuentas arrancaron la prueba.
create or replace function public.arrancar_prueba_de_cuentas_viejas(p_desde timestamptz default now())
returns integer
language sql
security definer
set search_path = ''
as $$
  with arrancadas as (
    update public.suscripcion
    set prueba_hasta = p_desde + interval '30 days', actualizado_at = now()
    where prueba_hasta is null and not exenta
    returning 1
  )
  select count(*)::int from arrancadas
$$;

revoke all on function public.arrancar_prueba_de_cuentas_viejas(timestamptz) from public, anon, authenticated;
