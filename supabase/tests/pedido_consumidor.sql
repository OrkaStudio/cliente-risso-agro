-- COB-12: pedidos de arrepentimiento y de baja sin sesión.
begin;

do $$
declare
  v_a bigint;
  v_b bigint;
  v_c bigint;
  v_empresa uuid;
begin
  -- Un celular cualquiera: queda guardado, sin cuenta.
  v_a := interno.registrar_pedido_consumidor('baja', '+5492990000001', ' Juan ', '');
  if v_a is null then raise exception 'no devolvió número de trámite'; end if;
  if (select empresa_id from interno.pedido_consumidor where id = v_a) is not null then
    raise exception 'un celular sin cuenta no debería tener empresa';
  end if;
  if (select nombre from interno.pedido_consumidor where id = v_a) <> 'Juan'
     or (select detalle from interno.pedido_consumidor where id = v_a) is not null then
    raise exception 'no limpió nombre o detalle';
  end if;

  -- Repetido en 24 horas: mismo trámite.
  v_b := interno.registrar_pedido_consumidor('baja', '+5492990000001');
  if v_b <> v_a then raise exception 'el pedido repetido abrió otro trámite (% y %)', v_a, v_b; end if;

  -- Otro tipo: trámite nuevo.
  v_c := interno.registrar_pedido_consumidor('arrepentimiento', '+5492990000001');
  if v_c = v_a then raise exception 'arrepentimiento y baja comparten trámite'; end if;

  -- Resuelto: el próximo pedido abre otro.
  update interno.pedido_consumidor set resuelto_at = now() where id = v_a;
  v_b := interno.registrar_pedido_consumidor('baja', '+5492990000001');
  if v_b = v_a then raise exception 'reusó un trámite resuelto'; end if;

  -- El celular del dueño del seed: encuentra su cuenta.
  select m.empresa_id into v_empresa from public.miembro_empresa m join auth.users u on u.id = m.user_id
   where m.rol = 'dueno' and u.phone = '5492240000001' limit 1;
  if v_empresa is not null then
    v_c := interno.registrar_pedido_consumidor('baja', '+5492240000001');
    if (select empresa_id from interno.pedido_consumidor where id = v_c) is distinct from v_empresa then
      raise exception 'no encontró la cuenta del dueño';
    end if;
  end if;

  -- Celular mal formado: lo rechaza la base.
  begin
    perform interno.registrar_pedido_consumidor('baja', '2241558820');
    raise exception 'aceptó un celular sin formato';
  exception when check_violation then null;
  end;
  begin
    perform interno.registrar_pedido_consumidor('otra', '+5492990000002');
    raise exception 'aceptó un tipo desconocido';
  exception when check_violation then null;
  end;
end $$;

-- La app no ve la tabla ni la función.
set local role authenticated;
do $$
begin
  begin
    perform 1 from interno.pedido_consumidor limit 1;
    raise exception 'authenticated pudo leer los pedidos';
  exception when insufficient_privilege then null;
  end;
  begin
    perform interno.registrar_pedido_consumidor('baja', '+5492990000003');
    raise exception 'authenticated pudo registrar un pedido';
  exception when insufficient_privilege then null;
  end;
end $$;
reset role;

rollback;
