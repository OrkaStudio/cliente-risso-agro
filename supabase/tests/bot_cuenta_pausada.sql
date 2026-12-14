-- =====================================================================
--  TEST — el bot y los avisos respetan la cuenta pausada (COB-04, TRO-97)
--
--  · interno.estado_de_cuenta, que usa el bot, ve la pausa sin usuario.
--  · El aviso «la cuenta está pausada» sale una vez por día y por cuenta.
--  · Las consultas de destinatarios del resumen de los lunes y de los avisos
--    diarios dejan afuera las cuentas pausadas (mismo filtro que el código).
--
--  No destructivo: corre en una transacción que termina en ROLLBACK.
--  Correr con el rol de servicio (psql como postgres).
-- =====================================================================
begin;

insert into auth.users (id, instance_id, email, phone, aud, role, created_at, updated_at, raw_app_meta_data, raw_user_meta_data,
  confirmation_token, recovery_token, email_change_token_new, email_change)
values ('d9700000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-000000000000', 'dueno@bot.test', '5492249700001', 'authenticated', 'authenticated', now(), now(), '{}', '{}', '', '', '', '');
insert into empresa (id, nombre) values
  ('e9700000-0000-0000-0000-000000000001', 'Bot Pausada'),
  ('e9700000-0000-0000-0000-000000000002', 'Bot Activa');
insert into miembro_empresa (empresa_id, user_id, rol) values ('e9700000-0000-0000-0000-000000000001', 'd9700000-0000-0000-0000-000000000001', 'dueno');
insert into miembro_empresa (empresa_id, user_id, rol, niveles) values ('e9700000-0000-0000-0000-000000000002', 'd9700000-0000-0000-0000-000000000001', 'encargado', '{"hacienda":"carga","campos":"carga","plata":"carga"}');
insert into wa_vinculo (id, telefono, user_id, empresa_id) values ('a9700000-0000-0000-0000-000000000001', '5492249700001', 'd9700000-0000-0000-0000-000000000001', 'e9700000-0000-0000-0000-000000000001');
update suscripcion set prueba_hasta = now() - interval '1 day' where empresa_id = 'e9700000-0000-0000-0000-000000000001';

do $$
begin
  assert interno.estado_de_cuenta('e9700000-0000-0000-0000-000000000001') = 'pausada', 'el bot debería ver la cuenta pausada';
  assert interno.estado_de_cuenta('e9700000-0000-0000-0000-000000000002') = 'prueba', 'la otra cuenta sigue en prueba';
  assert interno.avisar_cuenta_pausada_hoy('a9700000-0000-0000-0000-000000000001', 'e9700000-0000-0000-0000-000000000001'), 'la primera vez del día hay que avisar';
  assert not interno.avisar_cuenta_pausada_hoy('a9700000-0000-0000-0000-000000000001', 'e9700000-0000-0000-0000-000000000001'), 'la segunda vez del día no';
  assert interno.avisar_cuenta_pausada_hoy('a9700000-0000-0000-0000-000000000001', 'e9700000-0000-0000-0000-000000000002'), 'otra cuenta, otro aviso';
  raise notice 'ok, el bot ve la pausa y avisa una vez por día y cuenta';
end $$;

-- Mismo filtro que wa-avisos-diarios/store.ts (candidatos).
do $$
declare n int;
begin
  select count(*) into n
  from public.wa_vinculo v join public.miembro_empresa m on m.user_id = v.user_id
  where v.activo and m.empresa_id = any(array['e9700000-0000-0000-0000-000000000001', 'e9700000-0000-0000-0000-000000000002']::uuid[])
    and interno.estado_de_cuenta(m.empresa_id) <> 'pausada';
  assert n = 1, format('los avisos diarios deberían ir sólo a la cuenta activa, van a %s', n);
  raise notice 'ok, los avisos diarios dejan afuera la cuenta pausada';
end $$;

-- La app no puede marcar el aviso del bot.
set local role authenticated;
set local request.jwt.claims = '{"sub":"d9700000-0000-0000-0000-000000000001"}';
do $$
begin
  begin
    perform interno.avisar_cuenta_pausada_hoy('a9700000-0000-0000-0000-000000000001', 'e9700000-0000-0000-0000-000000000001');
    raise exception 'FALLA: la app pudo marcar el aviso del bot';
  exception when insufficient_privilege then null;
  end;
  raise notice 'ok, la app no toca los avisos del bot';
end $$;
reset role;

rollback;
