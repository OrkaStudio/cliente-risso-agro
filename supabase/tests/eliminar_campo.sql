-- =====================================================================
--  TEST — eliminar un campo (20261223120000)
--
--  Sólo el dueño; exige decidir animales y plata; pasa los animales con su
--  historia, su tropa y sus salidas sin identificar; guarda o borra la plata;
--  no toca otro campo; se puede volver a cargar con el mismo nombre.
--
--  No destructivo: corre en una transacción que termina en ROLLBACK.
--  Correr con el rol de servicio (psql como postgres).
-- =====================================================================
begin;

insert into auth.users (id, instance_id, email, aud, role, created_at, updated_at, raw_app_meta_data, raw_user_meta_data,
  confirmation_token, recovery_token, email_change_token_new, email_change)
select u.id::uuid, '00000000-0000-0000-0000-000000000000', u.mail, 'authenticated', 'authenticated', now(), now(), '{}', '{}', '', '', '', ''
from (values ('d6000000-0000-0000-0000-000000000001', 'dueno@eliminar.test'),
             ('d6000000-0000-0000-0000-000000000002', 'empleado@eliminar.test'),
             ('d6000000-0000-0000-0000-000000000003', 'ajeno@eliminar.test')) as u(id, mail);
insert into empresa (id, nombre) values ('e6000000-0000-0000-0000-000000000001', 'Eliminar Agro'), ('e6000000-0000-0000-0000-000000000002', 'Ajena Agro');
insert into miembro_empresa (empresa_id, user_id, rol, niveles) values
  ('e6000000-0000-0000-0000-000000000001', 'd6000000-0000-0000-0000-000000000001', 'dueno', null),
  ('e6000000-0000-0000-0000-000000000001', 'd6000000-0000-0000-0000-000000000002', 'empleado', '{"plata":"carga","campos":"carga","hacienda":"carga"}'),
  ('e6000000-0000-0000-0000-000000000002', 'd6000000-0000-0000-0000-000000000003', 'dueno', null);

