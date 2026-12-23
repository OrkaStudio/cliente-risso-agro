-- El comprobante del plan, por WhatsApp (TASK-083; circuito aprobado por Lau el 23/12).
-- El bot se lo manda al equipo con Confirmar y Rechazar; vale la primera respuesta, y al dueño le
-- llega el resultado. Los teléfonos del equipo van en un secreto de la función, nunca acá.

-- Cada comprobante que manda es un intento de la misma orden: un botón viejo no resuelve uno nuevo.
create or replace function interno.intento_de(p timestamptz) returns bigint
language sql immutable set search_path = '' as $$ select (extract(epoch from p) * 1000000)::bigint $$;

-- Lo que ya se mandó, para no repetirlo si dos procesos corren a la vez.
create table interno.comprobante_aviso (
  orden_id uuid not null references public.orden_pago (id) on delete cascade,
  intento bigint not null,
  tipo text not null check (tipo in ('equipo', 'recordatorio', 'quien', 'resultado')),
  telefono text not null,
  enviado_at timestamptz not null default now(),
  primary key (orden_id, intento, tipo, telefono)
);

-- Lo que el bot le preguntó a alguien del equipo y espera por escrito: cuánto llegó, u otro motivo.
create table interno.comprobante_pregunta (
  telefono text primary key,
  orden_id uuid not null references public.orden_pago (id) on delete cascade,
  intento bigint not null,
  espera text not null check (espera in ('cuanto', 'motivo')),
  texto text,
  preguntado_at timestamptz not null default now()
);

-- La foto que mandó el dueño al bot: ¿era el pago del plan o algo del campo? Se contesta una sola vez.
create table interno.comprobante_por_whatsapp (
  mensaje_id uuid primary key references public.wa_mensaje (id) on delete cascade,
  respuesta text not null check (respuesta in ('plan', 'campo')),
  respondido_at timestamptz not null default now()
);

create or replace function interno.comprobantes_en_revision()
returns table (orden_id uuid, intento bigint, empresa text, monto numeric, a_cuenta numeric, comprobante text, recordar boolean)
language sql stable security definer set search_path = '' as $$
  select o.id, interno.intento_de(o.enviada_at), e.nombre, o.monto, coalesce(o.monto_recibido, 0), o.comprobante,
         o.enviada_at < now() - interval '1 day'
  from public.orden_pago o join public.empresa e on e.id = o.empresa_id
  where o.medio = 'transferencia' and o.estado = 'en_revision'
  order by o.enviada_at limit 50
$$;

create or replace function interno.resolver_comprobante(p_orden uuid, p_intento bigint, p_aprobada boolean, p_por text, p_motivo text default null, p_recibido numeric default null)
returns table (resultado text, por text, estado text)
language plpgsql security definer set search_path = '' as $$
declare o public.orden_pago;
begin
  select * into o from public.orden_pago where id = p_orden and medio = 'transferencia' for update;
  if not found or interno.intento_de(o.enviada_at) is distinct from p_intento then return query select 'vieja', null::text, null::text; return; end if;
  if o.estado <> 'en_revision' then return query select 'ya', o.resuelta_por, o.estado; return; end if;
  perform interno.resolver_orden(p_orden, p_aprobada, p_por, p_motivo, null, p_recibido);
  return query select 'ok', p_por, case when p_aprobada then 'confirmada' else 'rechazada' end;
end;
$$;

-- El resultado que hay que contarle al dueño: una fila por cada dueño con WhatsApp.
create or replace function interno.comprobantes_resueltos()
returns table (orden_id uuid, intento bigint, estado text, motivo text, monto numeric, a_cuenta numeric, pagado_hasta timestamptz, fundador integer,
               vinculo_id uuid, telefono text, user_id uuid, empresa_id uuid, empresa text, nombre text)
language sql stable security definer set search_path = '' as $$
  select o.id, interno.intento_de(o.enviada_at), o.estado, o.motivo, o.monto, coalesce(o.monto_recibido, 0), s.pagado_hasta, s.fundador_numero,
         v.id, v.telefono, v.user_id, o.empresa_id, e.nombre, nullif(btrim(coalesce(u.raw_user_meta_data ->> 'nombre', '')), '')
  from public.orden_pago o
  join public.empresa e on e.id = o.empresa_id
  join public.suscripcion s on s.empresa_id = o.empresa_id
  join public.miembro_empresa m on m.empresa_id = o.empresa_id and m.rol = 'dueno'
  join public.wa_vinculo v on v.user_id = m.user_id and v.activo
  join auth.users u on u.id = m.user_id
  where o.medio = 'transferencia' and o.estado in ('confirmada', 'rechazada') and o.resuelta_at > now() - interval '3 days'
    and not exists (select 1 from interno.comprobante_aviso a where a.orden_id = o.id and a.intento = interno.intento_de(o.enviada_at)
                    and a.tipo = 'resultado' and a.telefono = v.telefono)
  order by o.resuelta_at limit 50
$$;

-- ¿Este dueño nos debe un comprobante? Abrió la transferencia hace poco, o le rechazamos la última.
create or replace function interno.espera_comprobante(p_user uuid)
returns table (orden_id uuid, empresa_id uuid, monto numeric)
language sql stable security definer set search_path = '' as $$
  select x.id, x.empresa_id, x.monto - coalesce(x.monto_recibido, 0) from (
    select distinct on (o.empresa_id) o.* from public.orden_pago o
    join public.miembro_empresa m on m.empresa_id = o.empresa_id and m.user_id = p_user and m.rol = 'dueno'
    where o.medio = 'transferencia' order by o.empresa_id, o.created_at desc) x
  where (x.estado = 'esperando' and x.created_at > now() - interval '7 days')
     or (x.estado = 'rechazada' and x.resuelta_at > now() - interval '7 days'
         and not exists (select 1 from public.pago g where g.empresa_id = x.empresa_id and g.aprobado_at > x.resuelta_at))
  order by x.created_at desc limit 1
$$;

revoke all on interno.comprobante_aviso, interno.comprobante_pregunta, interno.comprobante_por_whatsapp from public, anon, authenticated;
revoke all on function interno.intento_de(timestamptz), interno.comprobantes_en_revision(), interno.comprobantes_resueltos(), interno.espera_comprobante(uuid),
  interno.resolver_comprobante(uuid, bigint, boolean, text, text, numeric) from public, anon, authenticated;
