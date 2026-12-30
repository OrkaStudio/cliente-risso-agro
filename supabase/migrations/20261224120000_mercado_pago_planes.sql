-- Mercado Pago de punta a punta y los avisos que faltaban (TASK-083, 24/12).
--
--   · Por mes: la función crea un plan de Mercado Pago por cada intento y da su link. No hace falta
--     el mail. La suscripción nace cuando pone la tarjeta: ahí reemplaza a la anterior.
--   · El monto en pesos del mes se fija 3 días antes de cada cobro: es el que dice el aviso.
--   · El año por Mercado Pago se confirma solo.
--   · Un cobro que todavía no salió, el día que toca, no es un pago pendiente.

-- ── Los links y las suscripciones de antes ───────────────────────────────
create table interno.mp_plan (
  id text primary key,
  empresa_id uuid not null references public.empresa (id) on delete cascade,
  tipo text not null check (tipo in ('lista', 'fundador')),
  monto numeric(12, 2) not null check (monto > 0),
  creado_at timestamptz not null default now(),
  usado_at timestamptz,
  cerrado_at timestamptz
);
-- Las que dejaron de ser la de la cuenta (cambió la tarjeta, volvió a suscribirse). Se cancelan, y si
-- Mercado Pago alcanzó a cobrar una, ese pago igual se reconoce.
create table interno.mp_reemplazada (
  preapproval_id text primary key,
  empresa_id uuid not null references public.empresa (id) on delete cascade,
  creado_at timestamptz not null default now(),
  cancelada_at timestamptz
);
revoke all on interno.mp_plan, interno.mp_reemplazada from public, anon, authenticated;

-- El vencimiento para el que ya se fijó `monto`.
alter table public.suscripcion add column monto_fijo_para timestamptz;
-- A quién del equipo ya se le avisó.
alter table interno.cobro_a_revisar add column avisado_a text[] not null default '{}';

create or replace function interno.guardar_plan_mp(p_plan text, p_empresa uuid, p_monto numeric, p_tipo text)
returns void language sql security definer set search_path = ''
as $$ insert into interno.mp_plan (id, empresa_id, monto, tipo) values (p_plan, p_empresa, p_monto, p_tipo) $$;

-- Lo que Mercado Pago dice hoy de una suscripción. Se puede repetir.
create or replace function interno.registrar_suscripcion(p_preapproval text, p_plan text, p_estado text)
returns text language plpgsql security definer set search_path = ''
as $$
declare
  pl interno.mp_plan;
  s public.suscripcion;
begin
  select * into pl from interno.mp_plan where id = p_plan;
  if found then perform 1 from public.suscripcion where empresa_id = pl.empresa_id for update; end if;
  if exists (select 1 from interno.mp_reemplazada where preapproval_id = p_preapproval) then
    if p_estado = 'cancelled' then update interno.mp_reemplazada set cancelada_at = coalesce(cancelada_at, now()) where preapproval_id = p_preapproval; end if;
    return 'reemplazada';
  end if;
  if interno.registrar_estado_preapproval(p_preapproval, null, p_estado) then return 'estado'; end if;
  if pl.id is null then return 'ajena'; end if;
  if p_estado <> 'authorized' then return 'sin_tarjeta'; end if;

  select * into s from public.suscripcion where empresa_id = pl.empresa_id;
  if s.mp_preapproval_id is not null then
    insert into interno.mp_reemplazada (preapproval_id, empresa_id, cancelada_at)
    values (s.mp_preapproval_id, s.empresa_id, case when s.mp_estado = 'cancelled' then now() end) on conflict do nothing;
  end if;
  perform interno.guardar_preapproval(pl.empresa_id, p_preapproval, 'authorized', null, pl.monto, pl.tipo);
  -- Un link de antes de fijar el monto: se vuelve a fijar.
  if pl.monto is distinct from s.monto then
    update public.suscripcion set monto_fijo_para = null where empresa_id = pl.empresa_id;
  end if;
  update interno.mp_plan set usado_at = now() where id = pl.id;
  return 'alta';
end;
$$;

