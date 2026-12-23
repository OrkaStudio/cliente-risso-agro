-- Planes en dólares, fundadores y estados nuevos (TASK-083; Lau, 18/12 y 22/12).
--
-- Reemplaza el precio único en pesos del 14/12 (nunca se publicó).
--
--   · Dos planes, mensual y anual, con precio en dólares: lista y fundador. En
--     pesos se cobra al dólar blue que guardó el servidor.
--   · Fundador: las primeras 100 cuentas que PAGAN. No se reserva antes. El que
--     aceptó el precio fundador lo paga aunque el cupo se llene en el medio.
--   · El lugar se conserva mientras se renueve, con los 7 días de gracia. Si no
--     se paga, se libera.
--   · El anual se paga de una vez (Mercado Pago o transferencia) y no se renueva
--     solo: a los 15 días o menos la cuenta está «por vencer».
--   · Con un comprobante sin revisar la cuenta no se pausa.

-- ── Precios ───────────────────────────────────────────────────────────────
drop function public.mi_plan();
drop function interno.preparar_suscripcion(uuid);
drop function interno.guardar_preapproval(uuid, text, text, text, numeric);
drop function interno.monto_de_cuenta(uuid);
drop function public.precio_de_lista();
drop table public.precio_plan;

create table public.precio_plan (
  plan text not null check (plan in ('mensual', 'anual')),
  tipo text not null check (tipo in ('lista', 'fundador')),
  desde timestamptz not null,
  usd numeric(10, 2) not null check (usd > 0),
  primary key (plan, tipo, desde)
);
comment on table public.precio_plan is 'Precio por cuenta en dólares. Rige la última fila de cada plan y tipo con desde <= now().';
alter table public.precio_plan enable row level security;
create policy precio_plan_lo_ve_cualquiera on public.precio_plan for select to authenticated using (true);
revoke insert, update, delete on public.precio_plan from anon, authenticated;

insert into public.precio_plan (plan, tipo, desde, usd) values
  ('mensual', 'lista',    '2026-12-01T00:00:00-03:00', 20),
  ('mensual', 'fundador', '2026-12-01T00:00:00-03:00', 15),
  ('anual',   'lista',    '2026-12-01T00:00:00-03:00', 200),
  ('anual',   'fundador', '2026-12-01T00:00:00-03:00', 150);

-- El blue (venta) que usa el cobro. Lo guarda el servidor, nunca la app.
create table interno.cotizacion (
  id bigint generated always as identity primary key,
  ars numeric(12, 2) not null check (ars > 0),
  fuente text not null,
  tomada_at timestamptz not null default now()
);
revoke all on interno.cotizacion from public, anon, authenticated;

create or replace function interno.guardar_cotizacion(p_ars numeric, p_fuente text)
returns void language sql security definer set search_path = ''
as $$ insert into interno.cotizacion (ars, fuente) values (p_ars, p_fuente) $$;

-- La última, si no es vieja: con más de 3 días no se cobra a ciegas (null).
create or replace function interno.cotizacion_vigente()
returns numeric language sql stable security definer set search_path = ''
as $$
  select ars from interno.cotizacion where tomada_at > now() - interval '3 days' order by tomada_at desc, id desc limit 1
$$;

create or replace function interno.usd_de_plan(p_plan text, p_tipo text)
returns numeric language sql stable security definer set search_path = ''
as $$
  select usd from public.precio_plan where plan = p_plan and tipo = p_tipo and desde <= now() order by desde desc limit 1
$$;

-- ── La suscripción ────────────────────────────────────────────────────────
alter table public.suscripcion
  drop column descuento_pct,
  add column plan text check (plan in ('mensual', 'anual')),
  -- 'mp_auto': se cobra solo. 'manual': se renueva a mano (el anual).
  add column metodo text check (metodo in ('mp_auto', 'manual')),
  -- El precio que vio al dejar la tarjeta: se respeta en el primer cobro.
  add column precio_aceptado text check (precio_aceptado in ('lista', 'fundador')),
  -- Cuándo armó la suscripción de Mercado Pago que está guardada.
  add column mp_preapproval_at timestamptz,
  add column fundador_at timestamptz,
  add column fundador_numero integer unique check (fundador_numero > 0),
  add constraint fundador_completo check ((fundador_at is null) = (fundador_numero is null));

