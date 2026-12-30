create extension if not exists pg_net with schema extensions;
create extension if not exists pg_cron with schema pg_catalog;
create schema if not exists interno;
create table public.empresa(id uuid primary key default gen_random_uuid(), nombre text);
create table public.wa_vinculo(id uuid primary key default gen_random_uuid(), activo boolean default true, vinculado_at timestamptz default now());
create table public.wa_mensaje(id uuid primary key default gen_random_uuid(), wamid text unique, direccion text, telefono text, vinculo_id uuid, empresa_id uuid, estado text, estado_at timestamptz, error jsonb, created_at timestamptz default now());
create table interno.wa_cola(mensaje_id uuid, estado text, tomado_at timestamptz);