-- Links que nadie usó: el precio y los días gratis ya son viejos.
create or replace function interno.planes_mp_a_cerrar()
returns table (id text) language sql stable security definer set search_path = ''
as $$ select id from interno.mp_plan where usado_at is null and cerrado_at is null and creado_at < now() - interval '48 hours' order by creado_at limit 50 $$;
create or replace function interno.cerrar_plan_mp(p_plan text)
returns void language sql security definer set search_path = ''
as $$ update interno.mp_plan set cerrado_at = now() where id = p_plan $$;

-- Las que sobran: baja en curso, pagó el año, o la cuenta ya tiene otra.
create or replace function interno.suscripciones_a_cancelar()
returns table (empresa_id uuid, mp_preapproval_id text)
language sql stable security definer set search_path = ''
as $$
  (select r.empresa_id, r.preapproval_id from interno.mp_reemplazada r where r.cancelada_at is null
   union all
   select s.empresa_id, s.mp_preapproval_id
   from public.suscripcion s
   where s.mp_preapproval_id is not null
     and s.mp_estado in ('pending', 'authorized', 'paused')
     and (exists (select 1 from public.baja b where b.empresa_id = s.empresa_id and b.deshecha_at is null)
          or interno.suscripcion_sobra(s)))
  limit 50
$$;

-- ── El monto del próximo mes ─────────────────────────────────────────────
create or replace function interno.proximo_cobro(s public.suscripcion)
returns timestamptz language sql immutable set search_path = ''
as $$ select coalesce(s.pagado_hasta, s.prueba_hasta) $$;

-- El que ya se fijó para el próximo cobro, o null.
create or replace function interno.monto_fijado(s public.suscripcion)
returns numeric language sql stable set search_path = ''
as $$ select case when s.mp_estado = 'authorized' and s.monto_fijo_para = interno.proximo_cobro(s) then s.monto end $$;

create or replace function interno.montos_a_fijar()
returns table (mp_preapproval_id text, monto numeric, vence timestamptz)
language sql stable security definer set search_path = ''
as $$
  select s.mp_preapproval_id, m.monto, interno.proximo_cobro(s)
  from public.suscripcion s
  cross join lateral (select interno.monto_de_cuenta(s.empresa_id) as monto) m
  where s.mp_estado = 'authorized' and not s.exenta
    and interno.proximo_cobro(s) > now() and interno.proximo_cobro(s) <= now() + interval '3 days'
    and s.monto_fijo_para is distinct from interno.proximo_cobro(s)
    and m.monto is not null and not interno.suscripcion_sobra(s)
    and not exists (select 1 from public.baja b where b.empresa_id = s.empresa_id and b.deshecha_at is null)
  limit 200
$$;
create or replace function interno.fijar_monto(p_preapproval text, p_monto numeric, p_vence timestamptz)
returns void language sql security definer set search_path = ''
as $$ update public.suscripcion set monto = p_monto, monto_fijo_para = p_vence, actualizado_at = now() where mp_preapproval_id = p_preapproval $$;

create or replace function interno.preparar_suscripcion(p_user uuid)
returns table (empresa_id uuid, nombre text, monto numeric, tipo_precio text, prueba_hasta timestamptz, pagado_hasta timestamptz, exenta boolean, mp_preapproval_id text, mp_estado text)
language plpgsql stable security definer set search_path = ''
as $$
begin
  return query
  -- Si ya le avisamos cuánto se le cobra, cambiar la tarjeta no cambia el monto.
  select e.id, e.nombre, coalesce(interno.monto_fijado(s), interno.monto_de_cuenta(e.id)), interno.tipo_de_precio(e.id), s.prueba_hasta, s.pagado_hasta, s.exenta, s.mp_preapproval_id, s.mp_estado
  from public.miembro_empresa m
  join public.empresa e on e.id = m.empresa_id
  join public.suscripcion s on s.empresa_id = e.id
  where m.user_id = p_user and m.rol = 'dueno';
  if not found then
    raise exception 'Sólo el dueño de la cuenta se puede suscribir.' using errcode = 'P0001';
  end if;
end;
$$;