-- ── Pagos de una vez: anual por Mercado Pago o por transferencia ─────────
create table public.orden_pago (
  id uuid primary key default gen_random_uuid(),
  empresa_id uuid not null references public.empresa (id) on delete cascade,
  medio text not null check (medio in ('mp_unico', 'transferencia')),
  plan text not null default 'anual' check (plan = 'anual'),
  tipo text not null check (tipo in ('lista', 'fundador')),
  usd numeric(10, 2) not null check (usd > 0),
  cotizacion numeric(12, 2) not null check (cotizacion > 0),
  monto numeric(12, 2) not null check (monto > 0),
  estado text not null default 'esperando' check (estado in ('esperando', 'en_revision', 'confirmada', 'rechazada')),
  -- El monto en pesos vale hasta acá (48 horas).
  vence_at timestamptz not null default now() + interval '48 hours',
  comprobante text,
  enviada_at timestamptz,
  resuelta_at timestamptz,
  resuelta_por text,
  -- Rechazada: no_se_lee, no_llego, monto (llegó menos), otra_cuenta, o lo que escriba el equipo.
  motivo text,
  -- Lo que ya llegó, si fue menos: queda a cuenta y transfiere sólo la diferencia (Lau, 23/12).
  monto_recibido numeric(12, 2) check (monto_recibido > 0),
  mp_payment_id text unique,
  created_at timestamptz not null default now(),
  check (estado <> 'en_revision' or (comprobante is not null and enviada_at is not null))
);
comment on table public.orden_pago is 'Pago único del plan anual: monto fijo por 48 horas, comprobante y cómo se resolvió. La escriben sólo las funciones.';
create index orden_pago_de_la_empresa on public.orden_pago (empresa_id, created_at desc);
-- Un solo comprobante en revisión por cuenta.
create unique index orden_pago_en_revision on public.orden_pago (empresa_id) where estado = 'en_revision';
alter table public.orden_pago enable row level security;
create policy orden_pago_del_dueno on public.orden_pago for select to authenticated
  using (exists (select 1 from public.miembro_empresa m where m.empresa_id = orden_pago.empresa_id and m.user_id = auth.uid() and m.rol = 'dueno'));
revoke insert, update, delete on public.orden_pago from anon, authenticated;

-- CBU, alias y titular: se cargan a mano en la base. NUNCA en el repo (es público).
create table interno.datos_transferencia (
  unica boolean primary key default true check (unica),
  cbu text not null,
  alias text not null,
  titular text not null
);
revoke all on interno.datos_transferencia from public, anon, authenticated;

-- «Mis pagos» junta los cobros mensuales y los pagos de una vez.
alter table public.pago
  alter column mp_cobro_id drop not null,
  alter column mp_preapproval_id drop not null,
  add column origen text not null default 'mp_suscripcion' check (origen in ('mp_suscripcion', 'mp_unico', 'transferencia')),
  add column plan text not null default 'mensual' check (plan in ('mensual', 'anual')),
  add column orden_id uuid unique references public.orden_pago (id) on delete cascade,
  add constraint pago_con_origen check ((origen = 'mp_suscripcion' and mp_cobro_id is not null) or (origen <> 'mp_suscripcion' and orden_id is not null));

-- Plata que entró o volvió de una forma que el sistema no resuelve solo: un pago
-- doble, una devolución, un contracargo. La mira el equipo; nunca pausa a nadie.
create table interno.cobro_a_revisar (
  id bigint generated always as identity primary key,
  empresa_id uuid not null references public.empresa (id) on delete cascade,
  motivo text not null check (motivo in ('pago_doble', 'mensual_despues_del_anual', 'devuelto', 'sobrante')),
  referencia text not null,
  monto numeric(12, 2),
  creado_at timestamptz not null default now(),
  resuelto_at timestamptz,
  nota text,
  unique (motivo, referencia)
);
revoke all on interno.cobro_a_revisar from public, anon, authenticated;

-- Pagó el año y quedó viva la suscripción mensual de antes. Si la armó DESPUÉS
-- de pagar el año, no sobra: eligió seguir por mes cuando termine.
create or replace function interno.suscripcion_sobra(s public.suscripcion)
returns boolean language sql stable security definer set search_path = ''
as $$
  select s.metodo = 'manual' and s.mp_preapproval_id is not null and exists (
    select 1 from public.orden_pago o
    where o.empresa_id = s.empresa_id and o.estado = 'confirmada' and o.resuelta_at > coalesce(s.mp_preapproval_at, '-infinity'::timestamptz))
