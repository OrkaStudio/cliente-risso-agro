-- =====================================================================
--  TEST — los avisos de Mercado Pago y los pagos (COB-06, TRO-99, 14/12)
--
--  · Un cambio de estado de la suscripción se guarda (y cancelada, con fecha).
--  · Un cobro aprobado deja la cuenta paga un mes desde el fin de la prueba; el
--    aviso repetido no suma otro mes; el segundo cobro suma desde lo pago.
--  · Un cobro rechazado se registra y no cambia lo pago: vencido, la cuenta
--    pasa a «pago pendiente» y después de la gracia, a «pausada».
--  · El dueño ve sus pagos; otro, no; nadie los escribe desde la app.
--
--  No destructivo: corre en una transacción que termina en ROLLBACK.
-- =====================================================================
begin;

insert into auth.users (id, instance_id, email, phone, aud, role, created_at, updated_at, raw_app_meta_data, raw_user_meta_data,
  confirmation_token, recovery_token, email_change_token_new, email_change)
values
  ('d9900000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-000000000000', 'dueno@pagos.test', '5492249900001', 'authenticated', 'authenticated', now(), now(), '{}', '{}', '', '', '', ''),
  ('a9900000-0000-0000-0000-000000000002', '00000000-0000-0000-0000-000000000000', 'ajeno@pagos.test', '5492249900002', 'authenticated', 'authenticated', now(), now(), '{}', '{}', '', '', '', '');
insert into empresa (id, nombre) values ('e9900000-0000-0000-0000-000000000001', 'Pagos Agro');
insert into miembro_empresa (empresa_id, user_id, rol) values ('e9900000-0000-0000-0000-000000000001', 'd9900000-0000-0000-0000-000000000001', 'dueno');
update suscripcion set prueba_hasta = '2027-01-13T12:00:00-03:00', mp_preapproval_id = 'pre-1', mp_estado = 'pending'
where empresa_id = 'e9900000-0000-0000-0000-000000000001';

do $$
declare s public.suscripcion;
begin
  -- 1) Autorizada.
  assert interno.registrar_estado_preapproval('pre-1', 'e9900000-0000-0000-0000-000000000001', 'authorized'), 'debería registrar el estado';
  assert not interno.registrar_estado_preapproval('pre-otra', null, 'authorized'), 'una suscripción de ninguna cuenta no cambia nada';
  assert not interno.registrar_estado_preapproval('pre-1', 'e9900000-0000-0000-0000-000000000099', 'authorized'), 'con otra cuenta de referencia no cambia nada';

  -- 2) Primer cobro aprobado el día que termina la prueba: pago hasta un mes después.
  assert interno.registrar_cobro('pre-1', 'c-1', 'p-1', 'approved', true, 32900, '2027-01-13T10:00:00-03:00'), 'el primer cobro debería sumar un mes';
  select * into s from public.suscripcion where empresa_id = 'e9900000-0000-0000-0000-000000000001';
  assert s.pagado_hasta = '2027-02-13T12:00:00-03:00'::timestamptz, format('pago hasta inesperado: %s', s.pagado_hasta);

  -- 3) El aviso repetido no suma otro mes.
  assert not interno.registrar_cobro('pre-1', 'c-1', 'p-1', 'approved', true, 32900, '2027-01-13T10:00:00-03:00'), 'el repetido no debería sumar';
  assert (select pagado_hasta from public.suscripcion where empresa_id = s.empresa_id) = s.pagado_hasta, 'el repetido cambió lo pago';
  assert (select count(*) from public.pago where empresa_id = s.empresa_id) = 1, 'el repetido no debería crear otro pago';

  -- 4) Segundo cobro rechazado: se registra, no cambia lo pago.
  assert not interno.registrar_cobro('pre-1', 'c-2', 'p-2', 'rejected', false, 32900, '2027-02-13T10:00:00-03:00'), 'un rechazo no suma';
  assert (select estado from public.pago where mp_cobro_id = 'c-2') = 'rejected', 'el rechazo debería quedar registrado';

  -- Y el reintento aprobado del mismo cobro suma desde lo pago.
  assert interno.registrar_cobro('pre-1', 'c-2', 'p-3', 'approved', true, 32900, '2027-02-15T10:00:00-03:00'), 'el reintento aprobado debería sumar';
  assert (select pagado_hasta from public.suscripcion where empresa_id = s.empresa_id) = '2027-03-15T10:00:00-03:00'::timestamptz,
    'pagado dos días tarde: el mes cuenta desde el pago';
  assert (select mp_payment_id from public.pago where mp_cobro_id = 'c-2') = 'p-3', 'debería quedar el pago aprobado';

  -- 5) Cancelada: con fecha.
  perform interno.registrar_estado_preapproval('pre-1', null, 'cancelled');
  assert (select cancelada_at is not null and mp_estado = 'cancelled' from public.suscripcion where empresa_id = s.empresa_id), 'cancelada debería tener fecha';
  raise notice 'ok, estados y cobros se registran sin sumar dos veces';
end $$;

-- 6) Vencido con un cobro rechazado: pago pendiente y después pausada.
update public.suscripcion set mp_estado = 'authorized', cancelada_at = null, pagado_hasta = now() - interval '2 days'
where empresa_id = 'e9900000-0000-0000-0000-000000000001';
do $$
begin
  assert interno.estado_de_cuenta('e9900000-0000-0000-0000-000000000001') = 'pago_pendiente', 'vencido hace 2 días: pago pendiente';
  update public.suscripcion set pagado_hasta = now() - interval '8 days' where empresa_id = 'e9900000-0000-0000-0000-000000000001';
  assert interno.estado_de_cuenta('e9900000-0000-0000-0000-000000000001') = 'pausada', 'pasada la gracia: pausada';
  raise notice 'ok, sin pago la cuenta pasa a pago pendiente y después a pausada';
end $$;

-- 7) Quién ve los pagos.
set local role authenticated;
set local request.jwt.claims = '{"sub":"d9900000-0000-0000-0000-000000000001"}';
do $$
begin
  assert (select count(*) from public.pago) = 2, 'el dueño debería ver sus dos cobros';
  begin
    insert into public.pago (empresa_id, mp_cobro_id, mp_preapproval_id, estado) values ('e9900000-0000-0000-0000-000000000001', 'x', 'y', 'approved');
    raise exception 'FALLA: el dueño cargó un pago desde la app';
  exception when insufficient_privilege then null;
  end;
end $$;
reset role;
set local role authenticated;
set local request.jwt.claims = '{"sub":"a9900000-0000-0000-0000-000000000002"}';
do $$
begin
  assert (select count(*) from public.pago) = 0, 'FUGA: otro vio pagos ajenos';
  raise notice 'ok, los pagos los ve sólo el dueño y nadie los escribe desde la app';
end $$;
reset role;

rollback;
