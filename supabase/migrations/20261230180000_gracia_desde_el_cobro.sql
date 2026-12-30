-- Los cinco días de gracia, desde el día en que se intentó cobrar (TASK-083, 30/12).
-- El que abre el link de Mercado Pago y pone la tarjeta uno o dos días después corre su primer cobro esos
-- mismos días. La gracia se contaba desde la fecha original: si ese cobro no salía, le quedaban dos o tres.

-- Cuánto se corrió el primer cobro de esta suscripción. Con un pago aprobado ya no cuenta.
create or replace function interno.corrimiento(s public.suscripcion)
returns interval language sql stable security definer set search_path = ''
as $$
  select case when s.mp_estado in ('authorized', 'paused')
                and not exists (select 1 from public.pago g where g.mp_preapproval_id = s.mp_preapproval_id and g.estado = 'approved')
    then coalesce((select greatest(p.usado_at - p.creado_at, interval '0') from interno.mp_plan p
                   where p.empresa_id = s.empresa_id and p.usado_at is not null order by p.usado_at desc limit 1), interval '0')
    else interval '0' end
$$;
revoke all on function interno.corrimiento(public.suscripcion) from public, anon, authenticated;

create or replace function interno.fin_de_lo_pago(s public.suscripcion)
returns timestamptz language sql stable set search_path = ''
as $$
  select s.pagado_hasta + case
    when s.metodo = 'manual' or s.mp_estado in ('authorized', 'paused') then make_interval(days => public.dias_de_gracia()) + interno.corrimiento(s)
    else interval '0' end
$$;

-- Hasta cuándo sigue activa: lo pago o, si todavía no pagó, la prueba; con la gracia si dejó la tarjeta.
create or replace function interno.tope_para_pagar(s public.suscripcion)
returns timestamptz language sql stable set search_path = ''
as $$
  select coalesce(interno.fin_de_lo_pago(s), s.prueba_hasta + case
    when s.mp_estado in ('authorized', 'paused') then make_interval(days => public.dias_de_gracia()) + interno.corrimiento(s)
    else interval '0' end)
$$;
revoke all on function interno.tope_para_pagar(public.suscripcion) from public, anon, authenticated;

CREATE OR REPLACE FUNCTION interno.estado_de_cuenta(p_empresa uuid)
 RETURNS text
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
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
  if s.mp_estado in ('authorized', 'paused') and now() < interno.tope_para_pagar(s) then return 'pago_pendiente'; end if;
  return 'pausada';
end;
$function$;

CREATE OR REPLACE FUNCTION public.mi_plan()
 RETURNS TABLE(empresa_id uuid, estado text, plan text, metodo text, tipo_precio text, fundador_numero integer, lugares_libres integer, mensual_usd numeric, mensual numeric, mensual_lista_usd numeric, mensual_lista numeric, anual_usd numeric, anual numeric, anual_lista_usd numeric, anual_lista numeric, prueba_hasta timestamp with time zone, pagado_hasta timestamp with time zone, tope_para_pagar timestamp with time zone, mp_estado text, transferencia boolean, proximo_monto numeric, tarjeta_desde timestamp with time zone)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  select s.empresa_id, interno.estado_de_cuenta(s.empresa_id), s.plan, s.metodo, t.tipo,
         case when interno.conserva_lugar(s) then s.fundador_numero end, interno.lugares_libres(),
         p.m, round(p.m * c.ars), p.ml, round(p.ml * c.ars),
         p.a, round(p.a * c.ars), p.al, round(p.al * c.ars),
         s.prueba_hasta, s.pagado_hasta,
         interno.tope_para_pagar(s),
         s.mp_estado, exists (select 1 from interno.datos_transferencia), interno.monto_fijado(s), s.mp_preapproval_at
  from public.miembro_empresa mi
  join public.suscripcion s on s.empresa_id = mi.empresa_id
  cross join lateral (select interno.tipo_de_precio(s.empresa_id) as tipo) t
  cross join lateral (select interno.usd_de_plan('mensual', t.tipo) as m, interno.usd_de_plan('mensual', 'lista') as ml,
                             interno.usd_de_plan('anual', t.tipo) as a, interno.usd_de_plan('anual', 'lista') as al) p
  cross join lateral (select interno.cotizacion_vigente() as ars) c
  where mi.user_id = auth.uid() and mi.rol = 'dueno'
$function$;

CREATE OR REPLACE FUNCTION interno.avisos_de_cobro_pendientes()
 RETURNS TABLE(empresa_id uuid, empresa text, vinculo_id uuid, telefono text, user_id uuid, nombre text, tipo text, clave date, vence timestamp with time zone, tope timestamp with time zone, monto numeric, anual boolean, tipo_precio text, usd numeric, usd_lista numeric, fundador_numero integer)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  with base as (
    select s.*, e.nombre as empresa, interno.estado_de_cuenta(s.empresa_id) as estado,
           ceil(extract(epoch from (s.prueba_hasta - now())) / 86400) as dias,
           coalesce(s.pagado_hasta, s.prueba_hasta) as vencio, interno.proximo_cobro(s) as cobro, interno.monto_fijado(s) as fijado,
           (s.pagado_hasta at time zone 'America/Argentina/Buenos_Aires')::date - (now() at time zone 'America/Argentina/Buenos_Aires')::date as dias_anio,
           s.metodo is not distinct from 'manual' as anual,
           interno.tope_para_pagar(s) as tope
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
$function$;

CREATE OR REPLACE FUNCTION interno.tipo_de_precio(p_empresa uuid)
 RETURNS text
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare s public.suscripcion;
begin
  select * into s from public.suscripcion where empresa_id = p_empresa;
  if interno.conserva_lugar(s) then return 'fundador'; end if;
  -- Dejó la tarjeta con el precio fundador y todavía no se le cobró.
  if s.fundador_at is null and s.mp_estado = 'authorized' and s.precio_aceptado = 'fundador' then return 'fundador'; end if;
  -- Mientras la cuenta sigue activa por la gracia, también conserva el precio.
  if greatest(coalesce(s.pagado_hasta, s.prueba_hasta) + make_interval(days => public.dias_de_gracia()), interno.tope_para_pagar(s)) <= now() then return 'lista'; end if;
  return case when interno.lugares_libres() > 0 then 'fundador' else 'lista' end;
end;
$function$;