-- ── El estado ────────────────────────────────────────────────────────────
-- Mercado Pago pausa solo una suscripción que no puede cobrar: tiene los mismos 7 días.
create or replace function interno.fin_de_lo_pago(s public.suscripcion)
returns timestamptz language sql stable set search_path = ''
as $$
  select s.pagado_hasta + case
    when s.metodo = 'manual' or s.mp_estado in ('authorized', 'paused') then make_interval(days => public.dias_de_gracia())
    else interval '0' end
$$;

-- Llegó el día, o recién puso la tarjeta para volver, y Mercado Pago todavía no cobró ni rechazó:
-- puede tardar unas horas. No es una deuda, y si no se dijera, pagaría dos veces.
-- Los días gratis van enteros y cuentan desde que pone la tarjeta: si usó el link un día después,
-- el primer cobro sale un día (y hasta otro más) después.
create or replace function interno.por_cobrarse(s public.suscripcion)
returns boolean language sql stable security definer set search_path = ''
as $$
  select s.mp_estado is not distinct from 'authorized' and not interno.suscripcion_sobra(s)
    and not exists (select 1 from public.pago g where g.empresa_id = s.empresa_id and g.aprobado_at is null and g.mp_preapproval_id = s.mp_preapproval_id
                    and g.actualizado_at > interno.proximo_cobro(s) - interval '1 day' and g.estado in ('rejected', 'cancelled', 'recycling'))
    and now() < interval '36 hours' + greatest(
      interno.proximo_cobro(s) + case when exists (select 1 from public.pago g where g.mp_preapproval_id = s.mp_preapproval_id) then interval '0' else coalesce(
        (select p.usado_at - p.creado_at + interval '1 day' from interno.mp_plan p where p.empresa_id = s.empresa_id and p.usado_at is not null order by p.usado_at desc limit 1), interval '0') end,
      case when not exists (select 1 from public.pago g where g.mp_preapproval_id = s.mp_preapproval_id) then s.mp_preapproval_at end)
$$;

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
    if interno.por_cobrarse(s) then return 'al_dia'; end if;
    return case when interno.fin_de_lo_pago(s) > now() then 'pago_pendiente' else 'pausada' end;
  end if;

  if s.prueba_hasta is null then return 'sin_fecha'; end if;
  if now() < s.prueba_hasta or interno.por_cobrarse(s) then return 'prueba'; end if;
  -- Terminó la prueba con la tarjeta puesta y el primer cobro sin salir.
  if s.mp_estado in ('authorized', 'paused') and now() < s.prueba_hasta + make_interval(days => public.dias_de_gracia()) then return 'pago_pendiente'; end if;
  return 'pausada';
end;
$$;

-- Suma `proximo_monto` (el que ya se fijó) y `tarjeta_desde` (para saber que la cambió).
drop function public.mi_plan();
create function public.mi_plan()
returns table (
  empresa_id uuid, estado text, plan text, metodo text, tipo_precio text,
  fundador_numero integer, lugares_libres integer,
  mensual_usd numeric, mensual numeric, mensual_lista_usd numeric, mensual_lista numeric,
  anual_usd numeric, anual numeric, anual_lista_usd numeric, anual_lista numeric,
  prueba_hasta timestamptz, pagado_hasta timestamptz, tope_para_pagar timestamptz,
  mp_estado text, transferencia boolean, proximo_monto numeric, tarjeta_desde timestamptz
)
language sql stable security definer set search_path = ''
as $$
  select s.empresa_id, interno.estado_de_cuenta(s.empresa_id), s.plan, s.metodo, t.tipo,
         case when interno.conserva_lugar(s) then s.fundador_numero end, interno.lugares_libres(),
         p.m, round(p.m * c.ars), p.ml, round(p.ml * c.ars),
         p.a, round(p.a * c.ars), p.al, round(p.al * c.ars),
         s.prueba_hasta, s.pagado_hasta,
         coalesce(interno.fin_de_lo_pago(s), s.prueba_hasta + case when s.mp_estado in ('authorized', 'paused') then make_interval(days => public.dias_de_gracia()) else interval '0' end),
         s.mp_estado, exists (select 1 from interno.datos_transferencia), interno.monto_fijado(s), s.mp_preapproval_at
  from public.miembro_empresa mi
  join public.suscripcion s on s.empresa_id = mi.empresa_id
  cross join lateral (select interno.tipo_de_precio(s.empresa_id) as tipo) t
  cross join lateral (select interno.usd_de_plan('mensual', t.tipo) as m, interno.usd_de_plan('mensual', 'lista') as ml,
                             interno.usd_de_plan('anual', t.tipo) as a, interno.usd_de_plan('anual', 'lista') as al) p
  cross join lateral (select interno.cotizacion_vigente() as ars) c
  where mi.user_id = auth.uid() and mi.rol = 'dueno'
