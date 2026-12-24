-- =====================================================================
--  TEST — Mercado Pago de punta a punta, en la base (TASK-083, 24/12)
--  Alta por link, cambio de tarjeta, monto fijado, año por Mercado Pago, avisos y la lectura en pausa.
--  No destructivo: corre en una transacción que termina en ROLLBACK.
-- =====================================================================
begin;
insert into auth.users (id, instance_id, phone, aud, role, created_at, updated_at, raw_app_meta_data, raw_user_meta_data, confirmation_token, recovery_token, email_change_token_new, email_change)
values ('d9d00000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-000000000000', '5492249400001', 'authenticated', 'authenticated', now(), now(), '{}', '{"nombre":"Ana"}', '', '', '', '');
insert into empresa (id, nombre) values ('e9d00000-0000-0000-0000-000000000001', 'MP Agro');
insert into miembro_empresa (empresa_id, user_id, rol) values ('e9d00000-0000-0000-0000-000000000001', 'd9d00000-0000-0000-0000-000000000001', 'dueno');
insert into wa_vinculo (telefono, user_id, empresa_id) values ('5492249400001', 'd9d00000-0000-0000-0000-000000000001', 'e9d00000-0000-0000-0000-000000000001');
update suscripcion set exenta = true where empresa_id <> 'e9d00000-0000-0000-0000-000000000001';
insert into interno.cotizacion (ars, fuente) values (1690, 'test');
create function pg_temp.s() returns suscripcion language sql as $$ select s from suscripcion s where empresa_id = 'e9d00000-0000-0000-0000-000000000001' $$;
create function pg_temp.est() returns text language sql as $$ select interno.estado_de_cuenta('e9d00000-0000-0000-0000-000000000001') $$;
create function pg_temp.toca() returns text language sql as $$ select tipo from interno.avisos_de_cobro_pendientes() where empresa_id = 'e9d00000-0000-0000-0000-000000000001' $$;
create function pg_temp.marca() returns text language plpgsql as $$ declare a record; begin
  select * into a from interno.avisos_de_cobro_pendientes() where empresa_id = 'e9d00000-0000-0000-0000-000000000001';
  perform interno.marcar_aviso_de_cobro(a.empresa_id, a.tipo, a.clave, a.vinculo_id, 'enviado'); return a.tipo; end $$;

