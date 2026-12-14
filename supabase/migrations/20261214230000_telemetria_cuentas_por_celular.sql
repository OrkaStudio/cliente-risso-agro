-- La telemetría deja afuera a los productores que entran con el celular.
--
-- `interno.es_cuenta_orka(email)` daba true cuando el mail era null: en
-- septiembre todos entraban con mail, y un usuario sin mail sólo podía ser una
-- cuenta de prueba. Desde el acceso por celular (y por WhatsApp) los
-- productores nuevos no tienen mail, así que quedaban tomados como cuentas de
-- Orka: su empresa no aparecía en `v_empresa_real` (ni en la planilla de
-- telemetría, hoja Productores) y sus eventos no entraban en `v_evento`.
-- Le pasó a Grancar, la primera cuenta real que entró así.
--
-- Desde ahora:
--  · Un mail null NO es cuenta de Orka. Orka se marca por mail (cuenta_orka o
--    el dominio de prueba, como antes) o por pertenecer a una empresa de prueba.
--  · `interno.empresa_prueba`: lista explícita de empresas de prueba. Toda la
--    empresa queda fuera de las métricas, y sus miembros también (sus eventos
--    no cuentan aunque entren con el celular). Así no hace falta guardar
--    teléfonos de nadie en el repo.
--  · La columna `emails` de `v_empresa_real` (la «Email» de la planilla)
--    muestra el celular cuando el usuario no tiene mail.
--
-- Vistas que cambian: v_empresa_real, v_evento, v_pruebas. Todo lo que cuelga
-- de ellas (v_activacion*, v_aha_hoy, v_productores, v_uso, v_tutoriales,
-- v_onboarding_*, v_cohortes, la foto diaria) se acomoda solo. No hace falta
-- redesplegar planilla-telemetria: lee las mismas columnas.

-- 1 · Empresas de prueba.
create table if not exists interno.empresa_prueba (
  empresa_id uuid primary key references public.empresa(id) on delete cascade,
  nota text
);

comment on table interno.empresa_prueba is
  'Empresas de prueba (de Orka o de demos): fuera de toda métrica, igual que sus miembros. Sumar acá cualquier cuenta de prueba que entre con el celular.';

-- Sólo las que existen: en la base local estas empresas no están (la de los
-- tests E2E la suma seed.sql).
insert into interno.empresa_prueba (empresa_id, nota)
select v.empresa_id, v.nota
from (values
  ('7e57e57e-0000-4000-8000-000000000001'::uuid, 'Orka Pruebas'),
  ('64fe1e7e-f258-466b-830d-0c8666d66f4c'::uuid, 'Campo Prueba Zoro')
) as v(empresa_id, nota)
where exists (select 1 from public.empresa e where e.id = v.empresa_id)
on conflict (empresa_id) do nothing;

revoke all on interno.empresa_prueba from public, anon, authenticated;
grant select on interno.empresa_prueba to service_role;

-- 2 · Un mail null ya no es cuenta de Orka.
create or replace function interno.es_cuenta_orka(p_email text)
returns boolean
language sql
stable
set search_path = ''
as $$
  select coalesce(
    p_email ilike '%@orkastudio.test%'
      or exists (select 1 from interno.cuenta_orka c where lower(c.email) = lower(p_email)),
    false)
$$;

-- 3 · Empresas reales: ni de prueba ni con un miembro de Orka. Mail o celular.
create or replace view interno.v_empresa_real as
select
  e.id as empresa_id,
  e.nombre,
  e.created_at as empresa_creada,
  min(u.created_at) as registro,
  string_agg(coalesce(u.email::text, '+' || u.phone), ', ' order by u.created_at) as emails
from public.empresa e
join public.miembro_empresa m on m.empresa_id = e.id
join auth.users u on u.id = m.user_id
where not exists (select 1 from interno.empresa_prueba p where p.empresa_id = e.id)
group by e.id, e.nombre, e.created_at
having not bool_or(interno.es_cuenta_orka(u.email::text));

-- 4 · Eventos de productores reales: fuera los de Orka y los miembros de una
-- empresa de prueba.
create or replace view interno.v_evento as
select e.*, u.email
from public.evento_producto e
join auth.users u on u.id = e.user_id
where not interno.es_cuenta_orka(u.email::text)
  and not exists (
    select 1
    from public.miembro_empresa m
    join interno.empresa_prueba p on p.empresa_id = m.empresa_id
    where m.user_id = e.user_id
  );

-- 5 · Lo de prueba, para mirar que la medición anda. Con el celular de quien no
-- tiene mail (antes todos los sin mail quedaban juntos en una fila vacía).
drop view if exists interno.v_pruebas;
create view interno.v_pruebas as
select coalesce(u.email::text, '+' || u.phone) as email,
       count(*) as eventos,
       max(e.ts_cliente) as ultimo,
       string_agg(distinct e.nombre, ', ') as tipos
from public.evento_producto e
join auth.users u on u.id = e.user_id
where interno.es_cuenta_orka(u.email::text)
   or exists (
    select 1
    from public.miembro_empresa m
    join interno.empresa_prueba p on p.empresa_id = m.empresa_id
    where m.user_id = e.user_id
  )
group by 1;

revoke all on interno.v_pruebas from public, anon, authenticated;
grant select on interno.v_pruebas to service_role;