$$;

-- ── Los cobros ───────────────────────────────────────────────────────────
create or replace function interno.registrar_cobro(
  p_preapproval text, p_cobro text, p_payment text, p_estado text, p_aprobado boolean, p_monto numeric, p_fecha timestamptz
)
returns boolean language plpgsql security definer set search_path = ''
as $$
declare
  s public.suscripcion;
  v_antes timestamptz;
begin
  select x.* into s from public.suscripcion x
  where x.empresa_id = coalesce((select y.empresa_id from public.suscripcion y where y.mp_preapproval_id = p_preapproval),
                                (select r.empresa_id from interno.mp_reemplazada r where r.preapproval_id = p_preapproval)) for update;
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

  -- Había transferido una parte del año y al final paga por mes: esa parte hay que devolverla.
  insert into interno.cobro_a_revisar (empresa_id, motivo, referencia, monto)
  select o.empresa_id, 'sobrante', o.id::text, o.monto_recibido from public.orden_pago o
  where o.empresa_id = s.empresa_id and o.estado = 'rechazada' and o.monto_recibido > 0
  on conflict do nothing;
  -- La tarjeta vieja y la nueva cobraron el mismo mes: valen los dos, y se avisa.
  if exists (select 1 from public.pago g where g.empresa_id = s.empresa_id and g.origen = 'mp_suscripcion' and g.mp_cobro_id <> p_cobro
             and g.mp_preapproval_id <> p_preapproval and g.estado = 'approved' and g.aprobado_at > now() - interval '15 days') then
    insert into interno.cobro_a_revisar (empresa_id, motivo, referencia, monto) values (s.empresa_id, 'pago_doble', p_cobro, p_monto)
    on conflict do nothing;
  end if;

  -- Si ya había perdido el lugar y Mercado Pago cobró tarde, sólo vuelve si queda cupo.
  perform interno.dar_lugar_de_fundador(s.empresa_id,
    case when s.fundador_at is null then s.precio_aceptado else interno.tipo_de_precio(s.empresa_id) end);
  -- Entró un mes después de haber pagado el año: no se pierde (se suma al final),
  -- sigue siendo anual y el equipo lo ve, por si hay que devolverlo.
  if interno.suscripcion_sobra(s) or (s.metodo = 'manual' and s.mp_preapproval_id is distinct from p_preapproval) then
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

-- El pago del año en Mercado Pago. `p_orden` es la referencia con la que se creó.
create or replace function interno.registrar_pago_del_anio(p_orden uuid, p_payment text, p_estado text, p_monto numeric)
returns text language plpgsql security definer set search_path = ''
as $$
declare o public.orden_pago;
begin
  select * into o from public.orden_pago where id = p_orden and medio = 'mp_unico';
  if not found then return 'ajeno'; end if;
  if p_estado in ('refunded', 'charged_back') then
    insert into interno.cobro_a_revisar (empresa_id, motivo, referencia, monto) values (o.empresa_id, 'devuelto', p_payment, p_monto) on conflict do nothing;
    return 'devuelto';
  end if;
  if p_estado <> 'approved' then return p_estado; end if;
  if p_monto is distinct from o.monto then raise exception 'El pago % es de % y la orden de %', p_payment, p_monto, o.monto; end if;
  return case when interno.resolver_orden(p_orden, true, 'Mercado Pago', null, p_payment) then 'año pago' else 'repetido' end;
end;
$$;

