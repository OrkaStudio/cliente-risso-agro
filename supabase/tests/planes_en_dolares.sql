-- =====================================================================
--  TEST — planes en dólares, fundadores, anual y comprobante (TASK-083)
--  No destructivo: corre en una transacción que termina en ROLLBACK.
--  Correr con el rol de servicio (psql como postgres).
-- =====================================================================
begin;
update suscripcion set exenta = true;
insert into interno.cotizacion (ars, fuente) values (1690, 'test');

insert into auth.users (id, instance_id, phone, aud, role, created_at, updated_at, raw_app_meta_data, raw_user_meta_data, confirmation_token, recovery_token, email_change_token_new, email_change)
select ('d9c00000-0000-0000-0000-' || lpad(n::text, 12, '0'))::uuid, '00000000-0000-0000-0000-000000000000', '54922488' || lpad(n::text, 5, '0'), 'authenticated', 'authenticated', now(), now(), '{}', '{}', '', '', '', ''
from generate_series(1, 103) n;
insert into empresa (id, nombre) select ('e9c00000-0000-0000-0000-' || lpad(n::text, 12, '0'))::uuid, 'Plan ' || n from generate_series(1, 103) n;
insert into miembro_empresa (empresa_id, user_id, rol)
select ('e9c00000-0000-0000-0000-' || lpad(n::text, 12, '0'))::uuid, ('d9c00000-0000-0000-0000-' || lpad(n::text, 12, '0'))::uuid, 'dueno' from generate_series(1, 103) n;

create function pg_temp.e(n int) returns uuid language sql as $$ select ('e9c00000-0000-0000-0000-' || lpad(n::text, 12, '0'))::uuid $$;
create function pg_temp.u(n int) returns uuid language sql as $$ select ('d9c00000-0000-0000-0000-' || lpad(n::text, 12, '0'))::uuid $$;
create function pg_temp.est(n int) returns text language sql as $$ select interno.estado_de_cuenta(pg_temp.e(n)) $$;
create function pg_temp.sus(n int) returns suscripcion language sql as $$ select s from suscripcion s where empresa_id = pg_temp.e(n) $$;
create function pg_temp.entra(n int) returns void language sql as $$ select set_config('request.jwt.claims', json_build_object('sub', pg_temp.u(n), 'role', 'authenticated')::text, true) $$;
create function pg_temp.suscribe(n int) returns void language sql as $$
  select interno.guardar_preapproval(pg_temp.e(n), 'pre' || n, 'authorized', 'a@b.test', p.monto, p.tipo_precio) from interno.preparar_suscripcion(pg_temp.u(n)) p $$;

