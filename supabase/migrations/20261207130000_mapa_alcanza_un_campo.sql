-- Con un campo terminado alcanza (Lau, 07/12: «si hay campos que ya están dibujados no
-- debería bloquearse toda la app»). Antes, mientras faltara terminar cualquier campo, no se
-- abría la app ni se podía invitar; sumar un campo nuevo volvía a trabar todo.
--
-- Un campo está terminado con su borde y todos sus potreros dibujados. La app abre con el
-- primero; los que faltan quedan «Falta el mapa» y se terminan cuando el dueño quiera.

create or replace function public.algun_campo_terminado(p_empresa uuid)
 returns boolean
 language sql
 stable
 security definer
 set search_path to ''
as $$
  select exists (
    select 1 from public.campo c
    where c.empresa_id = p_empresa
      and c.contorno is not null
      and not exists (select 1 from public.potrero p where p.campo_id = c.id and p.poligono is null)
  );
$$;
revoke all on function public.algun_campo_terminado(uuid) from public, anon;
grant execute on function public.algun_campo_terminado(uuid) to authenticated;

CREATE OR REPLACE FUNCTION public.terminar_mapa()
 RETURNS timestamp with time zone
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_empresa uuid;
  v_cuando  timestamptz;
begin
  v_empresa := public.empresa_propia();
  if v_empresa is null then
    raise exception 'Sólo el dueño termina el mapa de su empresa.';
  end if;
  if not public.algun_campo_terminado(v_empresa) then
    raise exception 'Falta terminar un campo en el mapa: su borde y sus potreros.';
  end if;

  update public.empresa
  set mapa_completo_at = coalesce(mapa_completo_at, now())
  where id = v_empresa
  returning mapa_completo_at into v_cuando;
  return v_cuando;
end;
$function$;

CREATE OR REPLACE FUNCTION public.crear_invitacion(p_celular text, p_nombre text, p_rol text, p_niveles jsonb, p_acceso text DEFAULT 'app'::text)
 RETURNS text
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_empresa uuid;
  v_celular text := regexp_replace(coalesce(p_celular, ''), '\D', '', 'g');
  v_token   text;
begin
  v_empresa := public.empresa_propia();
  if v_empresa is null then
    raise exception 'Sólo el dueño de la empresa puede invitar.';
  end if;
  -- Primero el mapa (Lau, 16/11), pero alcanza con un campo terminado (Lau, 07/12).
  if not public.algun_campo_terminado(v_empresa) then
    raise exception 'Primero terminá el mapa de un campo: su borde y sus potreros. Después sumás a tu gente.';
  end if;
  if not public.niveles_validos(coalesce(p_niveles, '{}')) or not public.niveles_alcanzan(coalesce(p_niveles, '{}')) then
    raise exception 'Elegí al menos una sección que va a ver o cargar.';
  end if;
  -- Acepta el número local (10 dígitos) o con 54 / 549 adelante.
  if v_celular ~ '^\d{10}$' then v_celular := '549' || v_celular;
  elsif v_celular ~ '^54\d{10}$' then v_celular := '549' || right(v_celular, 10);
  end if;
  if v_celular !~ '^549\d{10}$' then
    raise exception 'El celular tiene que ser argentino, con la característica.';
  end if;
  -- Ya está en la cuenta (también el dueño mismo): no se lo invita de nuevo.
  if exists (select 1 from public.miembro_empresa m join auth.users u on u.id = m.user_id
             where m.empresa_id = v_empresa and u.phone = v_celular) then
    raise exception 'Esa persona ya está en tu cuenta. Para cambiar lo que ve, tocala en la lista.';
  end if;
  insert into public.invitacion (empresa_id, celular, nombre, rol, niveles, acceso, invitado_por)
  values (v_empresa, v_celular, btrim(p_nombre), p_rol, p_niveles, public.acceso_de_niveles(p_niveles), auth.uid())
  returning token into v_token;
  return v_token;
end;
$function$;
