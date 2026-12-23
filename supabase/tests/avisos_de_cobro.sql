-- =====================================================================
--  TEST — avisos de fin de prueba y de cobro rechazado (COB-09, TRO-102)
--
--  · A cada cuenta le toca sólo el aviso más urgente que falta.
--  · Un aviso marcado no vuelve; uno más urgente deja salteados los viejos.
--  · Suscripta (autorizada) no recibe avisos de fin de prueba.
--  · Pago pendiente: cobro rechazado y, el último día, gracia_ultimo.
--  · El lanzamiento avisa a las cuentas viejas una vez.
--  · Sólo al dueño con WhatsApp vinculado; las exentas, nunca.
--
--  No destructivo: corre en una transacción que termina en ROLLBACK.
-- =====================================================================
begin;

insert into auth.users (id, instance_id, email, phone, aud, role, created_at, updated_at, raw_app_meta_data, raw_user_meta_data,
  confirmation_token, recovery_token, email_change_token_new, email_change)
values ('d9b00000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-000000000000', 'dueno@avisos.test', '5492249300001', 'authenticated', 'authenticated', now(), now(), '{}', '{"nombre":"Daniel"}', '', '', '', '');
insert into empresa (id, nombre) values ('e9b00000-0000-0000-0000-000000000001', 'Avisos Agro');
insert into miembro_empresa (empresa_id, user_id, rol) values ('e9b00000-0000-0000-0000-000000000001', 'd9b00000-0000-0000-0000-000000000001', 'dueno');
insert into wa_vinculo (id, telefono, user_id, empresa_id) values ('a9b00000-0000-0000-0000-000000000001', '5492249300001', 'd9b00000-0000-0000-0000-000000000001', 'e9b00000-0000-0000-0000-000000000001');
-- Que ninguna otra cuenta de la base local se meta en las cuentas de este test.
update suscripcion set exenta = true where empresa_id <> 'e9b00000-0000-0000-0000-000000000001';

insert into interno.cotizacion (ars, fuente) values (1690, 'test');

create temp view aviso as select * from interno.avisos_de_cobro_pendientes() where empresa_id = 'e9b00000-0000-0000-0000-000000000001';

do $$
declare a record;
begin
  -- Faltan 20 días: nada.
  update suscripcion set prueba_hasta = now() + interval '20 days' where empresa_id = 'e9b00000-0000-0000-0000-000000000001';
  assert (select count(*) from aviso) = 0, 'con 20 días no hay aviso';

  -- Faltan 6 días: prueba_7, con el nombre y el precio.
  update suscripcion set prueba_hasta = now() + interval '6 days' where empresa_id = 'e9b00000-0000-0000-0000-000000000001';
  select * into a from aviso;
  assert a.tipo = 'prueba_7' and a.nombre = 'Daniel' and a.telefono = '5492249300001' and a.precio > 0, format('aviso inesperado: %s', row_to_json(a));
  perform interno.marcar_aviso_de_cobro(a.empresa_id, a.tipo, a.clave, a.vinculo_id, 'enviado');
  assert (select count(*) from aviso) = 0, 'marcado, no vuelve';

  -- Faltan 2 días: prueba_2.
  update suscripcion set prueba_hasta = now() + interval '1 day 20 hours' where empresa_id = 'e9b00000-0000-0000-0000-000000000001';
  assert (select tipo from aviso) = 'prueba_2', 'con 2 días: prueba_2';

  -- Suscripta: no se le avisa el fin de la prueba.
  update suscripcion set mp_estado = 'authorized' where empresa_id = 'e9b00000-0000-0000-0000-000000000001';
  assert (select count(*) from aviso) = 0, 'suscripta no recibe aviso de fin de prueba';
  update suscripcion set mp_estado = null where empresa_id = 'e9b00000-0000-0000-0000-000000000001';

  -- Último día, sin haber mandado prueba_2: va el último y deja salteado prueba_2.
  update suscripcion set prueba_hasta = now() + interval '10 hours' where empresa_id = 'e9b00000-0000-0000-0000-000000000001';
  select * into a from aviso;
  assert a.tipo = 'prueba_ultimo', format('el último día debería ir prueba_ultimo, fue %s', a.tipo);
  perform interno.marcar_aviso_de_cobro(a.empresa_id, a.tipo, a.clave, a.vinculo_id, 'enviado');
  assert (select resultado from interno.aviso_cobro_enviado where empresa_id = a.empresa_id and tipo = 'prueba_2') = 'salteado', 'prueba_2 debería quedar salteado';
  assert (select count(*) from aviso) = 0, 'no quedan avisos de esta prueba';
  raise notice 'ok, los avisos de fin de prueba salen una vez y el más urgente';

  -- Cobro rechazado y último día de gracia.
  update suscripcion set mp_estado = 'authorized', pagado_hasta = now() - interval '2 days' where empresa_id = 'e9b00000-0000-0000-0000-000000000001';
  select * into a from aviso;
  assert a.tipo = 'cobro_rechazado', format('vencido hace 2 días: cobro_rechazado, fue %s', a.tipo);
  perform interno.marcar_aviso_de_cobro(a.empresa_id, a.tipo, a.clave, a.vinculo_id, 'enviado');
  update suscripcion set pagado_hasta = now() - interval '6 days 2 hours' where empresa_id = 'e9b00000-0000-0000-0000-000000000001';
  assert (select tipo from aviso) = 'gracia_ultimo', 'el último día de gracia: gracia_ultimo';
  raise notice 'ok, cobro rechazado y último día de gracia';

  -- Exenta: nunca.
  update suscripcion set exenta = true where empresa_id = 'e9b00000-0000-0000-0000-000000000001';
  assert (select count(*) from aviso) = 0, 'una exenta no recibe avisos';

  -- Lanzamiento: una cuenta vieja arranca y recibe el aviso.
  update suscripcion set exenta = false, prueba_hasta = null, pagado_hasta = null, mp_estado = null where empresa_id = 'e9b00000-0000-0000-0000-000000000001';
  perform public.arrancar_prueba_de_cuentas_viejas(now());
  assert (select tipo from aviso) = 'lanzamiento', 'la cuenta vieja debería recibir el aviso de lanzamiento';
  raise notice 'ok, el lanzamiento avisa a las cuentas viejas';
end $$;

rollback;