$$;

-- ── Hasta cuándo anda y quién es fundador ────────────────────────────────
-- Lo pago, más la gracia. El que canceló el mensual a propósito no tiene
-- gracia: anda hasta el final de lo que pagó.
create or replace function interno.fin_de_lo_pago(s public.suscripcion)
returns timestamptz language sql stable set search_path = ''
as $$
  select s.pagado_hasta + case
    when s.metodo = 'manual' or s.mp_estado = 'authorized' then make_interval(days => public.dias_de_gracia())
    else interval '0' end
$$;

create or replace function interno.en_revision(p_empresa uuid)
returns boolean language sql stable security definer set search_path = ''
as $$ select exists (select 1 from public.orden_pago where empresa_id = p_empresa and estado = 'en_revision') $$;

-- El lugar sigue siendo suyo: lo pago (con su gracia) no terminó, o hay un
-- comprobante en revisión que mandó a tiempo. Durante los 30 días de una baja
-- el lugar no se libera, por si se arrepiente; al borrarse la cuenta, sí.
create or replace function interno.conserva_lugar(s public.suscripcion)
returns boolean language sql stable security definer set search_path = ''
as $$
  select s.fundador_at is not null and coalesce(
    interno.fin_de_lo_pago(s) > now()
    or exists (select 1 from public.orden_pago o where o.empresa_id = s.empresa_id and o.estado = 'en_revision' and o.enviada_at <= interno.fin_de_lo_pago(s)),
    false)
$$;

create or replace function interno.lugares_libres()
returns integer language sql stable security definer set search_path = ''
as $$ select greatest(0, 100 - count(*))::int from public.suscripcion s where interno.conserva_lugar(s) $$;

-- Qué precio le toca hoy a una cuenta.
create or replace function interno.tipo_de_precio(p_empresa uuid)
returns text language plpgsql stable security definer set search_path = ''
as $$
declare s public.suscripcion;
begin
  select * into s from public.suscripcion where empresa_id = p_empresa;
  if interno.conserva_lugar(s) then return 'fundador'; end if;
  -- Dejó la tarjeta con el precio fundador y todavía no se le cobró.
  if s.fundador_at is null and s.mp_estado = 'authorized' and s.precio_aceptado = 'fundador' then return 'fundador'; end if;
  return case when interno.lugares_libres() > 0 then 'fundador' else 'lista' end;
end;
$$;

-- Al entrar un pago. `p_aceptado`: el precio que se le mostró y pagó. Si era el
-- de fundador, entra aunque el cupo se haya llenado en el medio (Lau, 22/12).
-- Se llama ANTES de mover pagado_hasta: si no, un lugar perdido parecería vigente.
create or replace function interno.dar_lugar_de_fundador(p_empresa uuid, p_aceptado text)
returns void language plpgsql security definer set search_path = ''
as $$
declare s public.suscripcion;
begin
  -- De a uno: dos pagos a la vez no pueden tomar el mismo número.
  perform pg_advisory_xact_lock(hashtext('troppero_fundadores'));
  select * into s from public.suscripcion where empresa_id = p_empresa;
  if interno.conserva_lugar(s) then return; end if;
  -- Los lugares que se perdieron vuelven al cupo con su número. También el de esta
  -- cuenta: si vuelve pagando la lista, no lo recupera por tener otra vez un pago vigente.
  update public.suscripcion x set fundador_at = null, fundador_numero = null
  where x.fundador_at is not null and not interno.conserva_lugar(x);
  if p_aceptado is distinct from 'fundador' then return; end if;
  update public.suscripcion
  set fundador_at = now(),
      fundador_numero = (select min(n) from generate_series(1, (select count(*)::int + 1 from public.suscripcion where fundador_numero is not null)) n
                         where not exists (select 1 from public.suscripcion y where y.fundador_numero = n))
  where empresa_id = p_empresa;
end;
$$;

