-- =====================================================================
--  TEST — cancelar y dar de baja cortan el cobro (COB-08, TRO-101, 14/12)
--
--  · El barrido encuentra las cuentas con la baja en curso y la suscripción
--    activa, y ninguna otra.
--  · Cancelada en plena prueba: sigue la prueba y después se pausa.
--  · Cancelada con un mes pago: anda hasta el final y después se pausa.
--
--  No destructivo: corre en una transacción que termina en ROLLBACK.
-- =====================================================================
begin;

insert into auth.users (id, instance_id, email, phone, aud, role, created_at, updated_at, raw_app_meta_data, raw_user_meta_data,
  confirmation_token, recovery_token, email_change_token_new, email_change)
values ('d9a00000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-000000000000', 'dueno@cancelar.test', '5492249a00001', 'authenticated', 'authenticated', now(), now(), '{}', '{}', '', '', '', '');
insert into empresa (id, nombre) values ('e9a00000-0000-0000-0000-000000000001', 'Baja Agro'), ('e9a00000-0000-0000-0000-000000000002', 'Sigue Agro');
insert into miembro_empresa (empresa_id, user_id, rol) values ('e9a00000-0000-0000-0000-000000000001', 'd9a00000-0000-0000-0000-000000000001', 'dueno');
update suscripcion set mp_preapproval_id = 'pre-baja', mp_estado = 'authorized' where empresa_id = 'e9a00000-0000-0000-0000-000000000001';
update suscripcion set mp_preapproval_id = 'pre-sigue', mp_estado = 'authorized' where empresa_id = 'e9a00000-0000-0000-0000-000000000002';
insert into baja (empresa_id, pedida_por) values ('e9a00000-0000-0000-0000-000000000001', 'd9a00000-0000-0000-0000-000000000001');

do $$
begin
  assert (select array_agg(mp_preapproval_id) from interno.suscripciones_a_cancelar()) @> array['pre-baja'], 'el barrido debería encontrar la de la baja';
  assert not (select coalesce(array_agg(mp_preapproval_id), '{}') from interno.suscripciones_a_cancelar()) @> array['pre-sigue'], 'el barrido no debería tocar una cuenta sin baja';
  perform interno.registrar_estado_preapproval('pre-baja', null, 'cancelled');
  assert not (select coalesce(array_agg(mp_preapproval_id), '{}') from interno.suscripciones_a_cancelar()) @> array['pre-baja'], 'cancelada, el barrido no la vuelve a tomar';
  raise notice 'ok, el barrido toma sólo las suscripciones activas con la baja en curso';
end $$;

-- Cancelada en la prueba: prueba y después pausada.
update suscripcion set prueba_hasta = now() + interval '5 days', mp_estado = 'cancelled', pagado_hasta = null where empresa_id = 'e9a00000-0000-0000-0000-000000000002';
do $$
begin
  assert interno.estado_de_cuenta('e9a00000-0000-0000-0000-000000000002') = 'prueba', 'cancelada en la prueba, sigue la prueba';
  update suscripcion set prueba_hasta = now() - interval '1 day' where empresa_id = 'e9a00000-0000-0000-0000-000000000002';
  assert interno.estado_de_cuenta('e9a00000-0000-0000-0000-000000000002') = 'pausada', 'terminada la prueba, pausada';
  -- Cancelada con un mes pago.
  update suscripcion set pagado_hasta = now() + interval '10 days' where empresa_id = 'e9a00000-0000-0000-0000-000000000002';
  assert interno.estado_de_cuenta('e9a00000-0000-0000-0000-000000000002') = 'al_dia', 'cancelada con mes pago, anda';
  update suscripcion set pagado_hasta = now() - interval '1 hour' where empresa_id = 'e9a00000-0000-0000-0000-000000000002';
  assert interno.estado_de_cuenta('e9a00000-0000-0000-0000-000000000002') = 'pausada', 'cancelada y vencido lo pago, pausada sin gracia';
  raise notice 'ok, cancelada sigue hasta donde estaba pago o gratis, y después se pausa';
end $$;

rollback;
