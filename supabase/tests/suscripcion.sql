-- =====================================================================
--  TEST — el estado de la cuenta para el cobro (COB-01, TRO-94, 14/12)
--
--  · Una cuenta nueva arranca con 30 días gratis.
--  · Cada combinación de prueba, pago, Mercado Pago, exención y baja da el
--    estado que dice el plan.
--  · Las cuentas de antes del lanzamiento no tienen fecha hasta que Orka la
--    pone, y no se pausan.
--  · Quien no es de la cuenta no ve su estado ni su suscripción, y nadie la
--    escribe desde la app.
--
--  No destructivo: corre en una transacción que termina en ROLLBACK.
--  Correr con el rol de servicio (psql como postgres).
-- =====================================================================
begin;

insert into auth.users (id, instance_id, email, phone, aud, role, created_at, updated_at, raw_app_meta_data, raw_user_meta_data,
  confirmation_token, recovery_token, email_change_token_new, email_change)
values
  ('d9400000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-000000000000', 'dueno@cobro.test', '5492249400001', 'authenticated', 'authenticated', now(), now(), '{}', '{}', '', '', '', ''),
  ('a9400000-0000-0000-0000-000000000002', '00000000-0000-0000-0000-000000000000', 'ajeno@cobro.test', '5492249400002', 'authenticated', 'authenticated', now(), now(), '{}', '{}', '', '', '', '');

insert into empresa (id, nombre) values ('e9400000-0000-0000-0000-000000000001', 'Cobro Agro');
insert into miembro_empresa (empresa_id, user_id, rol) values
  ('e9400000-0000-0000-0000-000000000001', 'd9400000-0000-0000-0000-000000000001', 'dueno');

-- 1) Una cuenta nueva: 30 días gratis desde que se crea.
do $$
declare s public.suscripcion;
begin
  select * into s from public.suscripcion where empresa_id = 'e9400000-0000-0000-0000-000000000001';
  assert found, 'la cuenta nueva debería tener suscripción';
  assert s.prueba_hasta = (select created_at from public.empresa where id = s.empresa_id) + interval '30 days',
    format('la prueba debería terminar a los 30 días, terminó %s', s.prueba_hasta);
  assert public.estado_cuenta(s.empresa_id) = 'prueba', format('debería estar en prueba, está %s', public.estado_cuenta(s.empresa_id));
  assert public.cuenta_habilitada(s.empresa_id), 'en prueba debería estar habilitada';
  raise notice 'ok, una cuenta nueva arranca con 30 días gratis';
end $$;

-- 2) Cada estado.
create temp table caso (nombre text, prueba_hasta timestamptz, exenta boolean, mp_estado text, pagado_hasta timestamptz, espera text);
insert into caso values
  ('terminó la prueba sin suscribirse',          now() - interval '1 day',  false, null,         null,                      'pausada'),
  ('terminó la prueba, primer cobro pendiente',  now() - interval '3 days', false, 'authorized', null,                      'pago_pendiente'),
  ('terminó la prueba, gracia vencida',          now() - interval '8 days', false, 'authorized', null,                      'pausada'),
  ('terminó la prueba, suscripción sin pagar',   now() - interval '1 day',  false, 'pending',    null,                      'pausada'),
  ('pagó y está cubierto',                       now() - interval '40 days',false, 'authorized', now() + interval '10 days','al_dia'),
  ('pagó y canceló, sigue cubierto',             now() - interval '40 days',false, 'cancelled',  now() + interval '10 days','al_dia'),
  ('venció lo pago, Mercado Pago reintenta',     now() - interval '40 days',false, 'authorized', now() - interval '2 days', 'pago_pendiente'),
  ('venció lo pago y la gracia',                 now() - interval '40 days',false, 'authorized', now() - interval '8 days', 'pausada'),
  ('canceló y venció lo pago',                   now() - interval '40 days',false, 'cancelled',  now() - interval '1 day',  'pausada'),
  ('Mercado Pago pausó y venció lo pago',        now() - interval '40 days',false, 'paused',     now() - interval '1 day',  'pago_pendiente'),
  ('exenta con la prueba vencida',               now() - interval '90 days',true,  null,         null,                      'exenta'),
  ('cuenta de antes del lanzamiento',            null,                      false, null,         null,                      'sin_fecha');