-- Avisos que llegaron bien y no se pudieron procesar: se vuelven a mirar por 3 días.
create or replace function interno.mp_avisos_a_reintentar()
returns table (id bigint, tipo text, recurso_id text) language sql stable security definer set search_path = ''
as $$
  select n.id, n.tipo, n.recurso_id from interno.mp_notificacion n
  where n.firma_ok and n.procesada_at is null and n.recurso_id is not null
    and n.recibida_at between now() - interval '3 days' and now() - interval '2 minutes'
  order by n.id limit 50
$$;

-- ── Los avisos por WhatsApp ──────────────────────────────────────────────
-- Suma: cobro_proximo (3 días antes, con el monto ya fijado), entro_pago (lo cobró Mercado Pago; la
-- transferencia ya avisa por su lado), el año (anual_15, anual_7, anual_2 y anual_hoy) y en_pausa.
drop function interno.avisos_de_cobro_pendientes();
create function interno.avisos_de_cobro_pendientes()
returns table (
  empresa_id uuid, empresa text, vinculo_id uuid, telefono text, user_id uuid, nombre text,
  tipo text, clave date, vence timestamptz, tope timestamptz, monto numeric, anual boolean,
  tipo_precio text, usd numeric, usd_lista numeric, fundador_numero integer
)
language sql stable security definer set search_path = ''
as $$
  with base as (
    select s.*, e.nombre as empresa, interno.estado_de_cuenta(s.empresa_id) as estado,
           ceil(extract(epoch from (s.prueba_hasta - now())) / 86400) as dias,
           coalesce(s.pagado_hasta, s.prueba_hasta) as vencio, interno.proximo_cobro(s) as cobro, interno.monto_fijado(s) as fijado,
           (s.pagado_hasta at time zone 'America/Argentina/Buenos_Aires')::date - (now() at time zone 'America/Argentina/Buenos_Aires')::date as dias_anio,
           s.metodo is not distinct from 'manual' as anual,
           coalesce(interno.fin_de_lo_pago(s), s.prueba_hasta + case when s.mp_estado in ('authorized', 'paused') then make_interval(days => public.dias_de_gracia()) else interval '0' end) as tope
    from public.suscripcion s join public.empresa e on e.id = s.empresa_id
    where not s.exenta
  ),
  candidatos as (
    select b.empresa_id, b.empresa, b.anual, b.tope, t.tipo, t.prioridad, t.clave, t.vence, t.monto
    from base b
    left join lateral (
      select g.monto, g.aprobado_at from public.pago g
      where g.empresa_id = b.empresa_id and g.origen <> 'transferencia' and g.estado = 'approved' and g.aprobado_at > now() - interval '3 days'
      order by g.aprobado_at desc limit 1) g on true
    cross join lateral (values
      ('lanzamiento',     1, b.prueba_hasta::date, b.prueba_hasta, b.estado = 'prueba' and b.arrancada_en_lanzamiento, null::numeric),
      ('prueba_ultimo',   2, b.prueba_hasta::date, b.prueba_hasta, b.estado = 'prueba' and b.mp_estado is distinct from 'authorized' and b.dias <= 1, null),
      ('prueba_2',        3, b.prueba_hasta::date, b.prueba_hasta, b.estado = 'prueba' and b.mp_estado is distinct from 'authorized' and b.dias <= 2, null),
      ('prueba_7',        4, b.prueba_hasta::date, b.prueba_hasta, b.estado = 'prueba' and b.mp_estado is distinct from 'authorized' and b.dias <= 7, null),
      -- Sólo los primeros días: a una cuenta pausada hace meses no se le escribe.
      ('en_pausa',        5, b.tope::date, b.tope, b.estado = 'pausada' and b.tope > now() - interval '3 days', null),
      ('gracia_ultimo',   5, b.vencio::date, b.tope, b.estado = 'pago_pendiente' and now() >= b.tope - interval '1 day', null),
      ('cobro_rechazado', 6, b.vencio::date, b.tope, b.estado = 'pago_pendiente' and not b.anual, null),
      -- Si venció de madrugada, el aviso del día sale igual.
      ('anual_hoy',       7, b.pagado_hasta::date, b.pagado_hasta, b.anual and (b.estado = 'pago_pendiente' or (b.estado = 'por_vencer' and b.dias_anio <= 0)), null),
      ('anual_2',         8, b.pagado_hasta::date, b.pagado_hasta, b.estado = 'por_vencer' and b.dias_anio <= 2, null),
      ('anual_7',         9, b.pagado_hasta::date, b.pagado_hasta, b.estado = 'por_vencer' and b.dias_anio <= 7, null),
      ('anual_15',       10, b.pagado_hasta::date, b.pagado_hasta, b.estado = 'por_vencer', null),
      ('cobro_proximo',  11, b.cobro::date, b.cobro, b.estado in ('prueba', 'al_dia') and b.fijado is not null and b.cobro > now(), b.fijado),
      ('entro_pago',     12, g.aprobado_at::date, b.pagado_hasta, b.estado in ('al_dia', 'por_vencer') and g.monto is not null, g.monto)
    ) as t(tipo, prioridad, clave, vence, aplica, monto)
    where t.aplica and t.clave is not null
      and not exists (select 1 from interno.aviso_cobro_enviado x where x.empresa_id = b.empresa_id and x.tipo = t.tipo and x.clave = t.clave)
  ),
  uno as (
    select distinct on (c.empresa_id) c.* from candidatos c order by c.empresa_id, c.prioridad
  )
  select u.empresa_id, u.empresa, v.id, v.telefono, v.user_id,
         nullif(btrim(coalesce(au.raw_user_meta_data ->> 'nombre', '')), ''),
         u.tipo, u.clave, u.vence, u.tope, coalesce(u.monto, interno.monto_de_cuenta(u.empresa_id)), u.anual,
         p.tipo, interno.usd_de_plan('mensual', p.tipo), interno.usd_de_plan('mensual', 'lista'), case when interno.conserva_lugar(s) then s.fundador_numero end
  from uno u
  join public.suscripcion s on s.empresa_id = u.empresa_id
  cross join lateral (select interno.tipo_de_precio(u.empresa_id) as tipo) p
  join public.miembro_empresa m on m.empresa_id = u.empresa_id and m.rol = 'dueno'
  join public.wa_vinculo v on v.user_id = m.user_id and v.activo
  join auth.users au on au.id = m.user_id
  order by u.empresa_id
  limit 100
