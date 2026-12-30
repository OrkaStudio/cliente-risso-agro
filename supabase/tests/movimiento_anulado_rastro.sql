-- =====================================================================
--  TEST — el rastro de lo anulado (20261211120000, auditoría 7/12 PLA-05)
--
--  Al anular un movimiento la base anota quién y cuándo, sin depender de lo
--  que mande el cliente: no se puede falsear, no se pisa al volver a tocarlo
--  y se borra si el movimiento vuelve a contar.
--
--  No destructivo: corre en una transacción que termina en ROLLBACK.
--  Correr con el rol de servicio (psql como postgres). Si una aserción falla,
--  la transacción aborta con su mensaje.
-- =====================================================================
begin;

insert into auth.users (id, instance_id, email, aud, role, created_at, updated_at, raw_app_meta_data, raw_user_meta_data,
  confirmation_token, recovery_token, email_change_token_new, email_change)
select u.id::uuid, '00000000-0000-0000-0000-000000000000', u.mail, 'authenticated', 'authenticated', now(), now(), '{}', '{}', '', '', '', ''
from (values
  ('d5000000-0000-0000-0000-000000000001', 'dueno@anulado.test'),
  ('a5000000-0000-0000-0000-000000000002', 'otro@anulado.test')
) as u(id, mail);

insert into empresa (id, nombre) values ('e5000000-0000-0000-0000-000000000001', 'Anulados Agro');
insert into miembro_empresa (empresa_id, user_id, rol, niveles) values
  ('e5000000-0000-0000-0000-000000000001', 'd5000000-0000-0000-0000-000000000001', 'dueno', null);
insert into campo (id, empresa_id, nombre) values
  ('c5000000-0000-0000-0000-000000000001', 'e5000000-0000-0000-0000-000000000001', 'La Anulada');

-- Dos gastos del dueño: uno se anula desde la app, el otro lo anula «el sistema» (sin usuario).
insert into movimiento_financiero (id, empresa_id, campo_id, tipo, categoria_id, monto, fecha_devengo, fecha_vencimiento, created_by)
select x.id::uuid, 'e5000000-0000-0000-0000-000000000001', 'c5000000-0000-0000-0000-000000000001', 'gasto', c.id, 1000, current_date, current_date + 10,
  'd5000000-0000-0000-0000-000000000001'
from (values ('f5000000-0000-0000-0000-000000000001'), ('f5000000-0000-0000-0000-000000000002')) as x(id)
cross join (select id from categoria_movimiento where empresa_id is null limit 1) c;

-- 1. Sin anular, no hay rastro.
do $$
begin
  assert (select anulado_at is null and anulado_por is null from movimiento_financiero where id = 'f5000000-0000-0000-0000-000000000001'),
    'un movimiento vivo no tiene rastro de anulación';
end $$;

-- 2. El dueño lo anula desde la app (con RLS, como la app) e intenta falsear quién y cuándo.
set local role authenticated;
set local request.jwt.claims = '{"sub":"d5000000-0000-0000-0000-000000000001"}';
update movimiento_financiero
  set estado = 'anulado', revisado_at = now(),
      anulado_por = 'a5000000-0000-0000-0000-000000000002', anulado_at = '2020-01-01'
  where id = 'f5000000-0000-0000-0000-000000000001';
do $$
declare r record;
begin
  select anulado_at, anulado_por into r from movimiento_financiero where id = 'f5000000-0000-0000-0000-000000000001';
  assert r.anulado_por = 'd5000000-0000-0000-0000-000000000001', format('quien anuló es el dueño, no lo que mandó el cliente (%s)', r.anulado_por);
  assert r.anulado_at > now() - interval '1 minute', format('cuándo es ahora, no lo que mandó el cliente (%s)', r.anulado_at);
end $$;

-- 3. Volver a tocar el anulado no pisa el rastro.
update movimiento_financiero set descripcion = 'otra cosa', anulado_por = null, anulado_at = null
  where id = 'f5000000-0000-0000-0000-000000000001';
do $$
begin
  assert (select anulado_por = 'd5000000-0000-0000-0000-000000000001' and anulado_at is not null
          from movimiento_financiero where id = 'f5000000-0000-0000-0000-000000000001'),
    'el rastro del anulado no se borra al editarlo';
end $$;
reset role;
set local request.jwt.claims = '';

-- 4. Sin usuario (corrección a mano, rol de servicio): queda cuándo, quién en null.
update movimiento_financiero set estado = 'anulado' where id = 'f5000000-0000-0000-0000-000000000002';
do $$
begin
  assert (select anulado_at is not null and anulado_por is null from movimiento_financiero where id = 'f5000000-0000-0000-0000-000000000002'),
    'sin usuario: cuándo sí, quién no';
end $$;

-- 5. Si vuelve a contar, deja de tener rastro de anulación.
update movimiento_financiero set estado = 'pendiente' where id = 'f5000000-0000-0000-0000-000000000002';
do $$
begin
  assert (select anulado_at is null and anulado_por is null from movimiento_financiero where id = 'f5000000-0000-0000-0000-000000000002'),
    'lo que vuelve a contar no queda marcado como anulado';
end $$;

-- 6. Se siguen sin sumar: la vista de pendientes no lo trae.
do $$
begin
  assert not exists (select 1 from v_pendientes where id = 'f5000000-0000-0000-0000-000000000001'), 'lo anulado no es un pendiente';
end $$;

rollback;
