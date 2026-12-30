-- =====================================================================
--  TEST — eliminar un potrero vacío (20261230120000)
--
--  Sólo el dueño; sólo si no tiene nada cargado, y dice qué tiene; el único
--  del campo no se elimina; si falla no cambia nada.
--
--  No destructivo: corre en una transacción que termina en ROLLBACK.
--  Correr con el rol de servicio (psql como postgres).
-- =====================================================================
begin;

insert into auth.users (id, instance_id, email, aud, role, created_at, updated_at, raw_app_meta_data, raw_user_meta_data,
  confirmation_token, recovery_token, email_change_token_new, email_change)
select u.id::uuid, '00000000-0000-0000-0000-000000000000', u.mail, 'authenticated', 'authenticated', now(), now(), '{}', '{}', '', '', '', ''
from (values ('d7000000-0000-0000-0000-000000000001', 'dueno@potrero.test'), ('d7000000-0000-0000-0000-000000000002', 'empleado@potrero.test'), ('d7000000-0000-0000-0000-000000000003', 'ajeno@potrero.test')) as u(id, mail);
insert into empresa (id, nombre) values ('e7000000-0000-0000-0000-000000000001', 'Potrero Agro'), ('e7000000-0000-0000-0000-000000000002', 'Ajena Potrero');
insert into miembro_empresa (empresa_id, user_id, rol, niveles) values
  ('e7000000-0000-0000-0000-000000000001', 'd7000000-0000-0000-0000-000000000001', 'dueno', null),
  ('e7000000-0000-0000-0000-000000000001', 'd7000000-0000-0000-0000-000000000002', 'empleado', '{"plata":"carga","campos":"carga","hacienda":"carga"}'),
  ('e7000000-0000-0000-0000-000000000002', 'd7000000-0000-0000-0000-000000000003', 'dueno', null);
insert into campo (id, empresa_id, nombre) values ('c7000000-0000-0000-0000-000000000001', 'e7000000-0000-0000-0000-000000000001', 'La Loma'), ('c7000000-0000-0000-0000-000000000002', 'e7000000-0000-0000-0000-000000000001', 'Un solo potrero');
insert into potrero (id, empresa_id, campo_id, nombre)
  select ('b7000000-0000-0000-0000-0000000000' || lpad(n::text, 2, '0'))::uuid, 'e7000000-0000-0000-0000-000000000001', 'c7000000-0000-0000-0000-000000000001', n::text from generate_series(1, 9) n;
insert into potrero (id, empresa_id, campo_id, nombre) values ('b7000000-0000-0000-0000-000000000010', 'e7000000-0000-0000-0000-000000000001', 'c7000000-0000-0000-0000-000000000002', '1');

set local request.jwt.claims = '{"sub":"d7000000-0000-0000-0000-000000000001"}';
insert into animal (empresa_id, categoria, estado, potrero_id) values
  ('e7000000-0000-0000-0000-000000000001', 'vaca', 'activo', 'b7000000-0000-0000-0000-000000000002'), ('e7000000-0000-0000-0000-000000000001', 'vaca', 'activo', 'b7000000-0000-0000-0000-000000000002'), ('e7000000-0000-0000-0000-000000000001', 'vaca', 'vendido', 'b7000000-0000-0000-0000-000000000003');
insert into campo_tarea (empresa_id, campo_id, potrero_id, descripcion, responsable_id, vence, created_by)
  values ('e7000000-0000-0000-0000-000000000001', 'c7000000-0000-0000-0000-000000000001', 'b7000000-0000-0000-0000-000000000004', 'Arreglar', 'd7000000-0000-0000-0000-000000000001', current_date, 'd7000000-0000-0000-0000-000000000001');
insert into movimiento_financiero (empresa_id, campo_id, potrero_id, tipo, categoria_id, monto, estado, fecha_devengo, fecha_vencimiento)
  select 'e7000000-0000-0000-0000-000000000001', 'c7000000-0000-0000-0000-000000000001', 'b7000000-0000-0000-0000-000000000005', 'gasto', id, 100, 'pendiente', current_date, current_date from categoria_movimiento where empresa_id is null limit 1;
insert into lote (id, empresa_id, campo_id, nombre) values ('a7000000-0000-0000-0000-000000000001', 'e7000000-0000-0000-0000-000000000001', 'c7000000-0000-0000-0000-000000000001', 'Las de cría');
insert into lote_potrero (lote_id, potrero_id, empresa_id) values ('a7000000-0000-0000-0000-000000000001', 'b7000000-0000-0000-0000-000000000006', 'e7000000-0000-0000-0000-000000000001');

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


-- 1. Permisos: ni el empleado que carga Campos, ni el dueño de otra empresa, ni alguien sin sesión.
set local role authenticated;
set local request.jwt.claims = '{"sub":"d7000000-0000-0000-0000-000000000002"}';
select pg_temp.falla($q$select eliminar_potrero_vacio('b7000000-0000-0000-0000-000000000001')$q$, 'Sólo el dueño');
set local request.jwt.claims = '{"sub":"d7000000-0000-0000-0000-000000000003"}';
select pg_temp.falla($q$select eliminar_potrero_vacio('b7000000-0000-0000-0000-000000000001')$q$, 'Sólo el dueño');
reset role;
do $$ begin assert not has_function_privilege('anon', 'public.eliminar_potrero_vacio(uuid)', 'execute'), 'anon no puede'; end $$;

-- 2. Con algo cargado, dice qué y no borra.
set local role authenticated;
set local request.jwt.claims = '{"sub":"d7000000-0000-0000-0000-000000000001"}';
select pg_temp.falla($q$select eliminar_potrero_vacio('b7000000-0000-0000-0000-000000000002')$q$, 'tiene 2 animales');
select pg_temp.falla($q$select eliminar_potrero_vacio('b7000000-0000-0000-0000-000000000003')$q$, 'animales que ya salieron');
select pg_temp.falla($q$select eliminar_potrero_vacio('b7000000-0000-0000-0000-000000000004')$q$, 'tareas cargadas');
select pg_temp.falla($q$select eliminar_potrero_vacio('b7000000-0000-0000-0000-000000000005')$q$, 'plata cargada');
select pg_temp.falla($q$select eliminar_potrero_vacio('b7000000-0000-0000-0000-000000000006')$q$, 'una tropa asignada');
select pg_temp.falla($q$select eliminar_potrero_vacio('b7000000-0000-0000-0000-000000000010')$q$, 'es el único potrero');
do $$ begin assert (select count(*) from potrero where empresa_id = 'e7000000-0000-0000-0000-000000000001') = 10, 'si falla no se borra nada'; end $$;

-- 3. El vacío se elimina, los demás conservan su número, y dos veces no.
do $$ begin
  assert eliminar_potrero_vacio('b7000000-0000-0000-0000-000000000001') = '1A', 'devuelve el nombre';
  assert (select string_agg(nombre, ' ' order by nombre) from potrero where campo_id = 'c7000000-0000-0000-0000-000000000001') = '2A 3A 4A 5A 6A 7A 8A 9A', 'los demás quedan igual';
end $$;
select pg_temp.falla($q$select eliminar_potrero_vacio('b7000000-0000-0000-0000-000000000001')$q$, 'Sólo el dueño');
reset role;

rollback;
select 'eliminar_potrero_vacio: OK';