-- ── El estado ────────────────────────────────────────────────────────────
-- Suma a los del 14/12:
-- 'en_revision'  mandó un comprobante que el equipo todavía no resolvió.
-- 'por_vencer'   plan manual al que le quedan 15 días o menos.
-- Y 'pago_pendiente' vale también para el plan manual vencido.
create or replace function interno.estado_de_cuenta(p_empresa uuid)
returns text language plpgsql stable security definer set search_path = ''
as $$
declare s public.suscripcion;
begin
  if exists (select 1 from public.baja b where b.empresa_id = p_empresa and b.deshecha_at is null) then return 'baja'; end if;
  select * into s from public.suscripcion where empresa_id = p_empresa;
  -- No debería pasar (el trigger la crea). Ante la duda, no se bloquea.
  if not found then return 'sin_fecha'; end if;
  if s.exenta then return 'exenta'; end if;
  if interno.en_revision(p_empresa) then return 'en_revision'; end if;

  if s.pagado_hasta is not null then
    if s.pagado_hasta > now() then
      -- El que ya dejó la tarjeta para seguir por mes no tiene nada que renovar.
      return case when s.metodo = 'manual' and s.pagado_hasta <= now() + interval '15 days'
                       and not (s.mp_estado is not distinct from 'authorized' and not interno.suscripcion_sobra(s)) then 'por_vencer' else 'al_dia' end;
    end if;
    return case when interno.fin_de_lo_pago(s) > now() then 'pago_pendiente' else 'pausada' end;
  end if;

  if s.prueba_hasta is null then return 'sin_fecha'; end if;
  if now() < s.prueba_hasta then return 'prueba'; end if;
  -- Terminó la prueba con la tarjeta puesta y el primer cobro sin salir.
  if s.mp_estado = 'authorized' and now() < s.prueba_hasta + make_interval(days => public.dias_de_gracia()) then return 'pago_pendiente'; end if;
  return 'pausada';
end;
$$;

-- ── Lo que ve la app ─────────────────────────────────────────────────────
-- El mensual en pesos que le toca a la cuenta (lo usan los avisos).
create or replace function interno.monto_de_cuenta(p_empresa uuid)
returns numeric language sql stable security definer set search_path = ''
as $$ select round(interno.usd_de_plan('mensual', interno.tipo_de_precio(p_empresa)) * interno.cotizacion_vigente()) $$;

create or replace function public.mi_plan()
returns table (
  empresa_id uuid, estado text, plan text, metodo text, tipo_precio text,
  fundador_numero integer, lugares_libres integer,
  mensual_usd numeric, mensual numeric, mensual_lista_usd numeric, mensual_lista numeric,
  anual_usd numeric, anual numeric, anual_lista_usd numeric, anual_lista numeric,
  prueba_hasta timestamptz, pagado_hasta timestamptz, tope_para_pagar timestamptz,
  mp_estado text, payer_email text, transferencia boolean
)
language sql stable security definer set search_path = ''
as $$
  select s.empresa_id, interno.estado_de_cuenta(s.empresa_id), s.plan, s.metodo, t.tipo,
         case when interno.conserva_lugar(s) then s.fundador_numero end, interno.lugares_libres(),
         p.m, round(p.m * c.ars), p.ml, round(p.ml * c.ars),
         p.a, round(p.a * c.ars), p.al, round(p.al * c.ars),
         s.prueba_hasta, s.pagado_hasta,
         coalesce(interno.fin_de_lo_pago(s), s.prueba_hasta + case when s.mp_estado = 'authorized' then make_interval(days => public.dias_de_gracia()) else interval '0' end),
         s.mp_estado, s.payer_email, exists (select 1 from interno.datos_transferencia)
  from public.miembro_empresa mi
  join public.suscripcion s on s.empresa_id = mi.empresa_id
  cross join lateral (select interno.tipo_de_precio(s.empresa_id) as tipo) t
  cross join lateral (select interno.usd_de_plan('mensual', t.tipo) as m, interno.usd_de_plan('mensual', 'lista') as ml,
                             interno.usd_de_plan('anual', t.tipo) as a, interno.usd_de_plan('anual', 'lista') as al) p
  cross join lateral (select interno.cotizacion_vigente() as ars) c
  where mi.user_id = auth.uid() and mi.rol = 'dueno'
$$;

