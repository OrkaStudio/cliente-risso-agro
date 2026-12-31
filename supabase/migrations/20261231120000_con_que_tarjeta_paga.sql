-- Con qué paga (Lau, 31/12): «así saben en qué cuenta tienen que tener la plata». Sólo la marca, si es de débito
-- o de crédito y los últimos cuatro números, como los da Mercado Pago. Nunca el número entero, ni el vencimiento.
alter table public.suscripcion
  add column mp_card_id text,
  add column tarjeta_marca text,
  add column tarjeta_tipo text,
  add column tarjeta_final text check (tarjeta_final ~ '^[0-9]{4}$');
comment on column public.suscripcion.tarjeta_marca is 'payment_method_id de Mercado Pago: visa, debvisa, master… o account_money si paga con su saldo.';
comment on column public.suscripcion.tarjeta_final is 'Los últimos 4 números. Se conocen recién con el primer cobro.';

-- Otra suscripción es otra tarjeta: la anterior no se sigue mostrando.
create or replace function interno.olvidar_tarjeta()
returns trigger language plpgsql set search_path = ''
as $$
begin
  if new.mp_preapproval_id is distinct from old.mp_preapproval_id then
    new.mp_card_id := null; new.tarjeta_marca := null; new.tarjeta_tipo := null; new.tarjeta_final := null;
  end if;
  return new;
end;
$$;
create trigger olvidar_tarjeta before update of mp_preapproval_id on public.suscripcion for each row execute function interno.olvidar_tarjeta();

-- La suscripción dice la marca; el cobro, además, el tipo y los últimos números. Si la cambió desde Mercado Pago
-- (misma suscripción, otra tarjeta), lo que se sabía de la anterior se borra.
create or replace function interno.anotar_tarjeta(p_preapproval text, p_card text, p_marca text, p_tipo text, p_final text)
returns void language sql security definer set search_path = ''
as $$
  update public.suscripcion s
  set mp_card_id = coalesce(p_card, s.mp_card_id),
      tarjeta_marca = coalesce(p_marca, s.tarjeta_marca),
      tarjeta_tipo = coalesce(p_tipo, case when not c.otra then s.tarjeta_tipo end),
      tarjeta_final = case when p_final ~ '^[0-9]{4}$' then p_final when p_tipo is null and not c.otra then s.tarjeta_final end
  from (select x.empresa_id, coalesce(p_card <> x.mp_card_id, false) or coalesce(p_marca <> x.tarjeta_marca, false) as otra
        from public.suscripcion x where x.mp_preapproval_id = p_preapproval) c
  where s.empresa_id = c.empresa_id
$$;
revoke all on function interno.olvidar_tarjeta(), interno.anotar_tarjeta(text, text, text, text, text) from public, anon, authenticated;

drop function public.mi_plan();
create function public.mi_plan()
 RETURNS TABLE(empresa_id uuid, estado text, plan text, metodo text, tipo_precio text, fundador_numero integer, lugares_libres integer, mensual_usd numeric, mensual numeric, mensual_lista_usd numeric, mensual_lista numeric, anual_usd numeric, anual numeric, anual_lista_usd numeric, anual_lista numeric, prueba_hasta timestamp with time zone, pagado_hasta timestamp with time zone, tope_para_pagar timestamp with time zone, mp_estado text, transferencia boolean, proximo_monto numeric, tarjeta_desde timestamp with time zone, tarjeta_marca text, tarjeta_tipo text, tarjeta_final text)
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
         s.mp_estado, exists (select 1 from interno.datos_transferencia), interno.monto_fijado(s), s.mp_preapproval_at,
         s.tarjeta_marca, s.tarjeta_tipo, s.tarjeta_final
  from public.miembro_empresa mi
  join public.suscripcion s on s.empresa_id = mi.empresa_id
  cross join lateral (select interno.tipo_de_precio(s.empresa_id) as tipo) t
  cross join lateral (select interno.usd_de_plan('mensual', t.tipo) as m, interno.usd_de_plan('mensual', 'lista') as ml,
                             interno.usd_de_plan('anual', t.tipo) as a, interno.usd_de_plan('anual', 'lista') as al) p
  cross join lateral (select interno.cotizacion_vigente() as ars) c
  where mi.user_id = auth.uid() and mi.rol = 'dueno'
$function$;
revoke all on function public.mi_plan() from public, anon;
grant execute on function public.mi_plan() to authenticated, service_role;
