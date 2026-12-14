-- Botones de arrepentimiento y de baja sin iniciar sesión (COB-12, TRO-105).
--
-- La norma de defensa del consumidor (Disposición 954/2025) pide que el botón de
-- arrepentimiento y el de baja estén a la vista desde la primera pantalla, sin
-- registrarse ni iniciar sesión, y que la empresa mande un número de trámite en
-- 24 horas. Acá queda guardado cada pedido: el número de trámite es el id.
--
-- Con un celular solo no se puede dar de baja una cuenta en forma automática
-- (cualquiera podría escribir el número de otro). Orka confirma por WhatsApp
-- con ese número que el pedido es del dueño y lo procesa a mano; marca
-- resuelto_at al terminar. Lo escribe la función pública pedido-consumidor,
-- con la conexión directa: la app no tiene acceso a esta tabla.

create table interno.pedido_consumidor (
  id bigint generated always as identity primary key,
  tipo text not null check (tipo in ('arrepentimiento', 'baja')),
  celular text not null check (celular ~ '^\+549[0-9]{10}$'),
  nombre text check (char_length(nombre) <= 80),
  detalle text check (char_length(detalle) <= 500),
  -- La cuenta de la que ese celular es dueño, si la hay (ayuda a Orka; no prueba que sea él).
  empresa_id uuid references public.empresa (id) on delete set null,
  creado_at timestamptz not null default now(),
  resuelto_at timestamptz
);
comment on table interno.pedido_consumidor is 'Pedidos de arrepentimiento y de baja hechos sin sesión (COB-12). El id es el número de trámite.';
revoke all on interno.pedido_consumidor from public, anon, authenticated;

-- Para que el mismo celular no junte cien trámites iguales: si ya tiene uno
-- abierto del mismo tipo en las últimas 24 horas, devuelve ese.
create or replace function interno.registrar_pedido_consumidor(
  p_tipo text, p_celular text, p_nombre text default null, p_detalle text default null
)
returns bigint
language plpgsql
set search_path = ''
as $$
declare
  v_id bigint;
  v_empresa uuid;
begin
  select id into v_id from interno.pedido_consumidor
   where tipo = p_tipo and celular = p_celular and resuelto_at is null
     and creado_at > now() - interval '24 hours'
   order by id desc limit 1;
  if v_id is not null then
    return v_id;
  end if;

  select m.empresa_id into v_empresa
    from public.miembro_empresa m
    join auth.users u on u.id = m.user_id
   where m.rol = 'dueno' and u.phone = ltrim(p_celular, '+')
   limit 1;

  insert into interno.pedido_consumidor (tipo, celular, nombre, detalle, empresa_id)
  values (p_tipo, p_celular, nullif(btrim(p_nombre), ''), nullif(btrim(p_detalle), ''), v_empresa)
  returning id into v_id;
  return v_id;
end;
$$;
revoke all on function interno.registrar_pedido_consumidor(text, text, text, text) from public, anon, authenticated;