-- ── Mensual: suscribirse y cada cobro ────────────────────────────────────
create or replace function interno.preparar_suscripcion(p_user uuid)
returns table (empresa_id uuid, nombre text, monto numeric, tipo_precio text, prueba_hasta timestamptz, pagado_hasta timestamptz, exenta boolean, mp_preapproval_id text, mp_estado text)
language plpgsql stable security definer set search_path = ''
as $$
begin
  return query
  select e.id, e.nombre, interno.monto_de_cuenta(e.id), interno.tipo_de_precio(e.id), s.prueba_hasta, s.pagado_hasta, s.exenta, s.mp_preapproval_id, s.mp_estado
  from public.miembro_empresa m
  join public.empresa e on e.id = m.empresa_id
  join public.suscripcion s on s.empresa_id = e.id
  where m.user_id = p_user and m.rol = 'dueno';
  if not found then
    raise exception 'Sólo el dueño de la cuenta se puede suscribir.' using errcode = 'P0001';
  end if;
end;
$$;

create or replace function interno.guardar_preapproval(p_empresa uuid, p_preapproval text, p_estado text, p_email text, p_monto numeric, p_tipo text)
returns void language sql security definer set search_path = ''
as $$
  -- Si había perdido el lugar, acá empieza de nuevo: vale el precio que acepta ahora.
  update public.suscripcion s
  set fundador_at = case when interno.conserva_lugar(s) then s.fundador_at end,
      fundador_numero = case when interno.conserva_lugar(s) then s.fundador_numero end,
      mp_preapproval_id = p_preapproval, mp_preapproval_at = clock_timestamp(), mp_estado = p_estado, payer_email = p_email, monto = p_monto,
      precio_aceptado = p_tipo, cancelada_at = null, actualizado_at = now()
  where empresa_id = p_empresa
$$;

create or replace function interno.registrar_cobro(
  p_preapproval text, p_cobro text, p_payment text, p_estado text, p_aprobado boolean, p_monto numeric, p_fecha timestamptz
)
returns boolean language plpgsql security definer set search_path = ''
as $$
declare
  s public.suscripcion;
  v_antes timestamptz;
begin
  select * into s from public.suscripcion where mp_preapproval_id = p_preapproval for update;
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

  if p_estado in ('refunded', 'charged_back') then
    insert into interno.cobro_a_revisar (empresa_id, motivo, referencia, monto) values (s.empresa_id, 'devuelto', p_cobro, p_monto)
    on conflict do nothing;
  end if;

  -- Ya estaba aprobado: el aviso repetido no suma otro mes.
  if not p_aprobado or v_antes is not null then return false; end if;

  -- Si ya había perdido el lugar y Mercado Pago cobró tarde, sólo vuelve si queda cupo.
  perform interno.dar_lugar_de_fundador(s.empresa_id,
    case when s.fundador_at is null then s.precio_aceptado else interno.tipo_de_precio(s.empresa_id) end);
  -- Entró un mes después de haber pagado el año: no se pierde (se suma al final),
  -- sigue siendo anual y el equipo lo ve, por si hay que devolverlo.
  if interno.suscripcion_sobra(s) then
    insert into interno.cobro_a_revisar (empresa_id, motivo, referencia, monto) values (s.empresa_id, 'mensual_despues_del_anual', p_cobro, p_monto)
    on conflict do nothing;
    update public.suscripcion set pagado_hasta = greatest(pagado_hasta, now()) + interval '1 month', actualizado_at = now()
    where empresa_id = s.empresa_id;
    return true;
  end if;
  update public.suscripcion
  set pagado_hasta = greatest(
        coalesce(pagado_hasta, '-infinity'::timestamptz),
        coalesce(prueba_hasta, '-infinity'::timestamptz),
        coalesce(p_fecha, now())
      ) + interval '1 month',
      plan = 'mensual', metodo = 'mp_auto', actualizado_at = now()
  where empresa_id = s.empresa_id;
  return true;
end;
$$;

-- ── Anual: la orden, el comprobante y la confirmación ────────────────────
-- Con el monto fijo por 48 horas: si ya hay una que vale, devuelve esa misma.
create or replace function interno.crear_orden(p_user uuid, p_medio text)
returns public.orden_pago language plpgsql security definer set search_path = ''
as $$
declare
  s public.suscripcion;
  o public.orden_pago;
  v_tipo text;
  v_usd numeric;
  v_ars numeric := interno.cotizacion_vigente();
