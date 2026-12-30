-- =====================================================================
--  TEST — un conteo se compara contra lo que había al contar (20261230140000)
--  No destructivo: corre en una transacción que termina en ROLLBACK.
--  Correr con el rol de servicio (psql como postgres).
-- =====================================================================
begin;
insert into auth.users (id, instance_id, email, aud, role, created_at, updated_at, raw_app_meta_data, raw_user_meta_data, confirmation_token, recovery_token, email_change_token_new, email_change)
  values ('d8000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-000000000000', 'campo@conteo.test', 'authenticated', 'authenticated', now(), now(), '{}', '{}', '', '', '', '');
insert into empresa (id, nombre) values ('e8000000-0000-0000-0000-000000000001', 'Conteo Agro');
-- Recorre Campos y no ve Hacienda: el conteo igual tiene que saber cuántos había.
insert into miembro_empresa (empresa_id, user_id, rol, niveles) values ('e8000000-0000-0000-0000-000000000001', 'd8000000-0000-0000-0000-000000000001', 'empleado', '{"plata":"no","campos":"carga","hacienda":"no"}');
insert into campo (id, empresa_id, nombre) values ('c8000000-0000-0000-0000-000000000001', 'e8000000-0000-0000-0000-000000000001', 'La Loma');
insert into potrero (id, empresa_id, campo_id, nombre) values ('b8000000-0000-0000-0000-000000000001', 'e8000000-0000-0000-0000-000000000001', 'c8000000-0000-0000-0000-000000000001', '1');
insert into recorrida (id, empresa_id, campo_id, fecha) values ('a8000000-0000-0000-0000-000000000001', 'e8000000-0000-0000-0000-000000000001', 'c8000000-0000-0000-0000-000000000001', current_date);
insert into animal (empresa_id, categoria, estado, potrero_id)
  select 'e8000000-0000-0000-0000-000000000001', 'vaca', case when n <= 5 then 'activo' else 'vendido' end::estado_animal, 'b8000000-0000-0000-0000-000000000001' from generate_series(1, 7) n;

set local role authenticated;
set local request.jwt.claims = '{"sub":"d8000000-0000-0000-0000-000000000001"}';
insert into observacion_potrero (id, empresa_id, recorrida_id, potrero_id, conteo, conteo_categoria, conteo_de)
  values ('98000000-0000-0000-0000-000000000001', 'e8000000-0000-0000-0000-000000000001', 'a8000000-0000-0000-0000-000000000001', 'b8000000-0000-0000-0000-000000000001', 4, 'vaca', 999);
reset role;
do $$ begin assert (select conteo_de from observacion_potrero where id = '98000000-0000-0000-0000-000000000001') = 5, 'cuenta las activas, aunque quien recorre no vea Hacienda, y no acepta otro número'; end $$;

insert into animal (empresa_id, categoria, estado, potrero_id) select 'e8000000-0000-0000-0000-000000000001', 'ternero', 'activo', 'b8000000-0000-0000-0000-000000000001' from generate_series(1, 3);
update observacion_potrero set agua = 'seca', conteo = 4 where id = '98000000-0000-0000-0000-000000000001';
do $$ begin assert (select conteo_de from observacion_potrero where id = '98000000-0000-0000-0000-000000000001') = 5, 'lo que entra después no cambia el conteo'; end $$;
update observacion_potrero set conteo = 8, conteo_categoria = null where id = '98000000-0000-0000-0000-000000000001';
do $$ begin assert (select conteo_de from observacion_potrero where id = '98000000-0000-0000-0000-000000000001') = 8, 'sin categoría, son todos'; end $$;
update observacion_potrero set conteo = null where id = '98000000-0000-0000-0000-000000000001';
do $$ begin assert (select conteo_de is null and conteo_categoria is null from observacion_potrero where id = '98000000-0000-0000-0000-000000000001'), 'sin conteo no queda nada'; end $$;
do $$ begin assert not has_function_privilege('authenticated', 'public.conteo_de_cuantos()', 'execute'), 'nadie la llama directo'; end $$;
rollback;
select 'conteo_de_cuantos: OK';
