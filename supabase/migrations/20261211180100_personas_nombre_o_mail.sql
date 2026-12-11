-- Personas: cada uno con algo que diga quién es (CFG-06, auditoría del 7/12).
-- Un dueño con una cuenta vieja, sin nombre en el registro ni invitación, figuraba
-- «Sin nombre · Dueño · desde el 6 de ago». Ahora, si la invitación no trae nombre, va
-- el nombre y apellido del registro y, si tampoco hay, el mail de la cuenta. El celular
-- nunca se usa como nombre. Lo ve sólo el dueño, como antes (empresa_propia).
-- Misma firma, mismos permisos: sólo cambia de dónde sale «nombre».
CREATE OR REPLACE FUNCTION public.personas_de_empresa()
 RETURNS TABLE(user_id uuid, invitacion_id uuid, nombre text, celular text, rol text, niveles jsonb, acceso text, desde timestamp with time zone, vence_at timestamp with time zone, token text, soy_yo boolean, rechazada boolean)
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_empresa uuid;
begin
  v_empresa := public.empresa_propia();
  if v_empresa is null then
    raise exception 'Sólo el dueño ve las personas de la empresa.';
  end if;
  return query
    select m.user_id, null::uuid,
      coalesce(
        nullif(btrim(i.nombre), ''),
        nullif(btrim(concat_ws(' ', nullif(btrim(u.raw_user_meta_data ->> 'nombre'), ''), nullif(btrim(u.raw_user_meta_data ->> 'apellido'), ''))), ''),
        nullif(btrim(u.raw_user_meta_data ->> 'mail'), ''),
        nullif(btrim(u.email), '')
      ),
      u.phone::text, m.rol, m.niveles, m.acceso, m.created_at, null::timestamptz, null::text,
      m.user_id = auth.uid(), false
    from public.miembro_empresa m
    join auth.users u on u.id = m.user_id
    -- Si lo sacaron y lo volvieron a invitar hay dos invitaciones aceptadas: vale la última.
    left join lateral (
      select x.nombre from public.invitacion x
      where x.aceptada_por = m.user_id and x.empresa_id = m.empresa_id
      order by x.aceptada_at desc limit 1
    ) i on true
    where m.empresa_id = v_empresa
    union all
    select null::uuid, i.id, i.nombre, i.celular, i.rol, i.niveles, i.acceso, i.creada_at, i.vence_at, i.token, false, i.rechazada_at is not null
    from public.invitacion i
    where i.empresa_id = v_empresa and i.aceptada_at is null;
end;
$function$;

revoke all on function public.personas_de_empresa() from public, anon;
grant execute on function public.personas_de_empresa() to authenticated;
