-- Pedir la copia de los datos (COB-10, TRO-103; Lau, 14/12: si no paga, «puede
-- pedir los datos y se los mandamos en un documento»).
--
-- El dueño la pide desde la pantalla de cuenta pausada o desde el Plan. Queda
-- guardado con número de trámite, y la app abre WhatsApp con el pedido escrito
-- para que le llegue a Orka. Por ahora Orka arma el Excel a mano y anota cuándo
-- lo mandó (enviado_at). Anda aunque la cuenta esté pausada.

create table public.pedido_datos (
  id bigint generated always as identity primary key,
  empresa_id uuid not null references public.empresa (id) on delete cascade,
  pedido_por uuid not null references auth.users (id),
  pedido_at timestamptz not null default now(),
  enviado_at timestamptz
);
comment on table public.pedido_datos is 'Pedidos de la copia de los datos de una cuenta (COB-10). Orka marca enviado_at al mandarla.';
alter table public.pedido_datos enable row level security;
create policy pedido_datos_del_dueno on public.pedido_datos for select to authenticated
  using (exists (select 1 from public.miembro_empresa m where m.empresa_id = pedido_datos.empresa_id and m.user_id = auth.uid() and m.rol = 'dueno'));
revoke insert, update, delete on public.pedido_datos from anon, authenticated;

-- Uno abierto por cuenta: pedirla de nuevo devuelve el mismo trámite.
create unique index pedido_datos_abierto on public.pedido_datos (empresa_id) where enviado_at is null;

create or replace function public.pedir_copia_de_datos()
returns public.pedido_datos
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_empresa uuid;
  v public.pedido_datos;
begin
  select empresa_id into v_empresa from public.miembro_empresa where user_id = auth.uid() and rol = 'dueno';
  if v_empresa is null then
    raise exception 'Sólo el dueño puede pedir la copia de los datos.' using errcode = 'P0001';
  end if;
  select * into v from public.pedido_datos where empresa_id = v_empresa and enviado_at is null;
  if v.id is not null then
    return v;
  end if;
  insert into public.pedido_datos (empresa_id, pedido_por) values (v_empresa, auth.uid()) returning * into v;
  return v;
end;
$$;
revoke all on function public.pedir_copia_de_datos() from public, anon;
grant execute on function public.pedir_copia_de_datos() to authenticated;
