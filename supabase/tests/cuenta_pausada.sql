-- =====================================================================
--  TEST — una cuenta pausada no se puede cargar (COB-02, TRO-95, 14/12)
--
--  · Con la prueba vencida y sin pago, la app no puede dar de alta, cambiar
--    ni borrar nada de la cuenta; leer, sí.
--  · El mensaje es el que se le muestra al productor (P0001).
--  · Exenta, en prueba o al día: se carga como siempre.
--  · Pedir y deshacer la baja anda aunque esté pausada.
--  · El rol de servicio (bot, correcciones a mano) no se frena.
--  · Toda tabla nueva con empresa_id tiene el freno, o está en la lista de
--    excepciones de la migración.
--
--  No destructivo: corre en una transacción que termina en ROLLBACK.
--  Correr con el rol de servicio (psql como postgres).
-- =====================================================================
begin;

insert into auth.users (id, instance_id, email, phone, aud, role, created_at, updated_at, raw_app_meta_data, raw_user_meta_data,
  confirmation_token, recovery_token, email_change_token_new, email_change)
values
  ('d9500000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-000000000000', 'dueno@pausada.test', '5492249500001', 'authenticated', 'authenticated', now(), now(), '{}', '{}', '', '', '', '');

insert into empresa (id, nombre) values ('e9500000-0000-0000-0000-000000000001', 'Pausada Agro');
insert into miembro_empresa (empresa_id, user_id, rol) values
  ('e9500000-0000-0000-0000-000000000001', 'd9500000-0000-0000-0000-000000000001', 'dueno');
insert into campo (id, empresa_id, nombre, contorno) values
  ('c9500000-0000-0000-0000-000000000001', 'e9500000-0000-0000-0000-000000000001', 'La Pausada', '[[-36,-59],[-36.01,-59],[-36.01,-59.01]]');

-- Vence la prueba.
update public.suscripcion set prueba_hasta = now() - interval '1 day' where empresa_id = 'e9500000-0000-0000-0000-000000000001';

-- 1) Pausada: no se escribe; se lee.
set local role authenticated;
set local request.jwt.claims = '{"sub":"d9500000-0000-0000-0000-000000000001"}';
do $$
declare v_msg text;
begin
  assert public.estado_cuenta('e9500000-0000-0000-0000-000000000001') = 'pausada', 'la cuenta debería estar pausada';
  assert (select count(*) from public.campo where empresa_id = 'e9500000-0000-0000-0000-000000000001') = 1, 'pausada, debería poder leer sus campos';

  begin
    insert into public.potrero (empresa_id, campo_id, nombre, poligono)
    values ('e9500000-0000-0000-0000-000000000001', 'c9500000-0000-0000-0000-000000000001', '1A', '[[-36,-59],[-36.005,-59],[-36.005,-59.005]]');
    raise exception 'FALLA: dio de alta un potrero con la cuenta pausada';
  exception when raise_exception then
    get stacked diagnostics v_msg = message_text;
    if v_msg like 'FALLA%' then raise; end if;
    assert v_msg like 'La cuenta está pausada%', format('mensaje inesperado: %s', v_msg);
  end;

  begin
    update public.campo set nombre = 'Otro nombre' where id = 'c9500000-0000-0000-0000-000000000001';
    raise exception 'FALLA: cambió un campo con la cuenta pausada';
  exception when raise_exception then
    get stacked diagnostics v_msg = message_text;
    if v_msg like 'FALLA%' then raise; end if;
  end;

  begin
    delete from public.campo where id = 'c9500000-0000-0000-0000-000000000001';
    raise exception 'FALLA: borró un campo con la cuenta pausada';
  exception when raise_exception then
    get stacked diagnostics v_msg = message_text;
    if v_msg like 'FALLA%' then raise; end if;
  end;

  -- La baja anda pausada.
  perform public.pedir_baja();
  perform public.deshacer_baja();
  raise notice 'ok, pausada no se carga, se lee y se puede pedir la baja';
end $$;
reset role;

-- 2) El rol de servicio no se frena (bot, correcciones a mano).
select set_config('request.jwt.claims', '', true);
do $$
begin
  update public.campo set nombre = 'Corregido a mano' where id = 'c9500000-0000-0000-0000-000000000001';
  assert (select nombre from public.campo where id = 'c9500000-0000-0000-0000-000000000001') = 'Corregido a mano', 'el rol de servicio debería poder escribir';
  raise notice 'ok, el rol de servicio escribe aunque esté pausada';
end $$;

-- 3) Exenta, en prueba y al día: se carga como siempre.
create temp table habilitada (nombre text, prueba_hasta timestamptz, exenta boolean, mp_estado text, pagado_hasta timestamptz);
insert into habilitada values
  ('exenta',  now() - interval '1 day',   true,  null,         null),
  ('prueba',  now() + interval '5 days',  false, null,         null),
  ('al día',  now() - interval '40 days', false, 'authorized', now() + interval '10 days');
grant select on habilitada to authenticated;

do $$
declare c record; n int := 0;
begin
  for c in select * from habilitada loop
    update public.suscripcion
    set prueba_hasta = c.prueba_hasta, exenta = c.exenta, mp_estado = c.mp_estado, pagado_hasta = c.pagado_hasta
    where empresa_id = 'e9500000-0000-0000-0000-000000000001';
    perform set_config('request.jwt.claims', '{"sub":"d9500000-0000-0000-0000-000000000001"}', true);
    execute 'set local role authenticated';
    update public.campo set nombre = 'Campo ' || c.nombre where id = 'c9500000-0000-0000-0000-000000000001';
    execute 'reset role';
    perform set_config('request.jwt.claims', '', true);
    assert (select nombre from public.campo where id = 'c9500000-0000-0000-0000-000000000001') = 'Campo ' || c.nombre,
      format('«%s»: debería poder cargar', c.nombre);
    n := n + 1;
  end loop;
  raise notice 'ok, exenta, en prueba y al día cargan como siempre (% casos)', n;
end $$;

-- 4) Toda tabla con empresa_id tiene el freno o está en las excepciones.
do $$
declare faltan text;
begin
  select string_agg(c.table_name, ', ' order by c.table_name) into faltan
  from information_schema.columns c
  join information_schema.tables t using (table_schema, table_name)
  where c.table_schema = 'public' and c.column_name = 'empresa_id' and t.table_type = 'BASE TABLE'
    and c.table_name not in ('suscripcion', 'baja', 'miembro_empresa', 'acceso_quitado', 'aviso_preferencia', 'pago', 'orden_pago', 'pedido_datos')
    and c.table_name not like 'wa\_%'
    and not exists (
      select 1 from pg_trigger g
      where g.tgrelid = format('public.%I', c.table_name)::regclass and g.tgname = 'cuenta_pausada_no_escribe'
    );
  assert faltan is null, format('tablas con empresa_id sin el freno de cuenta pausada: %s (sumarlas a la migración o a las excepciones)', faltan);
  raise notice 'ok, todas las tablas de la cuenta tienen el freno';
end $$;

rollback;