create or replace function pg_temp.armar() returns void language plpgsql as $$
begin
  insert into campo (id, empresa_id, nombre) values
    ('c6000000-0000-0000-0000-000000000001', 'e6000000-0000-0000-0000-000000000001', 'La Loma'),
    ('c6000000-0000-0000-0000-000000000002', 'e6000000-0000-0000-0000-000000000001', 'Toimil'),
    ('c6000000-0000-0000-0000-000000000003', 'e6000000-0000-0000-0000-000000000002', 'Ajeno');
  insert into potrero (id, empresa_id, campo_id, nombre) values
    ('b6000000-0000-0000-0000-000000000001', 'e6000000-0000-0000-0000-000000000001', 'c6000000-0000-0000-0000-000000000001', '1'),
    ('b6000000-0000-0000-0000-000000000002', 'e6000000-0000-0000-0000-000000000001', 'c6000000-0000-0000-0000-000000000002', '1'),
    ('b6000000-0000-0000-0000-000000000003', 'e6000000-0000-0000-0000-000000000002', 'c6000000-0000-0000-0000-000000000003', '1');
  insert into lote (id, empresa_id, campo_id, nombre) values ('a6000000-0000-0000-0000-000000000001', 'e6000000-0000-0000-0000-000000000001', 'c6000000-0000-0000-0000-000000000001', 'Las de cría');
  insert into animal (id, empresa_id, categoria, estado, potrero_id, lote_id) values
    ('f6000000-0000-0000-0000-000000000001', 'e6000000-0000-0000-0000-000000000001', 'vaca', 'activo', 'b6000000-0000-0000-0000-000000000001', 'a6000000-0000-0000-0000-000000000001'),
    ('f6000000-0000-0000-0000-000000000002', 'e6000000-0000-0000-0000-000000000001', 'vaca', 'activo', 'b6000000-0000-0000-0000-000000000001', null),
    ('f6000000-0000-0000-0000-000000000003', 'e6000000-0000-0000-0000-000000000001', 'vaca', 'vendido', 'b6000000-0000-0000-0000-000000000001', null),
    ('f6000000-0000-0000-0000-000000000004', 'e6000000-0000-0000-0000-000000000001', 'vaca', 'activo', 'b6000000-0000-0000-0000-000000000002', null);
  -- Con sus dos posibles: mover de a uno se frena; el campo entero tiene que poder (falló así con datos reales).
  insert into salida_candidato (salida_id, empresa_id, animal_id) values
    ('56000000-0000-0000-0000-000000000001', 'e6000000-0000-0000-0000-000000000001', 'f6000000-0000-0000-0000-000000000001'),
    ('56000000-0000-0000-0000-000000000001', 'e6000000-0000-0000-0000-000000000001', 'f6000000-0000-0000-0000-000000000002');
  insert into salida_pendiente (empresa_id, salida_id, potrero_id, categoria, motivo, fecha) values
    ('e6000000-0000-0000-0000-000000000001', '56000000-0000-0000-0000-000000000001', 'b6000000-0000-0000-0000-000000000001', 'vaca', 'muerte', current_date),
    ('e6000000-0000-0000-0000-000000000001', '56000000-0000-0000-0000-000000000001', 'b6000000-0000-0000-0000-000000000001', 'vaca', 'muerte', current_date);
  insert into campo_tarea (empresa_id, campo_id, potrero_id, descripcion, responsable_id, vence, created_by) values
    ('e6000000-0000-0000-0000-000000000001', 'c6000000-0000-0000-0000-000000000001', 'b6000000-0000-0000-0000-000000000001', 'Arreglar', 'd6000000-0000-0000-0000-000000000001', current_date, 'd6000000-0000-0000-0000-000000000001');
  insert into movimiento_financiero (id, empresa_id, campo_id, potrero_id, tipo, categoria_id, monto, estado, fecha_devengo, fecha_vencimiento, fecha_cobro_pago)
  select x.id::uuid, 'e6000000-0000-0000-0000-000000000001', x.campo::uuid, x.pot::uuid, 'gasto', c.id, x.monto, x.estado::estado_movimiento, current_date, current_date, case when x.estado = 'liquidado' then current_date end
  from (values
    ('96000000-0000-0000-0000-000000000001', 'c6000000-0000-0000-0000-000000000001', 'b6000000-0000-0000-0000-000000000001', 100, 'liquidado'),
    ('96000000-0000-0000-0000-000000000002', 'c6000000-0000-0000-0000-000000000001', null, 200, 'pendiente'),
    ('96000000-0000-0000-0000-000000000003', 'c6000000-0000-0000-0000-000000000001', null, 300, 'anulado'),
    ('96000000-0000-0000-0000-000000000004', 'c6000000-0000-0000-0000-000000000002', null, 400, 'liquidado')) as x(id, campo, pot, monto, estado)
  cross join (select id from categoria_movimiento where empresa_id is null limit 1) c;
end $$;

-- Espera un error con ese texto (y nada cambiado).
create or replace function pg_temp.falla(p_sql text, p_dice text) returns void language plpgsql as $$
begin
  begin
    execute p_sql;
  exception when others then
    assert sqlerrm like '%' || p_dice || '%', format('esperaba «%s» y dijo «%s»', p_dice, sqlerrm);
    return;
  end;
  raise exception 'tenía que fallar con «%»', p_dice;
end $$;

-- La tarea queda auditada con quien la cargó: se siembra con la sesión del dueño.
set local request.jwt.claims = '{"sub":"d6000000-0000-0000-0000-000000000001"}';
select pg_temp.armar();

-- 1. Un borrado directo del campo con plata ya no se la lleva.
do $$ begin perform pg_temp.falla($q$delete from campo where id = 'c6000000-0000-0000-0000-000000000002'$q$, 'movimiento_financiero_campo_id_fkey'); end $$;
-- Y un movimiento nunca queda sin campo ni nombre.
do $$ begin perform pg_temp.falla($q$update movimiento_financiero set campo_id = null where id = '96000000-0000-0000-0000-000000000004'$q$, 'movimiento_con_campo'); end $$;