do $$
declare r record; o orden_pago; v_hasta timestamptz; v_n int; ok boolean;
begin
  -- Precios: en prueba ve el de fundador, con el de lista al lado.
  perform pg_temp.entra(1);
  select * into r from mi_plan();
  assert r.estado = 'prueba' and r.mensual_usd = 15 and r.mensual = 25350 and r.mensual_lista = 33800 and r.anual = 253500 and r.anual_lista_usd = 200
     and r.lugares_libres = 100 and r.fundador_numero is null and not r.transferencia, format('mi_plan: %s', row_to_json(r));

  -- Suscribirse no da el lugar; pagar, sí.
  perform pg_temp.suscribe(1);
  assert interno.lugares_libres() = 100 and (pg_temp.sus(1)).fundador_at is null, 'suscribirse no reserva';
  assert interno.registrar_cobro('pre1', 'c1', 'p1', 'approved', true, 25350, now()), 'primer cobro';
  assert not interno.registrar_cobro('pre1', 'c1', 'p1', 'approved', true, 25350, now()), 'repetido no suma';
  assert (pg_temp.sus(1)).fundador_numero = 1 and interno.lugares_libres() = 99 and pg_temp.est(1) = 'al_dia', 'pagó: fundador 1';

  -- Falla la renovación: 5 días conserva el lugar, después lo pierde.
  update suscripcion set pagado_hasta = now() - interval '4 days' where empresa_id = pg_temp.e(1);
  assert pg_temp.est(1) = 'pago_pendiente' and interno.conserva_lugar(pg_temp.sus(1)), 'en la gracia conserva';
  update suscripcion set pagado_hasta = now() - interval '6 days' where empresa_id = pg_temp.e(1);
  assert pg_temp.est(1) = 'pausada' and not interno.conserva_lugar(pg_temp.sus(1)) and interno.lugares_libres() = 100, 'vencida la gracia se libera';

  -- El que canceló anda hasta el final de lo pago, sin gracia.
  update suscripcion set pagado_hasta = now() + interval '3 days', mp_estado = 'cancelled' where empresa_id = pg_temp.e(1);
  assert pg_temp.est(1) = 'al_dia' and interno.conserva_lugar(pg_temp.sus(1)), 'canceló: anda y conserva hasta el final';
  update suscripcion set pagado_hasta = now() - interval '1 hour' where empresa_id = pg_temp.e(1);
  assert pg_temp.est(1) = 'pausada' and not interno.conserva_lugar(pg_temp.sus(1)), 'canceló: sin gracia';
  -- En pausa tiene cinco días para volver con el precio de fundador; después paga la lista, aunque queden lugares.
  assert interno.lugares_libres() > 0 and interno.tipo_de_precio(pg_temp.e(1)) = 'fundador', 'recién pausada: última chance';
  update suscripcion set pagado_hasta = now() - interval '5 days 1 hour' where empresa_id = pg_temp.e(1);
  assert interno.tipo_de_precio(pg_temp.e(1)) = 'lista', 'pasaron los cinco días: precio normal';
  update suscripcion set pagado_hasta = now() - interval '1 hour' where empresa_id = pg_temp.e(1);

  -- Paga el año con la prueba por delante: el año arranca cuando termina, no pierde días.
  begin
    update suscripcion set prueba_hasta = now() + interval '24 days' where empresa_id = pg_temp.e(103);
    insert into orden_pago (empresa_id, medio, tipo, usd, cotizacion, monto) values (pg_temp.e(103), 'mp_unico', 'fundador', 150, 1690, 253500) returning * into o;
    perform interno.resolver_orden(o.id, true, 'mercado_pago', null, 'mp-antes');
    assert (pg_temp.sus(103)).pagado_hasta = (pg_temp.sus(103)).prueba_hasta + interval '1 year' and pg_temp.est(103) = 'al_dia', 'el año empieza al terminar la prueba';
    raise exception 'deshacer';
  exception when raise_exception then if sqlerrm <> 'deshacer' then raise; end if; end;

  -- Transferencia: sin CBU cargado no aparece.
  perform pg_temp.entra(2);
  begin perform pagar_por_transferencia(); assert false, 'sin CBU no debería'; exception when raise_exception then null; end;
  insert into interno.datos_transferencia (cbu, alias, titular) values ('0000', 'prueba.test', 'Prueba');
  select * into r from pagar_por_transferencia();
  assert r.monto = 253500 and r.vence_at > now() + interval '47 hours', 'orden de transferencia';
  -- El monto queda fijo 48 h aunque se mueva el dólar.
  insert into interno.cotizacion (ars, fuente) values (2000, 'test');
  assert (select monto from pagar_por_transferencia()) = 253500, 'monto fijo 48 h';
  delete from interno.cotizacion where ars = 2000;
  -- Un archivo o una orden ajena no pasan.
  begin perform mandar_comprobante(r.orden_id, pg_temp.e(3) || '/x.jpg'); assert false, 'archivo ajeno'; exception when raise_exception then null; end;
  perform pg_temp.entra(3);
  begin perform mandar_comprobante(r.orden_id, pg_temp.e(3) || '/x.jpg'); assert false, 'orden ajena'; exception when raise_exception then null; end;
  perform pg_temp.entra(2);
  perform mandar_comprobante(r.orden_id, pg_temp.e(2) || '/x.jpg');
  -- En revisión no se pausa aunque termine la prueba.
  update suscripcion set prueba_hasta = now() - interval '1 day' where empresa_id = pg_temp.e(2);
  assert pg_temp.est(2) = 'en_revision' and cuenta_habilitada(pg_temp.e(2)), 'en revisión anda';
  -- Rechazada: vuelve al estado anterior y puede mandar otro.
  begin perform interno.resolver_orden(r.orden_id, false, 'Lau', 'monto'); assert false, 'sin cuánto llegó'; exception when raise_exception then null; end;
  begin perform interno.resolver_orden(r.orden_id, false, 'Lau', 'monto', null, 253500); assert false, 'completo no se rechaza'; exception when raise_exception then null; end;
  assert interno.resolver_orden(r.orden_id, false, 'Lau', 'monto', null, 200000), 'rechazar';
  assert (select motivo = 'monto' and monto_recibido = 200000 from orden_pago where id = r.orden_id), 'guarda el motivo y cuánto llegó';
  assert pg_temp.est(2) = 'pausada', 'rechazada vuelve';
  -- Llegó menos: transfiere sólo la diferencia, en la misma orden, y lo que ya llegó no se pierde.
  assert (select orden_id = r.orden_id and monto = 53500 and recibido = 200000 from pagar_por_transferencia()), 'la diferencia';
  perform mandar_comprobante(r.orden_id, pg_temp.e(2) || '/y.jpg');
  assert interno.resolver_orden(r.orden_id, false, 'Lau', 'no_se_lee'), 'la segunda no se lee';
  assert (select monto = 53500 from pagar_por_transferencia()), 'lo que llegó sigue a cuenta';
  perform mandar_comprobante(r.orden_id, pg_temp.e(2) || '/y2.jpg');
  assert interno.resolver_orden(r.orden_id, false, 'Lau', 'monto', null, 50000), 'otra parte';
  assert (select monto = 3500 and recibido = 250000 from pagar_por_transferencia()), 'las partes se suman';
  perform mandar_comprobante(r.orden_id, pg_temp.e(2) || '/y3.jpg');
  assert interno.resolver_orden(r.orden_id, true, 'Fran', null, null, 5000), 'confirma el primero';
  assert (select monto = 1500 from interno.cobro_a_revisar where motivo = 'sobrante' and referencia = r.orden_id::text), 'lo que sobró se devuelve';
  assert not interno.resolver_orden(r.orden_id, true, 'Lau'), 'el segundo no repite';
  assert pg_temp.est(2) = 'al_dia' and (pg_temp.sus(2)).plan = 'anual' and (pg_temp.sus(2)).fundador_numero = 1
     and (pg_temp.sus(2)).pagado_hasta > now() + interval '364 days', format('anual pago: %s', pg_temp.sus(2));

  -- Por vencer, y renovar antes no pierde días.
  update suscripcion set pagado_hasta = now() + interval '12 days' where empresa_id = pg_temp.e(2);
  v_hasta := (pg_temp.sus(2)).pagado_hasta;
  assert pg_temp.est(2) = 'por_vencer', 'por vencer';
  o := interno.crear_orden(pg_temp.u(2), 'mp_unico');
  assert interno.resolver_orden(o.id, true, 'mercado_pago', null, 'mp-1'), 'pago único';
  assert (pg_temp.sus(2)).pagado_hasta = v_hasta + interval '1 year' and (pg_temp.sus(2)).fundador_numero = 1, 'renueva desde el vencimiento';
  -- El anual vencido también tiene gracia, y pagar ahí cuenta desde el vencimiento.
  update suscripcion set pagado_hasta = now() - interval '3 days' where empresa_id = pg_temp.e(2);
  v_hasta := (pg_temp.sus(2)).pagado_hasta;
  assert pg_temp.est(2) = 'pago_pendiente', 'anual con gracia';
  -- Manda el comprobante en la gracia y lo revisamos tarde: no pierde el lugar.
  select * into r from pagar_por_transferencia();
  perform mandar_comprobante(r.orden_id, pg_temp.e(2) || '/z.jpg');
  update suscripcion set pagado_hasta = now() - interval '7 days' where empresa_id = pg_temp.e(2);
  update orden_pago set enviada_at = now() - interval '3 days' where id = r.orden_id;
  assert interno.conserva_lugar(pg_temp.sus(2)), 'lo mandó a tiempo';
  perform interno.resolver_orden(r.orden_id, true, 'Lau');
  assert (pg_temp.sus(2)).fundador_numero = 1 and (pg_temp.sus(2)).pagado_hasta > now() + interval '355 days', 'revisado tarde no pierde';

  -- El caso de Juan (3): deja la tarjeta viendo USD 15 y el cupo se llena antes de su cobro.
  perform pg_temp.suscribe(3);
  for v_n in 4..102 loop
    perform pg_temp.suscribe(v_n);
    perform interno.registrar_cobro('pre' || v_n, 'c' || v_n, null, 'approved', true, 25350, now());
  end loop;
  assert interno.lugares_libres() = 0, format('cupo lleno: %s', interno.lugares_libres());
  assert interno.tipo_de_precio(pg_temp.e(103)) = 'lista', 'el que llega después paga la lista';
  assert interno.tipo_de_precio(pg_temp.e(3)) = 'fundador', 'Juan sigue viendo su precio';
  perform interno.registrar_cobro('pre3', 'c3', null, 'approved', true, 25350, now());
  assert (pg_temp.sus(3)).fundador_numero = 101 and interno.lugares_libres() = 0, 'Juan entra como 101';

  -- El de lista paga y no es fundador.
  perform pg_temp.suscribe(103);
  perform interno.registrar_cobro('pre103', 'c103', null, 'approved', true, 33800, now());
  assert (pg_temp.sus(103)).fundador_numero is null, 'lista no es fundador';

  -- Un fundador que no renovó y vuelve con el cupo lleno paga la lista y no recupera el lugar.
  update suscripcion set pagado_hasta = now() - interval '20 days' where empresa_id = pg_temp.e(6);
  perform pg_temp.suscribe(3);  -- Juan cambia la tarjeta: sigue siendo el 101.
  assert (pg_temp.sus(3)).fundador_numero = 101, 'cambiar la tarjeta no pierde el lugar';
  update suscripcion set exenta = false, fundador_at = now(), fundador_numero = 200, pagado_hasta = now() + interval '1 year'
  where empresa_id = (select empresa_id from suscripcion where fundador_at is null and empresa_id <> pg_temp.e(103) limit 1);
  assert interno.lugares_libres() = 0 and interno.tipo_de_precio(pg_temp.e(6)) = 'lista', 'perdió el lugar: lista';
  o := interno.crear_orden(pg_temp.u(6), 'mp_unico');
  assert o.monto = 338000, 'el año de lista';
  perform interno.resolver_orden(o.id, true, 'mercado_pago', null, 'mp-6');
  assert (pg_temp.sus(6)).fundador_numero is null and not interno.conserva_lugar(pg_temp.sus(6)), 'no lo recupera solo';

  -- Pasa al año: la suscripción de Mercado Pago queda para cancelar.
  o := interno.crear_orden(pg_temp.u(4), 'mp_unico');
  v_hasta := (pg_temp.sus(4)).pagado_hasta;
  perform interno.resolver_orden(o.id, true, 'mercado_pago', null, 'mp-4');
  assert (pg_temp.sus(4)).pagado_hasta = v_hasta + interval '1 year', 'el año arranca al terminar el mes pago';
  assert exists (select 1 from interno.suscripciones_a_cancelar() where empresa_id = pg_temp.e(4)), 'sobra la suscripción';

  -- Entra un cobro mensual atrasado: sigue anual, suma el mes, se sigue cancelando y queda para revisar.
  v_hasta := (pg_temp.sus(4)).pagado_hasta;
  perform interno.registrar_cobro('pre4', 'c4-tarde', null, 'approved', true, 25350, now());
  assert (pg_temp.sus(4)).plan = 'anual' and (pg_temp.sus(4)).metodo = 'manual' and (pg_temp.sus(4)).pagado_hasta = v_hasta + interval '1 month', 'mes atrasado';
  assert exists (select 1 from interno.suscripciones_a_cancelar() where empresa_id = pg_temp.e(4)), 'se sigue cancelando';
  assert exists (select 1 from interno.cobro_a_revisar where referencia = 'c4-tarde'), 'a revisar';
  -- La misma orden pagada dos veces, y una devolución: a revisar, sin tocar la cuenta.
  v_hasta := (pg_temp.sus(4)).pagado_hasta;
  assert not interno.resolver_orden(o.id, true, 'mercado_pago', null, 'mp-4bis'), 'doble no suma';
  assert not interno.resolver_orden(o.id, true, 'mercado_pago', null, 'mp-4'), 'repetido no suma';
  perform interno.registrar_cobro('pre4', 'c4-tarde', null, 'charged_back', false, 25350, now());
  assert (select count(*) from interno.cobro_a_revisar where referencia in ('mp-4bis', 'mp-4', 'c4-tarde')) = 3 and (pg_temp.sus(4)).pagado_hasta = v_hasta, 'doble y devuelto';
  -- Elige volver al mensual con el año pago: esa suscripción no sobra, y no se le pide renovar.
  perform interno.guardar_preapproval(pg_temp.e(4), 'pre4-b', 'authorized', 'a@b.test', 25350, 'fundador');
  assert not exists (select 1 from interno.suscripciones_a_cancelar() where empresa_id = pg_temp.e(4)), 'la nueva no se cancela';
  update suscripcion set pagado_hasta = now() + interval '5 days' where empresa_id = pg_temp.e(4);
  assert pg_temp.est(4) = 'al_dia', 'con la tarjeta puesta no está por vencer';
  perform interno.registrar_cobro('pre4-b', 'c4-b', null, 'approved', true, 25350, now() + interval '5 days');
  assert (pg_temp.sus(4)).plan = 'mensual' and (pg_temp.sus(4)).metodo = 'mp_auto', 'pasó al mes';

  -- Se arrepiente y se le devuelve: pierde el lugar y vuelve a donde estaba.
  begin perform interno.registrar_arrepentimiento((select id from pago where mp_cobro_id = 'c7')); assert false, 'con la suscripción viva no'; exception when raise_exception then null; end;
  perform interno.registrar_estado_preapproval('pre7', null, 'cancelled');
  v_n := interno.lugares_libres();
  assert interno.registrar_arrepentimiento((select id from pago where mp_cobro_id = 'c7')), 'arrepentimiento';
  assert not interno.registrar_arrepentimiento((select id from pago where mp_cobro_id = 'c7')), 'no se repite';
  assert (pg_temp.sus(7)).fundador_numero is null and pg_temp.est(7) = 'prueba', 'en la prueba, vuelve a la prueba';
  update suscripcion set prueba_hasta = now() - interval '1 day' where empresa_id = pg_temp.e(7);
  assert pg_temp.est(7) = 'pausada', 'sin prueba, pausada';
  -- Se arrepiente de renovar el año: le queda lo que ya tenía pago, con su lugar.
  v_hasta := (pg_temp.sus(2)).pagado_hasta;
  o := interno.crear_orden(pg_temp.u(2), 'mp_unico');
  perform interno.resolver_orden(o.id, true, 'mercado_pago', null, 'mp-2b');
  perform interno.registrar_arrepentimiento((select id from pago where orden_id = o.id));
  assert (pg_temp.sus(2)).pagado_hasta = v_hasta and (pg_temp.sus(2)).fundador_numero = 1, 'arrepentido de renovar';

  -- Cada pago sabe cuántos dólares fue; si el monto no sale de ningún precio, no se inventa.
  assert (select usd from pago where orden_id = o.id) = o.usd, 'el anual, los de su orden';
  assert (select interno.usd_del_pago(p) from jsonb_populate_record(null::pago, '{"monto": 25350}') p) = 15, 'el mensual, por su cotización';
  assert (select interno.usd_del_pago(p) from jsonb_populate_record(null::pago, '{"monto": 25351}') p) is null, 'no se inventa';

  -- Vale siempre la última cotización, aunque sea vieja (Lau, 30/12). Sin ninguna no hay orden.
  update interno.cotizacion set tomada_at = now() - interval '40 days';
  assert (interno.crear_orden(pg_temp.u(103), 'mp_unico')).monto > 0, 'con la última conocida';
  delete from interno.cotizacion;
  begin perform interno.crear_orden(pg_temp.u(4), 'mp_unico'); assert false, 'sin dólar no hay orden'; exception when raise_exception then null; end;
end $$;

-- La app no escribe ni ve lo interno; un dueño no ve lo de otro.
select pg_temp.entra(5);
set local role authenticated;
do $$ begin
  assert (select count(*) from orden_pago) = 0, 'no ve órdenes ajenas';
  begin update orden_pago set estado = 'confirmada'; assert false; exception when insufficient_privilege then null; end;
  begin update suscripcion set fundador_numero = 7; assert false; exception when insufficient_privilege then null; end;
  begin perform 1 from interno.datos_transferencia; assert false; exception when insufficient_privilege then null; end;
end $$;
rollback;
\echo 'OK planes_en_dolares'
