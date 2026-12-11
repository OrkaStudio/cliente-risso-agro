-- Complemento del fixture para los avisos diarios. Sólo PostgreSQL descartable.
-- Los permisos por nivel y por cuenta, como producción (20261113130000, 20261113150000, 20261114120000, 20261115120000).
create or replace function cuentas_de_quien_pide() returns integer language sql stable security definer set search_path = public as $$
  select count(*)::int from miembro_empresa where user_id = auth.uid() $$;
create or replace function cuenta_en_juego(p_empresa uuid) returns boolean language sql stable set search_path = public as $$
  select case when cuenta_pedida() is not null then p_empresa = cuenta_pedida() else cuentas_de_quien_pide() = 1 end $$;
create or replace function auth_empresa_ids() returns setof uuid language sql stable set search_path = public as $$
  select empresa_id from miembro_empresa where user_id = auth.uid() and cuenta_en_juego(empresa_id) $$;
create or replace function empresas_donde(p_seccion text, p_niveles text[]) returns setof uuid language sql stable security definer set search_path = public as $$
  select m.empresa_id from miembro_empresa m where m.user_id = auth.uid() and cuenta_en_juego(m.empresa_id)
    and case when m.rol = 'dueno' then 'carga' else coalesce(m.niveles ->> p_seccion, 'no') end = any(p_niveles) $$;
grant execute on function empresas_donde(text, text[]) to authenticated;

alter table movimiento_financiero add column if not exists fecha_vencimiento date, add column if not exists created_by uuid default auth.uid(), add column if not exists revisado_at timestamptz,
  add column if not exists created_at timestamptz default now();
drop policy expenses on movimiento_financiero;
create policy movimiento_financiero_ver on movimiento_financiero for select to authenticated using (
  empresa_id in (select empresas_donde('plata', array['ve', 'carga']))
  or (created_by = (select auth.uid()) and empresa_id in (select empresas_donde('plata', array['solo_manda']))));
create policy movimiento_financiero_cargar on movimiento_financiero for insert to authenticated
  with check (empresa_id in (select empresas_donde('plata', array['carga', 'solo_manda'])));
create policy movimiento_financiero_corregir on movimiento_financiero for update to authenticated
  using (empresa_id in (select empresas_donde('plata', array['carga']))
    or (created_by = (select auth.uid()) and revisado_at is null and empresa_id in (select empresas_donde('plata', array['solo_manda']))))
  with check (empresa_id in (select empresas_donde('plata', array['carga']))
    or (created_by = (select auth.uid()) and revisado_at is null and empresa_id in (select empresas_donde('plata', array['solo_manda']))));
-- Como producción: nunca dos fechas vacías y liquidado con fecha de pago.
alter table movimiento_financiero add constraint movimiento_tiene_fecha_agenda check (fecha_vencimiento is not null or fecha_cobro_pago is not null);
alter table movimiento_financiero add constraint liquidado_con_fecha check (estado <> 'liquidado' or fecha_cobro_pago is not null);

-- campo_tarea por niveles (20261114120000).
drop policy tarea_leer on campo_tarea;
drop policy tarea_crear on campo_tarea;
drop policy tarea_actualizar on campo_tarea;
create policy tarea_leer on campo_tarea for select to authenticated using (
  empresa_id in (select empresas_donde('campos', array['ve', 'carga']))
  or ((created_by = (select auth.uid()) or responsable_id = (select auth.uid())) and empresa_id in (select auth_empresa_ids())));
create policy tarea_crear on campo_tarea for insert to authenticated
  with check (empresa_id in (select empresas_donde('campos', array['carga'])) and created_by = (select auth.uid()));
create policy tarea_actualizar on campo_tarea for update to authenticated
  using (empresa_id in (select empresas_donde('campos', array['carga'])) or (responsable_id = (select auth.uid()) and empresa_id in (select auth_empresa_ids())))
  with check (empresa_id in (select empresas_donde('campos', array['carga'])) or (responsable_id = (select auth.uid()) and empresa_id in (select auth_empresa_ids())));

-- Los nombres para el saludo (20261113150000_quien_cargo, sin invitaciones).
create or replace function nombres_de_empresa() returns table (user_id uuid, nombre text, rol text)
language sql stable security definer set search_path = public as $$
  select m.user_id, coalesce(nullif(btrim(concat_ws(' ', u.raw_user_meta_data ->> 'nombre', u.raw_user_meta_data ->> 'apellido')), ''), 'Alguien'), m.rol
  from miembro_empresa m join auth.users u on u.id = m.user_id where m.empresa_id in (select auth_empresa_ids())
$$;
grant execute on function nombres_de_empresa() to authenticated;

-- El resumen semanal (20261013010000 + 20261114150000), para la vista de suscripción.
create table interno.wa_resumen_config (vinculo_id uuid references wa_vinculo(id) on delete cascade, empresa_id uuid not null,
  activo boolean not null default false, actualizado_at timestamptz not null default now(), primary key (vinculo_id, empresa_id));
grant usage on schema interno to service_role;
