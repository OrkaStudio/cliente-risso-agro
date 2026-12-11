-- Invitar como dueño (Lau, 10/12: «la hija va a poner su cuenta como invitada y quiere la misma jerarquía que el
-- padre»; «construilo para la app, no sólo para esa cuenta»). Un dueño puede invitar a otro dueño: ve y carga todo,
-- invita gente y cambia lo que ve cada uno. Lo que ya cuida la base no cambia: nadie saca ni le cambia los permisos a
-- un dueño (quitar_persona y cambiar_niveles excluyen rol = 'dueno').
--
-- Aditiva: relaja el check del rol de la invitación para aceptar 'dueno' y redefine crear_invitacion y
-- aceptar_invitacion. No cambia filas existentes.

-- La invitación de un dueño guarda los tres niveles en «Carga» (la tabla exige niveles válidos); al aceptarla, el
-- miembro queda como dueño sin niveles, como cualquier dueño (miembro_niveles_si_no_es_dueno).
alter table public.invitacion drop constraint if exists invitacion_rol_check;
alter table public.invitacion add constraint invitacion_rol_check
  check (length(btrim(rol)) between 2 and 40 and (rol <> 'dueño'));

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
  -- Primero el mapa (Lau, 16/11), pero alcanza con un campo terminado (Lau, 07/12).
  if not public.algun_campo_terminado(v_empresa) then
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

create or replace function public.aceptar_invitacion(p_token text)
returns uuid
language plpgsql
security definer
set search_path to ''
as $function$
declare
  v_user    uuid := auth.uid();
  v_celular text;
  v_inv     public.invitacion;
  v_dueno   boolean;
begin
  if v_user is null then
    raise exception 'Tenés que entrar con tu celular para aceptar la invitación.';
  end if;
  select phone into v_celular from auth.users where id = v_user;

  select * into v_inv from public.invitacion where token = p_token for update;
  if v_inv.id is null then
    raise exception 'La invitación no existe.';
  end if;
  if v_inv.aceptada_at is not null then
    raise exception 'La invitación ya se usó.';
  end if;
  if v_inv.vence_at <= now() then
    raise exception 'La invitación venció. Pedí que te manden otra.';
  end if;
  if v_inv.celular is distinct from v_celular then
    raise exception 'La invitación es para otro número.';
  end if;
  if v_inv.rechazada_at is not null then
    raise exception 'Esta invitación la rechazaste. Pedí que te manden otra.';
  end if;
  -- Puede estar en otras cuentas (un veterinario que atiende varios campos); en ésta, una sola vez.
  if exists (select 1 from public.miembro_empresa where user_id = v_user and empresa_id = v_inv.empresa_id) then
    raise exception 'Ya estás en esta cuenta.';
  end if;

  -- Un dueño invitado entra como cualquier dueño: sin niveles (lo ve y carga todo) y por la app.
  v_dueno := v_inv.rol = 'dueno';
  insert into public.miembro_empresa (empresa_id, user_id, rol, niveles, acceso)
  values (v_inv.empresa_id, v_user, v_inv.rol, case when v_dueno then null else v_inv.niveles end,
          case when v_dueno then 'app' else v_inv.acceso end);
  -- Si lo habían sacado de esta cuenta y lo vuelven a invitar, ya no se le dice que no tiene acceso.
  delete from public.acceso_quitado where user_id = v_user and empresa_id = v_inv.empresa_id;
  update public.invitacion
  set aceptada_at = now(), aceptada_por = v_user
  where id = v_inv.id;
  return v_inv.empresa_id;
end;
$function$;
