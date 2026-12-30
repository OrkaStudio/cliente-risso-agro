-- TASK-083 (Lau, 30/12): por qué cambia lo que paga, y el precio siempre con la última cotización.

-- Siempre la última que tenemos, aunque sea vieja: el precio en pesos no puede faltar. La guarda mp-tareas
-- cada 10 minutos; si dolarapi se cae, se sigue cobrando a la última conocida.
create or replace function interno.cotizacion_vigente()
returns numeric language sql stable security definer set search_path = ''
as $$
  select ars from interno.cotizacion order by tomada_at desc, id desc limit 1
$$;

-- Cuántos dólares fue cada pago: con eso «Pagos y comprobantes» muestra a qué tipo de cambio se cobró.
alter table public.pago add column usd numeric(10, 2) check (usd > 0);
comment on column public.pago.usd is 'El precio en dólares de ese pago. Null si no se sabe: no se muestra.';

-- El anual lo trae su orden. El mensual se fijó con un precio y una cotización guardados: se busca el par que
-- da justo ese monto. Si ninguno da, queda en null y no se inventa.
create or replace function interno.usd_del_pago(p public.pago)
returns numeric language sql stable security definer set search_path = ''
as $$
  select case when p.orden_id is not null then (select o.usd from public.orden_pago o where o.id = p.orden_id)
  else (
    select pp.usd
    from interno.cotizacion c
    join public.precio_plan pp on pp.plan = 'mensual' and round(pp.usd * c.ars) = p.monto
    where c.tomada_at <= coalesce(p.fecha, now()) + interval '1 day' and c.tomada_at > coalesce(p.fecha, now()) - interval '45 days'
    order by c.tomada_at desc, c.id desc
    limit 1)
  end
$$;

create or replace function interno.pago_con_usd()
returns trigger language plpgsql security definer set search_path = ''
as $$
begin
  if new.monto is not null and (new.usd is null or new.monto is distinct from old.monto) then new.usd := interno.usd_del_pago(new); end if;
  return new;
end;
$$;
create trigger pago_con_usd before insert or update of monto on public.pago for each row execute function interno.pago_con_usd();
revoke all on function interno.usd_del_pago(public.pago), interno.pago_con_usd() from public, anon, authenticated;

update public.pago p set usd = interno.usd_del_pago(p) where usd is null and monto is not null;
