-- Complemento mínimo de QA. Las funciones de Hacienda se cargan del SQL real.
create schema storage;
create table storage.buckets(id text primary key,name text,public boolean,file_size_limit bigint);
create type tipo_evento as enum('alta','parto','sanidad','pesaje','movimiento','servicio','tacto','destete','castracion','cambio_caravana','baja','nota');
create table lote(id uuid primary key default gen_random_uuid(),empresa_id uuid not null references empresa(id),campo_id uuid references campo(id),nombre text not null);
create table lote_potrero(lote_id uuid references lote(id),potrero_id uuid references potrero(id),empresa_id uuid not null,primary key(lote_id,potrero_id));
alter table animal add column lote_id uuid references lote(id),add column origen text,add column updated_at timestamptz default now(),add column created_at timestamptz default now();
create table caravana(id uuid primary key default gen_random_uuid(),empresa_id uuid not null references empresa(id),animal_id uuid not null references animal(id),numero_rfid text,numero_visual text,vigente boolean default true,fecha_alta date default current_date,fecha_baja date);
create unique index caravana_vigente on caravana(animal_id) where vigente;
create table evento(id uuid primary key default gen_random_uuid(),empresa_id uuid not null references empresa(id),animal_id uuid not null references animal(id),tipo tipo_evento not null,fecha date not null default current_date,datos jsonb not null default '{}',nota text,created_at timestamptz default now(),created_by uuid default auth.uid());
grant select,insert,update on animal,lote,lote_potrero to authenticated;
-- mover_animales elimina relaciones anteriores de la tropa al moverla.
grant delete on lote_potrero to authenticated;
-- Columna de la migración base 20260606171112, omitida en el fixture anterior.
alter table movimiento_financiero add column fecha_vencimiento date;
-- SELECT y UPDATE verificados en producción por consulta de privilegios, sin datos, 23/11/2026.
grant select,update on caravana to authenticated;
grant select,insert on evento to authenticated;
alter table caravana enable row level security;
alter table evento enable row level security;
alter table lote enable row level security;
alter table lote_potrero enable row level security;
create policy caravana_scope on caravana using(empresa_id in(select auth_empresa_ids()));
create policy evento_scope on evento using(empresa_id in(select auth_empresa_ids())) with check(empresa_id in(select auth_empresa_ids()));
create policy lote_scope on lote using(empresa_id in(select auth_empresa_ids())) with check(empresa_id in(select auth_empresa_ids()));
create policy lote_potrero_scope on lote_potrero using(empresa_id in(select auth_empresa_ids())) with check(empresa_id in(select auth_empresa_ids()));-- Ronda 4 (alta con caravana por asignar_caravanas): columnas de la ficha y el INSERT en caravana,
-- verificados en producción por consulta de privilegios el 01/12/2026.
alter table animal add column if not exists fecha_nacimiento date, add column if not exists raza text;
grant insert on caravana to authenticated;
create policy caravana_alta on caravana for insert with check(empresa_id in(select auth_empresa_ids()));
-- Ronda 5 (gasto ligado al potrero): columna de producción, verificada el 01/12/2026.
alter table movimiento_financiero add column if not exists potrero_id uuid;
-- Tanda 1 del plan del 03/12 (acciones compuestas): el estado del potrero y el estado «corregido» de un animal,
-- como en producción (20261012120000 y el esquema de potrero).
alter type estado_animal add value if not exists 'corregido';
create type estado_ciclo_potrero as enum ('ganadero','descanso','preparacion','siembra','cultivo','cosecha','rastrojo');
alter table potrero add column if not exists estado_ciclo estado_ciclo_potrero not null default 'ganadero', add column if not exists descanso_desde date;
-- Los nombres para «Fran avisó» (avisos al dueño, plan del 03/12), como 20261113150000_quien_cargo sin invitaciones.
create or replace function nombres_de_empresa() returns table (user_id uuid, nombre text, rol text)
language sql stable security definer set search_path = public as $$
  select m.user_id, coalesce(nullif(btrim(concat_ws(' ', u.raw_user_meta_data ->> 'nombre', u.raw_user_meta_data ->> 'apellido')), ''), 'Alguien'), m.rol
  from miembro_empresa m join auth.users u on u.id = m.user_id where m.empresa_id in (select auth_empresa_ids())
$$;
grant execute on function nombres_de_empresa() to authenticated;
-- Ronda 7 (TASK-077): columnas que producción ya tiene y que usan el canal de Hacienda y la búsqueda de repetidos.
alter table evento add column if not exists canal text not null default 'app';
alter table animal add column if not exists canal text not null default 'app';
alter table caravana add column if not exists canal text not null default 'app', add column if not exists created_at timestamptz default now();
alter table lluvia add column if not exists created_at timestamptz default now(), add column if not exists created_by uuid default auth.uid();
alter table movimiento_financiero add column if not exists created_at timestamptz default now(), add column if not exists created_by uuid default auth.uid();
alter table observacion_potrero add column if not exists created_by uuid default auth.uid();