do $$
declare e uuid := 'e9d00000-0000-0000-0000-000000000001'; u uuid := 'd9d00000-0000-0000-0000-000000000001'; r record; o orden_pago; v timestamptz;
begin
  -- El link no cambia nada hasta que pone la tarjeta.
  perform interno.guardar_plan_mp('plan1', e, 25350, 'fundador');
  assert (pg_temp.s()).mp_preapproval_id is null, 'el link no es una suscripción';
  assert interno.registrar_suscripcion('preA', 'plan1', 'pending') = 'sin_tarjeta', 'sin tarjeta';
  assert interno.registrar_suscripcion('preX', 'otro', 'authorized') = 'ajena', 'ajena';
  assert interno.registrar_suscripcion('preA', 'plan1', 'authorized') = 'alta', 'alta';
  assert interno.registrar_suscripcion('preA', 'plan1', 'authorized') = 'estado', 'repetida';
  assert (pg_temp.s()).monto = 25350 and (pg_temp.s()).precio_aceptado = 'fundador', 'monto y precio que aceptó';

  -- Cambia la tarjeta: la vieja queda para cancelar y un aviso repetido no la revive.
  perform interno.guardar_plan_mp('plan2', e, 25350, 'fundador');
  assert interno.registrar_suscripcion('preB', 'plan2', 'authorized') = 'alta', 'tarjeta nueva';
  assert (select array_agg(mp_preapproval_id) from interno.suscripciones_a_cancelar()) = array['preA'], 'se cancela sólo la vieja';
  assert interno.registrar_suscripcion('preA', 'plan1', 'authorized') = 'reemplazada' and (pg_temp.s()).mp_preapproval_id = 'preB', 'no la revive';
  perform interno.registrar_suscripcion('preA', 'plan1', 'cancelled');
  assert not exists (select 1 from interno.suscripciones_a_cancelar()) and (pg_temp.s()).mp_estado = 'authorized', 'cancelada la vieja, la nueva sigue';

  -- A 3 días se fija el monto, una sola vez, y recién ahí se avisa.
  update suscripcion set prueba_hasta = now() + interval '5 days' where empresa_id = e;
  assert not exists (select 1 from interno.montos_a_fijar()), 'a 5 días no';
  update suscripcion set prueba_hasta = now() + interval '2 days 20 hours' where empresa_id = e;
  insert into interno.cotizacion (ars, fuente) values (1800, 'test');
  select * into r from interno.montos_a_fijar();
  assert r.mp_preapproval_id = 'preB' and r.monto = 27000, 'monto al dólar de hoy';
  assert pg_temp.toca() is null, 'sin fijar no se avisa';
  perform interno.fijar_monto('preB', r.monto, r.vence);
  insert into interno.cotizacion (ars, fuente) values (1900, 'test');
  assert not exists (select 1 from interno.montos_a_fijar()), 'fijado, no se mueve';
  assert (select monto from interno.preparar_suscripcion(u)) = 27000, 'cambiar la tarjeta no cambia el monto avisado';
  select * into r from interno.avisos_de_cobro_pendientes();
  assert r.tipo = 'cobro_proximo' and r.monto = 27000, 'aviso con el monto que se va a cobrar';
  perform pg_temp.marca();
  assert pg_temp.toca() is null, 'una vez';

  -- El día del cobro: horas sin noticias no es una deuda; un rechazo, sí.
  update suscripcion set prueba_hasta = now() - interval '5 hours' where empresa_id = e;
  assert pg_temp.est() = 'prueba', 'todavía cobrando';
  perform interno.registrar_cobro('preB', 'c1', 'p1', 'rejected', false, 27000, now());
  assert pg_temp.est() = 'pago_pendiente' and pg_temp.toca() = 'cobro_rechazado', 'rechazado';
  -- Mercado Pago la pausa: conserva los 7 días.
  perform interno.registrar_suscripcion('preB', 'plan2', 'paused');
  assert pg_temp.est() = 'pago_pendiente', 'pausada por Mercado Pago, dentro de los 7 días';
  perform interno.registrar_suscripcion('preB', 'plan2', 'authorized');
  assert interno.registrar_cobro('preB', 'c1', 'p1', 'approved', true, 27000, now()), 'al final entró';
  assert pg_temp.est() = 'al_dia' and (pg_temp.s()).fundador_numero is not null, 'al día y fundador';
  assert pg_temp.marca() = 'entro_pago' and pg_temp.toca() is null, 'entró tu pago, una vez';

  -- La tarjeta vieja alcanzó a cobrar: se reconoce y el equipo lo ve.
  v := (pg_temp.s()).pagado_hasta;
  assert interno.registrar_cobro('preA', 'c2', 'p2', 'approved', true, 27000, now()), 'cobro de la vieja';
  assert (pg_temp.s()).pagado_hasta > v and exists (select 1 from interno.cobro_a_revisar where empresa_id = e and motivo = 'pago_doble'), 'vale y se avisa';

  -- Paga el año por Mercado Pago: monto justo, una vez, y la mensual sobra.
  o := interno.crear_orden(u, 'mp_unico');
  begin perform interno.registrar_pago_del_anio(o.id, 'y1', 'approved', o.monto - 1); assert false, 'monto distinto'; exception when raise_exception then null; end;
  assert interno.registrar_pago_del_anio(o.id, 'y0', 'rejected', o.monto) = 'rejected', 'rechazado no cambia la orden';
  assert interno.registrar_pago_del_anio(o.id, 'y1', 'approved', o.monto) = 'año pago', 'año pago';
  assert interno.registrar_pago_del_anio(o.id, 'y1', 'approved', o.monto) = 'repetido', 'repetido';
  assert interno.registrar_pago_del_anio(e, 'y1', 'approved', 1) = 'ajeno', 'un pago que no es de una orden';
  assert (pg_temp.s()).metodo = 'manual' and exists (select 1 from interno.suscripciones_a_cancelar() where mp_preapproval_id = 'preB'), 'la mensual sobra';
  perform interno.registrar_pago_del_anio(o.id, 'y1', 'refunded', o.monto);
  assert exists (select 1 from interno.cobro_a_revisar where referencia = 'y1' and motivo = 'devuelto'), 'devolución a revisar';
  perform interno.registrar_suscripcion('preB', 'plan2', 'cancelled');

  -- El año: 15, 7, 2 y el día; el más urgente saltea a los otros.
  delete from interno.aviso_cobro_enviado where empresa_id = e;
  update pago set aprobado_at = now() - interval '300 days' where empresa_id = e;
  update suscripcion set pagado_hasta = now() + interval '20 days' where empresa_id = e;
  assert pg_temp.toca() is null, 'a 20 días nada';
  update suscripcion set pagado_hasta = now() + interval '14 days' where empresa_id = e;
  assert pg_temp.marca() = 'anual_15' and pg_temp.toca() is null, 'a 15';
  update suscripcion set pagado_hasta = date_trunc('day', now() at time zone 'America/Argentina/Buenos_Aires') at time zone 'America/Argentina/Buenos_Aires' + interval '2 days 12 hours' where empresa_id = e;
  assert pg_temp.marca() = 'anual_2' and pg_temp.toca() is null, 'a 2, y saltea el de 7';
  update suscripcion set pagado_hasta = now() - interval '1 day' where empresa_id = e;
  assert pg_temp.marca() = 'anual_hoy' and pg_temp.toca() is null, 'venció de madrugada: avisa igual, una vez';
  update suscripcion set pagado_hasta = now() - interval '6 days 2 hours' where empresa_id = e;
  assert pg_temp.marca() = 'gracia_ultimo' and pg_temp.toca() is null, 'último día';
  update suscripcion set pagado_hasta = now() - interval '7 days 2 hours' where empresa_id = e;
  assert pg_temp.est() = 'pausada' and pg_temp.marca() = 'en_pausa' and pg_temp.toca() is null, 'quedó en pausa, una vez';
  update suscripcion set pagado_hasta = now() - interval '60 days' where empresa_id = e;
  assert pg_temp.toca() is null, 'pausada hace mucho: no se le escribe';

  -- Transfirió una parte del año y al final paga por mes: esa parte se devuelve.
  insert into orden_pago (empresa_id, medio, tipo, usd, cotizacion, monto, estado, monto_recibido, resuelta_at, motivo)
  values (e, 'transferencia', 'fundador', 150, 1690, 253500, 'rechazada', 100000, now(), 'monto');
  perform interno.guardar_plan_mp('plan3', e, 25350, 'fundador');
  perform interno.registrar_suscripcion('preC', 'plan3', 'authorized');
  perform interno.registrar_cobro('preC', 'c3', 'p3', 'approved', true, 25350, now());
  assert exists (select 1 from interno.cobro_a_revisar where empresa_id = e and motivo = 'sobrante' and monto = 100000), 'la parte transferida queda para devolver';
  assert (pg_temp.s()).metodo = 'mp_auto', 'y sigue por mes';

  -- Vuelve después de la pausa: pone la tarjeta y la cuenta anda ya, aunque el cobro tarde. Si lo rechazan, no.
  update suscripcion set pagado_hasta = now() - interval '40 days', mp_estado = 'cancelled' where empresa_id = e;
  assert pg_temp.est() = 'pausada', 'en pausa';
  perform interno.guardar_plan_mp('plan4', e, 25350, 'fundador');
  perform interno.registrar_suscripcion('preD', 'plan4', 'authorized');
  assert pg_temp.est() = 'al_dia', 'puso la tarjeta: anda';
  perform interno.registrar_cobro('preD', 'c4', 'p4', 'rejected', false, 25350, now());
  assert pg_temp.est() = 'pausada', 'rechazado: sigue en pausa';
  perform interno.registrar_cobro('preD', 'c4', 'p4', 'approved', true, 25350, now());
  assert pg_temp.est() = 'al_dia', 'entró';