begin
  select x.* into s from public.miembro_empresa m join public.suscripcion x on x.empresa_id = m.empresa_id
  where m.user_id = p_user and m.rol = 'dueno' for update of x;
  if not found then raise exception 'Sólo el dueño de la cuenta puede pagar el plan.' using errcode = 'P0001'; end if;
  if s.exenta then raise exception 'Esta cuenta no paga.' using errcode = 'P0001'; end if;
  if exists (select 1 from public.baja b where b.empresa_id = s.empresa_id and b.deshecha_at is null) then
    raise exception 'La cuenta tiene la baja pedida. Deshacela antes de pagar.' using errcode = 'P0001';
  end if;
  if interno.en_revision(s.empresa_id) then
    raise exception 'Ya estamos revisando tu comprobante.' using errcode = 'P0001';
  end if;
  if v_ars is null then raise exception 'No pudimos calcular el precio en pesos. Probá de nuevo en un rato.' using errcode = 'P0001'; end if;

  -- Le faltó una parte: sigue con esa orden, al precio de esa orden, hasta completarla.
  if p_medio = 'transferencia' then
    select x.* into o from public.orden_pago x
    where x.empresa_id = s.empresa_id and x.medio = 'transferencia' and x.estado = 'rechazada' and x.monto_recibido < x.monto
      and not exists (select 1 from public.pago g where g.empresa_id = x.empresa_id and g.aprobado_at > x.resuelta_at)
    order by x.created_at desc limit 1;
    if found then return o; end if;
  end if;

  select * into o from public.orden_pago
  where empresa_id = s.empresa_id and medio = p_medio and estado = 'esperando' and vence_at > now()
  order by created_at desc limit 1;
  if found then return o; end if;

  v_tipo := interno.tipo_de_precio(s.empresa_id);
  v_usd := interno.usd_de_plan('anual', v_tipo);
  insert into public.orden_pago (empresa_id, medio, tipo, usd, cotizacion, monto)
  values (s.empresa_id, p_medio, v_tipo, v_usd, v_ars, round(v_usd * v_ars)) returning * into o;
  return o;
end;
$$;

create or replace function public.pagar_por_transferencia()
returns table (orden_id uuid, monto numeric, usd numeric, vence_at timestamptz, cbu text, alias text, titular text, recibido numeric)
language plpgsql security definer set search_path = ''
as $$
declare
  o public.orden_pago;
  d interno.datos_transferencia;
begin
  select * into d from interno.datos_transferencia;
  if not found then raise exception 'La transferencia todavía no está disponible.' using errcode = 'P0001'; end if;
  o := interno.crear_orden(auth.uid(), 'transferencia');
  -- `monto` es lo que tiene que transferir ahora: todo, o la diferencia.
  return query select o.id, o.monto - coalesce(o.monto_recibido, 0), o.usd, o.vence_at, d.cbu, d.alias, d.titular, o.monto_recibido;
end;
$$;

create or replace function public.mandar_comprobante(p_orden uuid, p_archivo text)
returns void language plpgsql security definer set search_path = ''
as $$
declare o public.orden_pago;
begin
  select x.* into o from public.orden_pago x
  join public.miembro_empresa m on m.empresa_id = x.empresa_id and m.user_id = auth.uid() and m.rol = 'dueno'
  where x.id = p_orden and x.medio = 'transferencia' for update of x;
  if not found then raise exception 'No encontramos ese pago.' using errcode = 'P0001'; end if;
  if o.estado = 'en_revision' then return; end if;
  if o.estado = 'confirmada' then raise exception 'Ese pago ya está confirmado.' using errcode = 'P0001'; end if;
  if split_part(p_archivo, '/', 1) <> o.empresa_id::text then raise exception 'Ese archivo no es de tu cuenta.' using errcode = 'P0001'; end if;
  -- Rechazado: puede mandar otro para la misma orden. Lo que ya llegó sigue a cuenta.
  update public.orden_pago
  set estado = 'en_revision', comprobante = p_archivo, enviada_at = now(), resuelta_at = null, resuelta_por = null, motivo = null
  where id = p_orden;
end;
$$;

-- La confirma el primero del equipo que la ve: la segunda vez devuelve false.
create or replace function interno.resolver_orden(p_orden uuid, p_aprobada boolean, p_por text, p_motivo text default null, p_mp_payment text default null, p_recibido numeric default null)
returns boolean language plpgsql security definer set search_path = ''
as $$
declare
  o public.orden_pago;
  s public.suscripcion;
  v_ref timestamptz;
  -- `p_recibido` es lo que llegó en esta transferencia; se suma a lo que ya estaba a cuenta.
  v_llego numeric;
