-- =====================================================================
--  TEST — pedir la copia de los datos (COB-10, TRO-103, 14/12)
--
--  · El dueño la pide, aunque la cuenta esté pausada, y recibe un trámite.
--  · Pedirla de nuevo devuelve el mismo trámite mientras no se mandó.
--  · Un invitado no la puede pedir; otro no ve los pedidos ajenos.
--
--  No destructivo: corre en una transacción que termina en ROLLBACK.
-- =====================================================================
begin;

insert into auth.users (id, instance_id, email, phone, aud, role, created_at, updated_at, raw_app_meta_data, raw_user_meta_data,
  confirmation_token, recovery_token, email_change_token_new, email_change)
values
  ('d9c00000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-000000000000', 'dueno@copia.test', '5492249400011', 'authenticated', 'authenticated', now(), now(), '{}', '{}', '', '', '', ''),
  ('a9c00000-0000-0000-0000-000000000002', '00000000-0000-0000-0000-000000000000', 'peon@copia.test', '5492249400012', 'authenticated', 'authenticated', now(), now(), '{}', '{}', '', '', '', '');
insert into empresa (id, nombre) values ('e9c00000-0000-0000-0000-000000000001', 'Copia Agro');
insert into miembro_empresa (empresa_id, user_id, rol) values ('e9c00000-0000-0000-0000-000000000001', 'd9c00000-0000-0000-0000-000000000001', 'dueno');
insert into miembro_empresa (empresa_id, user_id, rol, niveles) values ('e9c00000-0000-0000-0000-000000000001', 'a9c00000-0000-0000-0000-000000000002', 'peon', '{"hacienda":"carga","campos":"no","plata":"no"}');
update suscripcion set prueba_hasta = now() - interval '1 day' where empresa_id = 'e9c00000-0000-0000-0000-000000000001';

set local role authenticated;
set local request.jwt.claims = '{"sub":"d9c00000-0000-0000-0000-000000000001"}';
do $$
declare a public.pedido_datos; b public.pedido_datos;
begin
  assert public.estado_cuenta('e9c00000-0000-0000-0000-000000000001') = 'pausada', 'la cuenta debería estar pausada';
  a := public.pedir_copia_de_datos();
  b := public.pedir_copia_de_datos();
  assert a.id is not null and a.id = b.id, 'pedirla dos veces debería dar el mismo trámite';
  assert (select count(*) from public.pedido_datos) = 1, 'el dueño debería ver su pedido';
  raise notice 'ok, el dueño la pide pausada y recibe un trámite';
end $$;
reset role;
set local role authenticated;
set local request.jwt.claims = '{"sub":"a9c00000-0000-0000-0000-000000000002"}';
do $$
begin
  begin
    perform public.pedir_copia_de_datos();
    raise exception 'FALLA: un invitado pidió la copia';
  exception when raise_exception then
    if sqlerrm like 'FALLA%' then raise; end if;
  end;
  assert (select count(*) from public.pedido_datos) = 0, 'un invitado no debería ver los pedidos';
  raise notice 'ok, un invitado no la puede pedir ni ver';
end $$;
reset role;

rollback;
