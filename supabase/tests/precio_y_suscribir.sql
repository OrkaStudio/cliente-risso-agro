-- =====================================================================
--  TEST — el precio y suscribirse (COB-05, TRO-98, 14/12)
--
--  · Rige el último precio que ya empezó; uno futuro todavía no.
--  · En pesos se cobra al último dólar guardado; el fundador, a su precio.
--  · mi_plan: el dueño ve su plan; un invitado, nada.
--  · preparar_suscripcion: sólo para el dueño, siempre su cuenta propia.
--  · guardar_preapproval guarda lo que devolvió Mercado Pago.
--
--  No destructivo: corre en una transacción que termina en ROLLBACK.
-- =====================================================================
begin;

insert into auth.users (id, instance_id, email, phone, aud, role, created_at, updated_at, raw_app_meta_data, raw_user_meta_data,
  confirmation_token, recovery_token, email_change_token_new, email_change)
values
  ('d9800000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-000000000000', 'dueno@precio.test', '5492249800001', 'authenticated', 'authenticated', now(), now(), '{}', '{}', '', '', '', ''),
  ('a9800000-0000-0000-0000-000000000002', '00000000-0000-0000-0000-000000000000', 'peon@precio.test', '5492249800002', 'authenticated', 'authenticated', now(), now(), '{}', '{}', '', '', '', '');
insert into empresa (id, nombre) values ('e9800000-0000-0000-0000-000000000001', 'Precio Agro');
insert into miembro_empresa (empresa_id, user_id, rol) values ('e9800000-0000-0000-0000-000000000001', 'd9800000-0000-0000-0000-000000000001', 'dueno');
insert into miembro_empresa (empresa_id, user_id, rol, niveles) values ('e9800000-0000-0000-0000-000000000001', 'a9800000-0000-0000-0000-000000000002', 'peon', '{"hacienda":"carga","campos":"no","plata":"no"}');

-- 1) El precio que rige.
insert into interno.cotizacion (ars, fuente) values (2000, 'test');
insert into public.precio_plan (plan, tipo, desde, usd) values ('mensual', 'lista', now() - interval '1 minute', 24), ('mensual', 'lista', now() + interval '10 days', 30), ('mensual', 'fundador', now() - interval '1 minute', 18);
do $$
begin
  assert interno.usd_de_plan('mensual', 'lista') = 24, format('debería regir 24, rige %s', interno.usd_de_plan('mensual', 'lista'));
  raise notice 'ok, rige el último precio que ya empezó';
end $$;

-- 2) Con cupo de fundadores.
do $$
begin
  assert interno.monto_de_cuenta('e9800000-0000-0000-0000-000000000001') = 36000, 'fundador: USD 18 a 2000';
  raise notice 'ok, paga el precio fundador al dólar guardado';
end $$;

-- 3) mi_plan: el dueño sí, el invitado no.
set local role authenticated;
set local request.jwt.claims = '{"sub":"d9800000-0000-0000-0000-000000000001"}';
do $$
declare p record;
begin
  select * into p from public.mi_plan();
  assert p.empresa_id = 'e9800000-0000-0000-0000-000000000001', 'el dueño debería ver su plan';
  assert p.estado = 'prueba' and p.mensual_lista = 48000 and p.mensual = 36000 and p.tipo_precio = 'fundador', format('plan inesperado: %s', row_to_json(p));
  raise notice 'ok, el dueño ve su plan con el precio y el descuento';
end $$;
reset role;
set local role authenticated;
set local request.jwt.claims = '{"sub":"a9800000-0000-0000-0000-000000000002"}';
do $$
begin
  assert (select count(*) from public.mi_plan()) = 0, 'un invitado no debería ver el plan';
  raise notice 'ok, un invitado no ve el plan';
end $$;
reset role;

-- 4) preparar_suscripcion y guardar_preapproval.
do $$
declare c record;
begin
  select * into c from interno.preparar_suscripcion('d9800000-0000-0000-0000-000000000001');
  assert c.empresa_id = 'e9800000-0000-0000-0000-000000000001' and c.monto = 36000 and c.tipo_precio = 'fundador' and c.nombre = 'Precio Agro', format('preparación inesperada: %s', row_to_json(c));
  begin
    perform * from interno.preparar_suscripcion('a9800000-0000-0000-0000-000000000002');
    raise exception 'FALLA: un invitado preparó una suscripción';
  exception when raise_exception then
    if sqlerrm like 'FALLA%' then raise; end if;
  end;
  perform interno.guardar_preapproval('e9800000-0000-0000-0000-000000000001', 'pre-123', 'pending', 'dueno@precio.test', 36000, 'fundador');
  assert (select mp_preapproval_id = 'pre-123' and mp_estado = 'pending' and payer_email = 'dueno@precio.test' and monto = 36000
          from public.suscripcion where empresa_id = 'e9800000-0000-0000-0000-000000000001'), 'debería guardar lo de Mercado Pago';
  raise notice 'ok, se prepara sólo para el dueño y se guarda lo de Mercado Pago';
end $$;

rollback;