begin
  select * into o from public.orden_pago where id = p_orden for update;
  if not found then raise exception 'No existe la orden %', p_orden; end if;
  -- La misma orden pagada dos veces: no suma otro año, pero alguien lo tiene que devolver.
  if o.estado = 'confirmada' and p_aprobada and p_mp_payment is not null and p_mp_payment is distinct from o.mp_payment_id then
    insert into interno.cobro_a_revisar (empresa_id, motivo, referencia, monto) values (o.empresa_id, 'pago_doble', p_mp_payment, o.monto)
    on conflict do nothing;
  end if;
  if o.estado in ('confirmada', 'rechazada') and not (o.medio = 'mp_unico' and o.estado = 'rechazada') then return false; end if;
  if o.medio = 'transferencia' and o.estado <> 'en_revision' then raise exception 'La orden % no tiene comprobante', p_orden; end if;

  v_llego := case when p_recibido is null then o.monto_recibido else coalesce(o.monto_recibido, 0) + p_recibido end;
  if not p_aprobada and p_motivo = 'monto' then
    if p_recibido is null then raise exception 'Falta cuánto llegó'; end if;
    if v_llego >= o.monto then raise exception 'Con lo que llegó ya está completo: hay que confirmarlo'; end if;
  end if;
  if p_aprobada and p_recibido is not null and v_llego > o.monto then
    insert into interno.cobro_a_revisar (empresa_id, motivo, referencia, monto) values (o.empresa_id, 'sobrante', o.id::text, v_llego - o.monto)
    on conflict do nothing;
  end if;
  -- Pagó por otro lado teniendo una parte ya transferida: esa parte hay que devolverla.
  if p_aprobada then
    insert into interno.cobro_a_revisar (empresa_id, motivo, referencia, monto)
    select x.empresa_id, 'sobrante', x.id::text, x.monto_recibido from public.orden_pago x
    where x.empresa_id = o.empresa_id and x.id <> o.id and x.estado = 'rechazada' and x.monto_recibido > 0
    on conflict do nothing;
  end if;

  select * into s from public.suscripcion where empresa_id = o.empresa_id for update;
  -- Con el comprobante en revisión todavía: conserva el lugar si lo mandó a tiempo.
  if p_aprobada then perform interno.dar_lugar_de_fundador(o.empresa_id, o.tipo); end if;

  update public.orden_pago
  set estado = case when p_aprobada then 'confirmada' else 'rechazada' end,
      resuelta_at = clock_timestamp(), resuelta_por = p_por, motivo = p_motivo, monto_recibido = v_llego, mp_payment_id = coalesce(p_mp_payment, mp_payment_id)
  where id = p_orden;
  if not p_aprobada then return true; end if;

  -- Dos dueños que pagan el año a la vez, o tarjeta y transferencia: valen los dos años, y se avisa.
  if exists (select 1 from public.pago where empresa_id = o.empresa_id and plan = 'anual' and estado = 'approved' and aprobado_at > now() - interval '15 days') then
    insert into interno.cobro_a_revisar (empresa_id, motivo, referencia, monto) values (o.empresa_id, 'pago_doble', o.id::text, o.monto)
    on conflict do nothing;
  end if;

  -- Cuenta el día que pagó, no el que lo revisamos.
  v_ref := coalesce(o.enviada_at, now());
  insert into public.pago (empresa_id, origen, plan, orden_id, mp_payment_id, estado, monto, fecha, aprobado_at)
  values (o.empresa_id, o.medio, 'anual', o.id, p_mp_payment, 'approved', o.monto, v_ref, now());

  -- El período nuevo arranca cuando termina el anterior: no pierde días.
  update public.suscripcion
  set pagado_hasta = (case when interno.fin_de_lo_pago(s) > v_ref then s.pagado_hasta
                           else greatest(v_ref, coalesce(s.prueba_hasta, v_ref)) end) + interval '1 year',
      plan = 'anual', metodo = 'manual', actualizado_at = now()
  where empresa_id = o.empresa_id;
  return true;
end;
$$;

-- Se arrepintió (10 días, ley 24.240) y se le devolvió la plata. La cuenta queda
-- como antes de ese pago; sin otro pago vigente, pierde el lugar de fundador
-- (Lau, 22/12). La devolución en sí la hace el equipo, antes de llamar a esto.
create or replace function interno.registrar_arrepentimiento(p_pago bigint)
returns boolean language plpgsql security definer set search_path = ''
as $$
declare
  p public.pago;
  s public.suscripcion;
  v_quedan boolean;