end $$;

-- En pausa no se lee por fuera de la app, y un cambio avisa en vez de no hacer nada.
insert into campo (id, empresa_id, nombre) values ('c9d00000-0000-0000-0000-000000000001', 'e9d00000-0000-0000-0000-000000000001', 'La Prueba');
insert into lluvia (empresa_id, campo_id, fecha, mm) values ('e9d00000-0000-0000-0000-000000000001', 'c9d00000-0000-0000-0000-000000000001', current_date, 10);
set local request.jwt.claims = '{"sub":"d9d00000-0000-0000-0000-000000000001","role":"authenticated"}';
set local role authenticated;
do $$ begin
  assert (select count(*) from lluvia) = 1, 'al día, ve lo suyo';
end $$;
reset role;
update suscripcion set pagado_hasta = now() - interval '30 days', mp_estado = 'cancelled' where empresa_id = 'e9d00000-0000-0000-0000-000000000001';
set local role authenticated;
do $$ begin
  assert (select estado from mi_plan()) = 'pausada', 'pausada';
  assert (select count(*) from lluvia) = 0, 'FUGA: en pausa se lee';
  assert (select count(*) from v_flujo_caja) = 0 and (select count(*) from v_pendientes) = 0, 'FUGA: por las vistas';
  assert (select count(*) from campo) = 1, 'el campo sigue: la app sabe que la cuenta no es nueva';
  begin update lluvia set mm = 1; assert false, 'un cambio en pausa tiene que avisar'; exception when raise_exception then null; end;
end $$;
reset role;
-- Toda tabla con el freno de carga tiene el de lectura, salvo las que la app necesita para arrancar.
do $$ declare faltan text; begin
  select string_agg(t.tgrelid::regclass::text, ', ') into faltan from pg_trigger t
  where t.tgname = 'cuenta_pausada_no_escribe' and t.tgrelid::regclass::text not in ('campo', 'potrero', 'establecimiento', 'invitacion', 'categoria_movimiento', 'cotizacion_gordo')
    and not exists (select 1 from pg_policy p where p.polrelid = t.tgrelid and p.polname = 'cuenta_pausada_no_lee');
  assert faltan is null, 'se leen en pausa: ' || faltan;
end $$;
rollback;