-- 2. Permisos: ni el empleado ni el dueño de otra empresa.
set local role authenticated;
set local request.jwt.claims = '{"sub":"d6000000-0000-0000-0000-000000000002"}';
select pg_temp.falla($q$select eliminar_campo('c6000000-0000-0000-0000-000000000001', null, true, 'borrar', 'borrar')$q$, 'Sólo el dueño');
set local request.jwt.claims = '{"sub":"d6000000-0000-0000-0000-000000000003"}';
select pg_temp.falla($q$select eliminar_campo('c6000000-0000-0000-0000-000000000001', null, true, 'borrar', 'borrar')$q$, 'Sólo el dueño');

-- 3. El dueño tiene que decidir cada cosa, y el destino tiene que ser suyo y de otro campo.
set local request.jwt.claims = '{"sub":"d6000000-0000-0000-0000-000000000001"}';
select pg_temp.falla($q$select eliminar_campo('c6000000-0000-0000-0000-000000000001')$q$, 'animales');
select pg_temp.falla($q$select eliminar_campo('c6000000-0000-0000-0000-000000000001', 'b6000000-0000-0000-0000-000000000002', true, 'guardar', 'borrar')$q$, 'animales');
select pg_temp.falla($q$select eliminar_campo('c6000000-0000-0000-0000-000000000001', 'b6000000-0000-0000-0000-000000000001', false, 'guardar', 'borrar')$q$, 'otro campo');
select pg_temp.falla($q$select eliminar_campo('c6000000-0000-0000-0000-000000000001', 'b6000000-0000-0000-0000-000000000003', false, 'guardar', 'borrar')$q$, 'otro campo');
select pg_temp.falla($q$select eliminar_campo('c6000000-0000-0000-0000-000000000001', 'b6000000-0000-0000-0000-000000000002')$q$, 'ya pagado');
select pg_temp.falla($q$select eliminar_campo('c6000000-0000-0000-0000-000000000001', 'b6000000-0000-0000-0000-000000000002', false, 'guardar')$q$, 'falta pagar');
reset role;
do $$ begin
  assert (select count(*) from animal where potrero_id = 'b6000000-0000-0000-0000-000000000001') = 3, 'si falla no se mueve nada';
  assert (select count(*) from movimiento_financiero where campo_id = 'c6000000-0000-0000-0000-000000000001') = 3, 'si falla no se toca la plata';
end $$;

-- 4. Pasa los animales, guarda lo pagado y borra lo pendiente.
savepoint antes;
set local role authenticated;
select eliminar_campo('c6000000-0000-0000-0000-000000000001', 'b6000000-0000-0000-0000-000000000002', false, 'guardar', 'borrar');
reset role;
do $$ begin
  assert not exists (select 1 from campo where id = 'c6000000-0000-0000-0000-000000000001'), 'el campo se fue';
  assert (select count(*) from animal where potrero_id = 'b6000000-0000-0000-0000-000000000002' and estado = 'activo') = 3, 'los 2 activos se suman al que estaba';
  assert (select count(*) from evento where tipo = 'movimiento' and datos->>'campo_eliminado' = 'La Loma' and created_by = 'd6000000-0000-0000-0000-000000000001') = 2, 'queda en la historia de cada uno, con quién';
  assert (select campo_id from lote where id = 'a6000000-0000-0000-0000-000000000001') = 'c6000000-0000-0000-0000-000000000002', 'la tropa se muda';
  assert exists (select 1 from lote_potrero where lote_id = 'a6000000-0000-0000-0000-000000000001' and potrero_id = 'b6000000-0000-0000-0000-000000000002'), 'la tropa figura en el potrero nuevo';
  assert (select count(*) from salida_pendiente where potrero_id = 'b6000000-0000-0000-0000-000000000002') = 2, 'las salidas sin identificar van con ellos';
  assert (select count(*) from salida_candidato where salida_id = '56000000-0000-0000-0000-000000000001' and not descartado) = 2, 'los posibles siguen siendo los mismos';
  assert coalesce(current_setting('tropero.resolviendo', true), '') = '', 'el permiso se cierra al terminar de mover';
  assert (select potrero_id is null from animal where id = 'f6000000-0000-0000-0000-000000000003'), 'el vendido sigue en la historia, sin potrero';
  assert (select campo_id is null and potrero_id is null and campo_eliminado = 'La Loma' and monto = 100 from movimiento_financiero where id = '96000000-0000-0000-0000-000000000001'), 'lo pagado queda con el nombre del campo';
  assert not exists (select 1 from movimiento_financiero where id = '96000000-0000-0000-0000-000000000002'), 'lo pendiente se borró';
  assert (select campo_id = 'c6000000-0000-0000-0000-000000000002' from movimiento_financiero where id = '96000000-0000-0000-0000-000000000004'), 'la plata del otro campo no se toca';
  assert not exists (select 1 from campo_tarea where empresa_id = 'e6000000-0000-0000-0000-000000000001'), 'las tareas se fueron';
