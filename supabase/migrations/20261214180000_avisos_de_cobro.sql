-- Avisos de fin de prueba y de cobro rechazado (COB-09, TRO-102; 14/12).
--
-- Que nadie se encuentre la cuenta pausada sin aviso. Por WhatsApp, al dueño:
--   · lanzamiento     el día que arranca la prueba de una cuenta de antes (Lau: 30 días desde la implementación).
--   · prueba_7        quedan 7 días o menos de prueba (día 23).
--   · prueba_2        quedan 2 días o menos (día 28).
--   · prueba_ultimo   último día de prueba (día 30).
--   · cobro_rechazado venció lo pago y Mercado Pago está reintentando.
--   · gracia_ultimo   último día antes de que se pause.
-- Cada aviso sale una sola vez por cuenta y por vencimiento (la clave), y en cada
-- corrida a cada cuenta le toca sólo el más urgente que no se mandó. La función
-- wa-avisos-cobro los manda (pg_cron, con su token).

-- Marca de las cuentas que arrancaron la prueba con el lanzamiento (para el aviso «lanzamiento»).
alter table public.suscripcion add column arrancada_en_lanzamiento boolean not null default false;

create or replace function public.arrancar_prueba_de_cuentas_viejas(p_desde timestamptz default now())
returns integer
language sql
security definer
set search_path = ''
as $$
  with arrancadas as (
    update public.suscripcion
    set prueba_hasta = p_desde + interval '30 days', arrancada_en_lanzamiento = true, actualizado_at = now()
    where prueba_hasta is null and not exenta
    returning 1
  )
  select count(*)::int from arrancadas
$$;
revoke all on function public.arrancar_prueba_de_cuentas_viejas(timestamptz) from public, anon, authenticated;

create table interno.aviso_cobro_enviado (
  empresa_id uuid not null references public.empresa (id) on delete cascade,
  tipo text not null,
  clave date not null,
  vinculo_id uuid references public.wa_vinculo (id) on delete set null,
  resultado text not null,
  enviado_at timestamptz not null default now(),
  primary key (empresa_id, tipo, clave)
);
revoke all on interno.aviso_cobro_enviado from public, anon, authenticated;

-- Lo que hay que avisar hoy: una fila por cuenta (la del aviso más urgente que falta).
create or replace function interno.avisos_de_cobro_pendientes()
returns table (
  empresa_id uuid, empresa text, vinculo_id uuid, telefono text, user_id uuid, nombre text,
  tipo text, clave date, vence timestamptz, precio numeric
)
language sql
stable
security definer
set search_path = ''
as $$
  with base as (
    select s.*, e.nombre as empresa, interno.estado_de_cuenta(s.empresa_id) as estado,
           ceil(extract(epoch from (s.prueba_hasta - now())) / 86400) as dias,
           coalesce(s.pagado_hasta, s.prueba_hasta) as vencio
    from public.suscripcion s join public.empresa e on e.id = s.empresa_id
    where not s.exenta
  ),
  candidatos as (
    select b.empresa_id, b.empresa, t.tipo, t.prioridad, t.clave, t.vence
    from base b
    cross join lateral (values
      ('lanzamiento',     1, b.prueba_hasta::date, b.prueba_hasta, b.estado = 'prueba' and b.arrancada_en_lanzamiento),
      ('prueba_ultimo',   2, b.prueba_hasta::date, b.prueba_hasta, b.estado = 'prueba' and b.mp_estado is distinct from 'authorized' and b.dias <= 1),
      ('prueba_2',        3, b.prueba_hasta::date, b.prueba_hasta, b.estado = 'prueba' and b.mp_estado is distinct from 'authorized' and b.dias <= 2),
      ('prueba_7',        4, b.prueba_hasta::date, b.prueba_hasta, b.estado = 'prueba' and b.mp_estado is distinct from 'authorized' and b.dias <= 7),
      ('gracia_ultimo',   5, b.vencio::date, b.vencio + make_interval(days => public.dias_de_gracia()), b.estado = 'pago_pendiente' and now() >= b.vencio + make_interval(days => public.dias_de_gracia() - 1)),
      ('cobro_rechazado', 6, b.vencio::date, b.vencio + make_interval(days => public.dias_de_gracia()), b.estado = 'pago_pendiente')
    ) as t(tipo, prioridad, clave, vence, aplica)
    where t.aplica and t.clave is not null
      and not exists (select 1 from interno.aviso_cobro_enviado x where x.empresa_id = b.empresa_id and x.tipo = t.tipo and x.clave = t.clave)
  ),
  uno as (
    select distinct on (c.empresa_id) c.* from candidatos c order by c.empresa_id, c.prioridad
  )
  select u.empresa_id, u.empresa, v.id, v.telefono, v.user_id,
         nullif(btrim(coalesce(au.raw_user_meta_data ->> 'nombre', '')), ''),
         u.tipo, u.clave, u.vence, interno.monto_de_cuenta(u.empresa_id)
  from uno u
  join public.miembro_empresa m on m.empresa_id = u.empresa_id and m.rol = 'dueno'
  join public.wa_vinculo v on v.user_id = m.user_id and v.activo
  join auth.users au on au.id = m.user_id
  order by u.empresa_id
  limit 100
$$;

-- Que un aviso ya salió (o por qué no). Avisos más viejos del mismo vencimiento
-- se dan por avisados, para no mandarlos después del más urgente.
create or replace function interno.marcar_aviso_de_cobro(p_empresa uuid, p_tipo text, p_clave date, p_vinculo uuid, p_resultado text)
returns void
language sql
security definer
set search_path = ''
as $$
  insert into interno.aviso_cobro_enviado (empresa_id, tipo, clave, vinculo_id, resultado)
  select p_empresa, t, p_clave, p_vinculo, case when t = p_tipo then p_resultado else 'salteado' end
  from unnest(case p_tipo
    when 'prueba_ultimo' then array['prueba_ultimo', 'prueba_2', 'prueba_7']
    when 'prueba_2' then array['prueba_2', 'prueba_7']
    when 'gracia_ultimo' then array['gracia_ultimo', 'cobro_rechazado']
    else array[p_tipo] end) t
  on conflict do nothing
$$;

revoke all on function interno.avisos_de_cobro_pendientes() from public, anon, authenticated;
revoke all on function interno.marcar_aviso_de_cobro(uuid, text, date, uuid, text) from public, anon, authenticated;