do $$
declare c record; v text;
begin
  for c in select * from caso loop
    update public.suscripcion
    set prueba_hasta = c.prueba_hasta, exenta = c.exenta, mp_estado = c.mp_estado, pagado_hasta = c.pagado_hasta
    where empresa_id = 'e9400000-0000-0000-0000-000000000001';
    v := public.estado_cuenta('e9400000-0000-0000-0000-000000000001');
    assert v = c.espera, format('«%s»: esperaba %s, dio %s', c.nombre, c.espera, v);
    assert public.cuenta_habilitada('e9400000-0000-0000-0000-000000000001') = (c.espera <> 'pausada'),
      format('«%s»: cuenta_habilitada no coincide con %s', c.nombre, v);
  end loop;
  raise notice 'ok, los % casos dan el estado del plan', (select count(*) from caso);
end $$;

-- 3) La baja manda: con una baja en curso, «baja» aunque la prueba haya vencido.
update public.suscripcion set prueba_hasta = now() - interval '5 days', exenta = false, mp_estado = null, pagado_hasta = null
where empresa_id = 'e9400000-0000-0000-0000-000000000001';
insert into public.baja (empresa_id, pedida_por) values ('e9400000-0000-0000-0000-000000000001', 'd9400000-0000-0000-0000-000000000001');
do $$
begin
  assert public.estado_cuenta('e9400000-0000-0000-0000-000000000001') = 'baja', 'con baja en curso debería decir baja';
  raise notice 'ok, la baja manda';
end $$;
delete from public.baja where empresa_id = 'e9400000-0000-0000-0000-000000000001';

-- 4) El lanzamiento: sólo arranca las cuentas sin fecha y no exentas.
insert into empresa (id, nombre) values
  ('e9400000-0000-0000-0000-000000000002', 'Vieja Agro'),
  ('e9400000-0000-0000-0000-000000000003', 'Vieja Exenta');
update public.suscripcion set prueba_hasta = null where empresa_id in ('e9400000-0000-0000-0000-000000000002', 'e9400000-0000-0000-0000-000000000003');
update public.suscripcion set exenta = true where empresa_id = 'e9400000-0000-0000-0000-000000000003';
do $$
declare v_desde timestamptz := now(); n int;
begin
  -- Sólo las de este test: las demás de la base local no se tocan.
  update public.suscripcion set prueba_hasta = coalesce(prueba_hasta, now() + interval '1 year')
  where empresa_id not in ('e9400000-0000-0000-0000-000000000002', 'e9400000-0000-0000-0000-000000000003');
  n := public.arrancar_prueba_de_cuentas_viejas(v_desde);
  assert n = 1, format('debería arrancar una sola cuenta, arrancó %s', n);
  assert (select prueba_hasta from public.suscripcion where empresa_id = 'e9400000-0000-0000-0000-000000000002') = v_desde + interval '30 days',
    'la cuenta vieja debería tener 30 días desde el lanzamiento';
  assert (select prueba_hasta from public.suscripcion where empresa_id = 'e9400000-0000-0000-0000-000000000003') is null,
    'la exenta no debería arrancar';
  raise notice 'ok, el lanzamiento arranca sólo las cuentas viejas que pagan';
end $$;

-- 5) Desde la app: el dueño ve su estado y su suscripción; otro, no; nadie escribe.
set local role authenticated;
set local request.jwt.claims = '{"sub":"d9400000-0000-0000-0000-000000000001"}';
do $$
begin
  assert public.estado_cuenta('e9400000-0000-0000-0000-000000000001') is not null, 'el dueño debería ver el estado de su cuenta';
  assert (select count(*) from public.suscripcion where empresa_id = 'e9400000-0000-0000-0000-000000000001') = 1, 'el dueño debería ver su suscripción';
  begin
    update public.suscripcion set exenta = true where empresa_id = 'e9400000-0000-0000-0000-000000000001';
    raise exception 'FALLA: el dueño se marcó exento desde la app';
  exception when insufficient_privilege then null;
  end;
  raise notice 'ok, el dueño ve su estado y no puede cambiarlo';
end $$;
reset role;
set local role authenticated;
set local request.jwt.claims = '{"sub":"a9400000-0000-0000-0000-000000000002"}';
do $$
begin
  assert public.estado_cuenta('e9400000-0000-0000-0000-000000000001') is null, 'FUGA: otro vio el estado de una cuenta ajena';
  assert not public.cuenta_habilitada('e9400000-0000-0000-0000-000000000001'), 'para otro, una cuenta ajena no debería figurar habilitada';
  assert (select count(*) from public.suscripcion where empresa_id = 'e9400000-0000-0000-0000-000000000001') = 0, 'FUGA: otro leyó una suscripción ajena';
  begin
    perform public.arrancar_prueba_de_cuentas_viejas(now());
    raise exception 'FALLA: la app pudo correr el lanzamiento';
  exception when insufficient_privilege then null;
  end;
  raise notice 'ok, nadie ve ni toca lo de otra cuenta';
end $$;
reset role;

rollback;