$$;

create or replace function interno.marcar_aviso_de_cobro(p_empresa uuid, p_tipo text, p_clave date, p_vinculo uuid, p_resultado text)
returns void language sql security definer set search_path = ''
as $$
  insert into interno.aviso_cobro_enviado (empresa_id, tipo, clave, vinculo_id, resultado)
  select p_empresa, t, p_clave, p_vinculo, case when t = p_tipo then p_resultado else 'salteado' end
  from unnest(case p_tipo
    when 'prueba_ultimo' then array['prueba_ultimo', 'prueba_2', 'prueba_7']
    when 'prueba_2' then array['prueba_2', 'prueba_7']
    when 'gracia_ultimo' then array['gracia_ultimo', 'cobro_rechazado', 'anual_hoy']
    when 'anual_hoy' then array['anual_hoy', 'anual_2', 'anual_7', 'anual_15']
    when 'anual_2' then array['anual_2', 'anual_7', 'anual_15']
    when 'anual_7' then array['anual_7', 'anual_15']
    else array[p_tipo] end) t
  on conflict do nothing
$$;

-- ── Permisos ─────────────────────────────────────────────────────────────
revoke all on function public.mi_plan() from public, anon;
grant execute on function public.mi_plan() to authenticated;
revoke all on function
  interno.guardar_plan_mp(text, uuid, numeric, text), interno.registrar_suscripcion(text, text, text), interno.planes_mp_a_cerrar(), interno.cerrar_plan_mp(text),
  interno.proximo_cobro(public.suscripcion), interno.monto_fijado(public.suscripcion), interno.montos_a_fijar(), interno.fijar_monto(text, numeric, timestamptz),
  interno.por_cobrarse(public.suscripcion), interno.registrar_pago_del_anio(uuid, text, text, numeric), interno.mp_avisos_a_reintentar(), interno.avisos_de_cobro_pendientes()
  from public, anon, authenticated;