end $$;
-- Queda el registro de lo que se decidió: lo ve el equipo, no otra empresa, y nadie lo escribe a mano.
do $$ begin assert (select (nombre, animales, pagado, pendiente, eliminado_por)::text from campo_eliminado_registro where empresa_id = 'e6000000-0000-0000-0000-000000000001')
  = ('La Loma', 'movidos', 'guardar', 'borrar', 'd6000000-0000-0000-0000-000000000001')::text, 'queda registrado'; end $$;
set local role authenticated;
set local request.jwt.claims = '{"sub":"d6000000-0000-0000-0000-000000000002"}';
do $$ begin assert (select count(*) from campo_eliminado_registro) = 1, 'el equipo lo ve'; end $$;
select pg_temp.falla($q$insert into campo_eliminado_registro (empresa_id, nombre) values ('e6000000-0000-0000-0000-000000000001', 'X')$q$, 'permission denied');
set local request.jwt.claims = '{"sub":"d6000000-0000-0000-0000-000000000003"}';
do $$ begin assert (select count(*) from campo_eliminado_registro) = 0, 'otra empresa no lo ve'; end $$;
set local request.jwt.claims = '{"sub":"d6000000-0000-0000-0000-000000000001"}';
reset role;
-- Con el mismo nombre arranca vacío.
insert into campo (id, empresa_id, nombre) values ('c6000000-0000-0000-0000-000000000007', 'e6000000-0000-0000-0000-000000000001', 'La Loma');
do $$ begin assert not exists (select 1 from movimiento_financiero where campo_id = 'c6000000-0000-0000-0000-000000000007'), 'el nuevo no hereda plata'; end $$;
-- Y borrar la empresa entera sigue andando (la auditoría de tareas ya la frenaba de antes: se saca aparte).
delete from wa_piloto_evento where empresa_id = 'e6000000-0000-0000-0000-000000000001';
delete from empresa where id = 'e6000000-0000-0000-0000-000000000001';
rollback to antes;

-- 5. Borra los animales y toda la plata; el otro campo queda igual.
set local role authenticated;
select eliminar_campo('c6000000-0000-0000-0000-000000000001', null, true, 'borrar', 'borrar');
reset role;
do $$ begin
  assert (select count(*) from animal where empresa_id = 'e6000000-0000-0000-0000-000000000001' and estado = 'activo') = 1, 'sólo queda el del otro campo';
  assert (select (animales, pagado, pendiente)::text from campo_eliminado_registro where empresa_id = 'e6000000-0000-0000-0000-000000000001') = '(borrados,borrar,borrar)', 'queda dicho que se borró todo';
  assert (select array_agg(id::text) from movimiento_financiero where empresa_id = 'e6000000-0000-0000-0000-000000000001') = array['96000000-0000-0000-0000-000000000004'], 'sólo queda la plata del otro campo';
end $$;

select 'eliminar_campo: OK' as resultado;
rollback;
