-- Otro dueño se puede invitar antes de terminar el mapa (Lau, 11/12: «el mapa lo va a terminar ella, por eso debo darle
-- permiso»). Para el resto sigue igual: primero un campo terminado. Sólo redefine crear_invitacion; no cambia filas.

create or replace function public.crear_invitacion(p_celular text, p_nombre text, p_rol text, p_niveles jsonb, p_acceso text default 'app')
returns text
language plpgsql
security definer
set search_path to ''
as $function$
declare
  v_empresa uuid;
  v_celular text := regexp_replace(coalesce(p_celular, ''), '\D', '', 'g');
  v_token   text;
  v_dueno   boolean := lower(btrim(coalesce(p_rol, ''))) in ('dueno', 'dueño');
  v_niveles jsonb := case when lower(btrim(coalesce(p_rol, ''))) in ('dueno', 'dueño')
                          then '{"hacienda":"carga","campos":"carga","plata":"carga"}'::jsonb else p_niveles end;
begin
  v_empresa := public.empresa_propia();
  if v_empresa is null then
    raise exception 'Sólo el dueño de la empresa puede invitar.';
  end if;
  -- Primero el mapa (Lau, 16/11), pero alcanza con un campo terminado (Lau, 07/12). Otro dueño no espera al mapa: puede
  -- hacerlo él (Lau, 11/12: en Grancar el mapa lo hace la hija).
  if not v_dueno and not public.algun_campo_terminado(v_empresa) then
    raise exception 'Primero terminá el mapa de un campo: su borde y sus potreros. Después sumás a tu gente.';
  end if;
  if not public.niveles_validos(coalesce(v_niveles, '{}')) or not public.niveles_alcanzan(coalesce(v_niveles, '{}')) then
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
  values (v_empresa, v_celular, btrim(p_nombre), case when v_dueno then 'dueno' else p_rol end, v_niveles,
          case when v_dueno then 'app' else public.acceso_de_niveles(v_niveles) end, auth.uid())
  returning token into v_token;
  return v_token;
end;
$function$;