begin
  select * into p from public.pago where id = p_pago for update;
  if not found then raise exception 'No existe el pago %', p_pago; end if;
  if p.estado = 'refunded' then return false; end if;
  if p.aprobado_at is null then raise exception 'El pago % no está aprobado', p_pago; end if;
  select * into s from public.suscripcion where empresa_id = p.empresa_id for update;
  -- Si no, Mercado Pago le vuelve a cobrar el mes que viene.
  if s.mp_estado = 'authorized' then raise exception 'Primero hay que cancelar la suscripción en Mercado Pago'; end if;

  update public.pago set estado = 'refunded', actualizado_at = now() where id = p_pago;
  v_quedan := exists (select 1 from public.pago where empresa_id = p.empresa_id and aprobado_at is not null and estado = 'approved')
    and s.pagado_hasta - case p.plan when 'anual' then interval '1 year' else interval '1 month' end > now();
  if v_quedan then
    update public.suscripcion
    set pagado_hasta = pagado_hasta - case p.plan when 'anual' then interval '1 year' else interval '1 month' end, actualizado_at = now()
    where empresa_id = p.empresa_id;
  else
    -- Sin pago: si le quedan días de prueba, los usa; si no, queda pausada.
    update public.suscripcion
    set pagado_hasta = null, plan = null, metodo = null, precio_aceptado = null, fundador_at = null, fundador_numero = null, actualizado_at = now()
    where empresa_id = p.empresa_id;
  end if;
  return true;
end;
$$;

-- Mensual que pagó el año: la suscripción de Mercado Pago sobra. La corta mp-cancelar.
create or replace function interno.suscripciones_a_cancelar()
returns table (empresa_id uuid, mp_preapproval_id text)
language sql stable security definer set search_path = ''
as $$
  select s.empresa_id, s.mp_preapproval_id
  from public.suscripcion s
  where s.mp_preapproval_id is not null
    and s.mp_estado in ('pending', 'authorized', 'paused')
    and (exists (select 1 from public.baja b where b.empresa_id = s.empresa_id and b.deshecha_at is null)
         or interno.suscripcion_sobra(s))
  limit 50
$$;

-- ── El archivo del comprobante ───────────────────────────────────────────
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('comprobantes-plan', 'comprobantes-plan', false, 10485760, array['image/jpeg', 'image/png', 'image/webp', 'image/heic', 'application/pdf'])
on conflict (id) do nothing;
create policy comprobante_plan_lo_sube_el_dueno on storage.objects for insert to authenticated
  with check (bucket_id = 'comprobantes-plan' and exists (
    select 1 from public.miembro_empresa m where m.user_id = auth.uid() and m.rol = 'dueno' and m.empresa_id::text = split_part(name, '/', 1)));
create policy comprobante_plan_lo_ve_el_dueno on storage.objects for select to authenticated
  using (bucket_id = 'comprobantes-plan' and exists (
    select 1 from public.miembro_empresa m where m.user_id = auth.uid() and m.rol = 'dueno' and m.empresa_id::text = split_part(name, '/', 1)));

-- ── Permisos ─────────────────────────────────────────────────────────────
revoke all on function public.mi_plan(), public.pagar_por_transferencia(), public.mandar_comprobante(uuid, text) from public, anon;
grant execute on function public.mi_plan(), public.pagar_por_transferencia(), public.mandar_comprobante(uuid, text) to authenticated;
revoke all on function
  interno.guardar_cotizacion(numeric, text), interno.cotizacion_vigente(), interno.usd_de_plan(text, text),
  interno.fin_de_lo_pago(public.suscripcion), interno.en_revision(uuid), interno.suscripcion_sobra(public.suscripcion), interno.conserva_lugar(public.suscripcion),
  interno.lugares_libres(), interno.tipo_de_precio(uuid), interno.dar_lugar_de_fundador(uuid, text),
  interno.monto_de_cuenta(uuid), interno.preparar_suscripcion(uuid),
  interno.guardar_preapproval(uuid, text, text, text, numeric, text),
  interno.crear_orden(uuid, text), interno.registrar_arrepentimiento(bigint), interno.resolver_orden(uuid, boolean, text, text, text, numeric)
  from public, anon, authenticated;
