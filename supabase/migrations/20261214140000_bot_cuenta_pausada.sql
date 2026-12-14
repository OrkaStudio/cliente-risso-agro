-- El bot y los avisos respetan la cuenta pausada (COB-04, TRO-97; 14/12).
--
-- El bot y los avisos programados escriben con el dueño de la base o el rol de
-- servicio, así que el freno de COB-02 no los alcanza: preguntan el estado a
-- mano (interno.estado_de_cuenta). Con la cuenta pausada el bot no carga nada y
-- lo dice una sola vez por día; el resumen de los lunes y los avisos diarios no
-- salen.

-- Una fila por número, cuenta y día en que ya se le dijo que la cuenta está pausada.
create table interno.wa_aviso_cuenta_pausada (
  vinculo_id uuid not null references public.wa_vinculo (id) on delete cascade,
  empresa_id uuid not null references public.empresa (id) on delete cascade,
  dia date not null,
  avisado_at timestamptz not null default now(),
  primary key (vinculo_id, empresa_id, dia)
);
revoke all on interno.wa_aviso_cuenta_pausada from public, anon, authenticated;

-- true la primera vez del día (hay que avisar); false si ya se avisó hoy.
create or replace function interno.avisar_cuenta_pausada_hoy(p_vinculo uuid, p_empresa uuid)
returns boolean
language sql
security definer
set search_path = ''
as $$
  with nuevo as (
    insert into interno.wa_aviso_cuenta_pausada (vinculo_id, empresa_id, dia)
    values (p_vinculo, p_empresa, (now() at time zone 'America/Argentina/Buenos_Aires')::date)
    on conflict do nothing
    returning 1
  )
  select exists (select 1 from nuevo)
$$;
revoke all on function interno.avisar_cuenta_pausada_hoy(uuid, uuid) from public, anon, authenticated;
