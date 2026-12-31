-- =====================================================================
--  Vigilancia de Troppero: enterarnos antes que el productor (Lau, 30/12: el ingreso estuvo caído y nadie lo supo).
--
--  Todo avisa en Slack, por el link guardado en el Vault (`slack_alertas_webhook`). Sin ese link no se prueba ni se
--  manda nada: una base local nunca le pega a producción.
--
--  1. Controles, cada 5 min y sin usar la cuenta de nadie: ingreso, registro y contraseña, bot, y la web. Si uno falla
--     se repite al minuto; recién a la segunda falla seguida se avisa. Cuando vuelve, se avisa también.
--  2. Errores de la app: los manda el navegador (avisar_error_app). Los iguales se juntan en un solo aviso.
--  3. El bot: mensajes sin contestar o que WhatsApp no entregó, ahora con el número del mensaje y sin decir de quién es.
--  4. Mensajes trabados: se vuelve a despertar al bot (`wa_queue_job_token` en el Vault).
--
--  En Slack nunca va lo que escribió un productor, ni su nombre, teléfono o campos: va un número para buscarlo en la base.
-- =====================================================================

create table interno.vigilancia_control (
  control      text primary key,
  nombre       text not null,      -- lo que se lee en el aviso cuando falla
  vuelta       text not null,      -- lo que se lee cuando se arregla
  metodo       text not null check (metodo in ('GET', 'POST')),
  url          text not null,
  headers      jsonb not null default '{}',
  cuerpo       jsonb,
  -- Qué tiene que contestar para estar bien.
  estado_ok    integer not null,
  contiene_ok  text not null,
  orden        integer not null,
  -- En qué anda.
  pedido_id    bigint,
  pedido_at    timestamptz,
  fallas       integer not null default 0,
  desde        timestamptz,
  motivo       text,
  avisado_at   timestamptz
);
comment on table interno.vigilancia_control is 'Los controles que corre interno.vigilar(). `fallas` y `desde`: la caída en curso.';

-- La clave es la pública de la app (viaja en cada página), no una credencial.
insert into interno.vigilancia_control (control, nombre, vuelta, metodo, url, headers, cuerpo, estado_ok, contiene_ok, orden) values
  ('ingreso', 'No se puede entrar a la app', 'Ya se puede entrar a la app', 'POST',
   'https://voippiczkxbxsreiqiqu.supabase.co/auth/v1/token?grant_type=password',
   '{"Content-Type": "application/json", "apikey": "sb_publishable_WR_BDlBOg-2ybtzyd8uYiA_SgUJLac9"}',
   -- Un número que no existe: lo sano es que diga «no coincide».
   '{"phone": "+10000000000", "password": "control-de-ingreso"}', 400, 'invalid_credentials', 1),
  ('registro', 'No se puede crear cuenta ni recuperar la contraseña', 'Ya se puede crear cuenta y recuperar la contraseña', 'POST',
   'https://voippiczkxbxsreiqiqu.supabase.co/functions/v1/confirmar-celular',
   '{"Content-Type": "application/json", "apikey": "sb_publishable_WR_BDlBOg-2ybtzyd8uYiA_SgUJLac9"}',
   '{"accion": "ver", "token": "control"}', 200, 'vencido', 2),
  ('bot', 'El bot de WhatsApp está caído', 'El bot de WhatsApp volvió', 'GET',
   'https://voippiczkxbxsreiqiqu.supabase.co/functions/v1/wa-webhook', '{}', null, 403, 'forbidden', 3),
  ('web', 'La app no abre', 'La app volvió a abrir', 'GET', 'https://app.troppero.com/login', '{}', null, 200, 'id="root"', 4);

create table interno.vigilancia_latido (
  unico boolean primary key default true check (unico),
  at    timestamptz not null
);
comment on table interno.vigilancia_latido is 'Última vez que corrió la vigilancia. La mira el control de afuera (GitHub).';

create table interno.app_error (
  id          bigint generated always as identity primary key,
  huella      text not null,
  tipo        text not null check (tipo in ('pantalla', 'accion', 'carga', 'acceso', 'suelto')),
  pantalla    text not null,
  codigo      text,
  detalle     text not null,
  version     text,
  dispositivo text check (dispositivo in ('movil', 'escritorio')),
  sesion_id   uuid not null,
  user_id     uuid references auth.users (id) on delete set null,
  created_at  timestamptz not null default now()
);
create index app_error_huella_idx on interno.app_error (huella, created_at);
create index app_error_created_idx on interno.app_error (created_at);
create index app_error_user_idx on interno.app_error (user_id);
comment on table interno.app_error is 'Errores técnicos de la app. `detalle` es para investigar: a Slack no va.';

create table interno.app_error_aviso (
  huella     text primary key,
  avisado_at timestamptz not null,
  personas   integer not null
);

revoke all on interno.vigilancia_control, interno.vigilancia_latido, interno.app_error, interno.app_error_aviso from public, anon, authenticated;
grant select on interno.vigilancia_control, interno.vigilancia_latido, interno.app_error, interno.app_error_aviso to service_role;

-- ── Lo que manda la app ──────────────────────────────────────────────
-- También sin sesión: el registro y el ingreso fallan antes de entrar. Por eso los topes: nadie puede llenar la base
-- ni el canal. Nunca devuelve un error: avisar no puede romper lo que la persona está haciendo.
create function public.avisar_error_app(p_error jsonb)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_tipo     text := p_error ->> 'tipo';
  v_sesion   uuid;
  v_detalle  text := left(coalesce(p_error ->> 'detalle', ''), 500);
  v_codigo   text := left(p_error ->> 'codigo', 40);
  v_pantalla text;
begin
  if v_tipo is null or v_tipo not in ('pantalla', 'accion', 'carga', 'acceso', 'suelto') or v_detalle = '' then return; end if;
  v_sesion := (p_error ->> 'sesion')::uuid;
  if v_sesion is null then return; end if;
  -- Sin lo que identifica: ni lo que sigue al «?», ni ids, ni el código de una invitación.
  v_pantalla := left(split_part(split_part(coalesce(p_error ->> 'pantalla', '/'), '?', 1), '#', 1), 120);
  v_pantalla := regexp_replace(v_pantalla, '/[^/]*[0-9][^/]*|/[^/]{25,}', '/…', 'g');
  v_pantalla := regexp_replace(v_pantalla, '^/(invitacion|login/elegir)/.*', '/\1/…');

  if (select count(*) from interno.app_error where sesion_id = v_sesion and created_at > now() - interval '1 hour') >= 20
     or (select count(*) from interno.app_error where created_at > now() - interval '1 hour') >= 500 then
    return;
  end if;

  insert into interno.app_error (huella, tipo, pantalla, codigo, detalle, version, dispositivo, sesion_id, user_id)
  values (
    -- El mismo error con otro número o con otro nombre entre comillas es el mismo.
    md5(concat_ws('|', v_tipo, v_pantalla, v_codigo, regexp_replace(regexp_replace(v_detalle, '"[^"]*"|«[^»]*»', '…', 'g'), '[0-9a-f-]*[0-9][0-9a-f-]*', '#', 'g'))),
    v_tipo, v_pantalla, v_codigo, v_detalle, left(p_error ->> 'version', 40),
    case when p_error ->> 'dispositivo' in ('movil', 'escritorio') then p_error ->> 'dispositivo' end,
    v_sesion, auth.uid()
  );
exception when others then
  raise warning 'avisar_error_app: %', sqlstate;
end;
$$;
revoke all on function public.avisar_error_app(jsonb) from public;
grant execute on function public.avisar_error_app(jsonb) to anon, authenticated;

-- ── Slack ────────────────────────────────────────────────────────────
create function interno.avisar_slack(p_texto text)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare v_url text;
begin
  select decrypted_secret into v_url from vault.decrypted_secrets where name = 'slack_alertas_webhook';
  if v_url is null then return false; end if;
  perform net.http_post(url := v_url, body := jsonb_build_object('text', p_texto), headers := '{"Content-Type": "application/json"}'::jsonb);
  return true;
end;
$$;

create function interno.hora_ar(p timestamptz)
returns text language sql stable set search_path = ''
as $$ select to_char(p at time zone 'America/Argentina/Buenos_Aires', 'HH24:MI') $$;

-- ── 1 · Controles ────────────────────────────────────────────────────
create function interno.vigilar_controles()
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  c        interno.vigilancia_control;
  r        record;
  v_motivo text;
  v_min    integer;
  v_id     bigint;
begin
  for c in select * from interno.vigilancia_control order by orden for update loop
    -- Lo que contestó el pedido anterior.
    if c.pedido_id is not null then
      select status_code, content, timed_out, error_msg into r from net._http_response where id = c.pedido_id;
      -- Todavía puede estar en camino.
      if not found and c.pedido_at > now() - interval '50 seconds' then continue; end if;

      if r.status_code = c.estado_ok and strpos(coalesce(r.content, ''), c.contiene_ok) > 0 then
        if c.avisado_at is not null then
          v_min := greatest(1, round(extract(epoch from now() - c.desde) / 60));
          perform interno.avisar_slack(format(E'🟢 *%s*\nEstuvo caído %s.', c.vuelta,
            case when v_min = 1 then '1 minuto' when v_min < 120 then v_min || ' minutos' else round(v_min / 60.0) || ' horas' end));
        end if;
        c.fallas := 0; c.desde := null; c.motivo := null; c.avisado_at := null;
      elsif r.status_code = 429 then
        null; -- «muchos pedidos»: contesta, no dice nada de los productores.
      else
        v_motivo := case
          when strpos(coalesce(r.content, ''), 'phone_provider_disabled') > 0 then 'El ingreso por teléfono está apagado en Supabase.'
          when r.status_code is null then 'No contesta.'
          when r.status_code >= 500 then format('Contesta con un error del servidor (%s).', r.status_code)
          else format('Contesta distinto de lo esperado (%s).', r.status_code) end;
        c.fallas := c.fallas + 1;
        c.desde := coalesce(c.desde, c.pedido_at);
        c.motivo := v_motivo;
        if c.fallas >= 2 and c.avisado_at is null then
          if interno.avisar_slack(format(E'🔴 *%s* <!channel>\nDesde las %s · le pasa a todos\n%s\nControl: `%s`\n\nPara resolverlo, contestá en este hilo mencionando a tu compu.',
               c.nombre, interno.hora_ar(c.desde), v_motivo, c.control)) then
            c.avisado_at := now();
          end if;
        end if;
      end if;
      c.pedido_id := null;
    end if;

    -- Cada 5 min; con una falla en curso, cada minuto.
    if c.pedido_at is null or c.fallas > 0 or c.pedido_at <= now() - interval '4 minutes 30 seconds' then
      if c.metodo = 'POST' then
        v_id := net.http_post(url := c.url, body := c.cuerpo, headers := c.headers, timeout_milliseconds := 20000);
      else
        v_id := net.http_get(url := c.url, headers := c.headers, timeout_milliseconds := 20000);
      end if;
      c.pedido_id := v_id; c.pedido_at := now();
    end if;

    update interno.vigilancia_control set pedido_id = c.pedido_id, pedido_at = c.pedido_at, fallas = c.fallas,
      desde = c.desde, motivo = c.motivo, avisado_at = c.avisado_at where control = c.control;
  end loop;
end;
$$;

-- ── 2 · Errores de la app ────────────────────────────────────────────
create function interno.nombre_pantalla(p text)
returns text language sql immutable set search_path = ''
as $$
  select case
    when p like '/registro%' then 'Crear cuenta'
    when p like '/login/recuperar%' then 'Me olvidé la contraseña'
    when p like '/login/elegir%' or p like '/login/contrasena%' then 'Elegir la contraseña'
    when p like '/login%' then 'Entrar'
    when p like '/invitacion%' then 'Te invitaron'
    when p like '/onboarding%' then 'Primeros pasos'
    when p = '/' then 'Inicio'
    else p end
$$;

create function interno.avisar_errores_app()
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare e record;
begin
  -- Uno por error distinto. Se repite sólo si pasó un día, o si ahora le pasa a cinco veces más personas.
  for e in
    select x.huella, max(x.id) as id, min(x.created_at) as desde, count(*) as veces,
           count(distinct coalesce(x.user_id, x.sesion_id)) as personas,
           (array_agg(x.tipo order by x.id desc))[1] as tipo,
           (array_agg(x.pantalla order by x.id desc))[1] as pantalla,
           (array_agg(x.codigo order by x.id desc))[1] as codigo,
           bool_or(x.dispositivo = 'movil') as movil, bool_or(x.dispositivo = 'escritorio') as compu
    from interno.app_error x
    left join interno.app_error_aviso a on a.huella = x.huella
    where x.created_at > now() - interval '24 hours'
    group by x.huella, a.avisado_at, a.personas
    having max(x.created_at) > coalesce(max(a.avisado_at), '-infinity')
       and (a.avisado_at is null or a.avisado_at < now() - interval '24 hours'
            or count(distinct coalesce(x.user_id, x.sesion_id)) >= a.personas * 5)
    order by max(x.id)
    limit 5
  loop
    if not interno.avisar_slack(format(E'%s *%s* · %s\n%s · %s\nError: `%s`%s\n\nPara resolverlo, contestá en este hilo mencionando a tu compu.',
      case when e.tipo in ('acceso', 'pantalla') then '🔴' else '🟠' end,
      case e.tipo when 'acceso' then 'Alguien no pudo entrar o registrarse'
                  when 'pantalla' then 'Se trabó una pantalla de la app'
                  when 'accion' then 'Un botón de la app no anduvo'
                  when 'carga' then 'La app no pudo traer datos'
                  else 'Error en la app' end,
      interno.nombre_pantalla(e.pantalla),
      case when e.veces = 1 then '1 vez, a las ' || interno.hora_ar(e.desde)
           else format('%s veces, a %s', e.veces, case when e.personas = 1 then '1 persona' else e.personas || ' personas' end) end,
      case when e.movil and e.compu then 'celular y compu' when e.movil then 'celular' else 'compu' end,
      e.id, coalesce(format(' (código %s)', regexp_replace(e.codigo, '[^A-Za-z0-9_-]', '', 'g')), ''))) then
      return;
    end if;
    insert into interno.app_error_aviso (huella, avisado_at, personas) values (e.huella, now(), e.personas)
    on conflict (huella) do update set avisado_at = excluded.avisado_at, personas = excluded.personas;
  end loop;
end;
$$;

-- ── 4 · Mensajes trabados ────────────────────────────────────────────
-- La clave nace acá y nadie la ve: el bot la compara contra el Vault.
select vault.create_secret(encode(extensions.gen_random_bytes(32), 'hex'), 'wa_queue_job_token', 'Con la que vigilar() despierta la cola del bot')
where not exists (select 1 from vault.secrets where name = 'wa_queue_job_token');

create function interno.despertar_cola()
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare v_token text;
begin
  -- Recién con un minuto encima: lo que acaba de entrar lo está atendiendo el bot.
  if not exists (
    select 1 from interno.wa_cola q join public.wa_mensaje m on m.id = q.mensaje_id
    where (q.estado = 'pendiente' and m.created_at < now() - interval '1 minute')
       or (q.estado = 'procesando' and q.tomado_at < now() - interval '5 minutes')
  ) then return; end if;
  select decrypted_secret into v_token from vault.decrypted_secrets where name = 'wa_queue_job_token';
  if v_token is null then return; end if;
  perform net.http_post(
    url := 'https://voippiczkxbxsreiqiqu.supabase.co/functions/v1/wa-webhook?job=queue',
    headers := jsonb_build_object('Content-Type', 'application/json', 'x-wa-queue-token', v_token),
    body := '{}'::jsonb
  );
end;
$$;

-- ── Todo junto, cada minuto ──────────────────────────────────────────
create function interno.vigilar()
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not exists (select 1 from vault.secrets where name = 'slack_alertas_webhook') then return; end if;
  -- Cada parte por su lado: si una falla, las otras corren igual. El latido queda sólo si anduvieron los controles.
  begin
    perform interno.vigilar_controles();
    insert into interno.vigilancia_latido (unico, at) values (true, now()) on conflict (unico) do update set at = excluded.at;
  exception when others then raise warning 'vigilar_controles: % %', sqlstate, sqlerrm; end;
  begin perform interno.avisar_errores_app(); exception when others then raise warning 'avisar_errores_app: % %', sqlstate, sqlerrm; end;
  begin perform interno.despertar_cola(); exception when others then raise warning 'despertar_cola: % %', sqlstate, sqlerrm; end;
end;
$$;

-- El control de afuera pregunta sólo esto: ¿la vigilancia corrió hace poco?
create function public.vigilancia_viva()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$ select exists (select 1 from interno.vigilancia_latido where at > now() - interval '10 minutes') $$;
revoke all on function public.vigilancia_viva() from public;
grant execute on function public.vigilancia_viva() to anon, authenticated, service_role;

revoke all on function interno.avisar_slack(text), interno.hora_ar(timestamptz), interno.vigilar_controles(), interno.nombre_pantalla(text),
  interno.avisar_errores_app(), interno.despertar_cola(), interno.vigilar() from public, anon, authenticated;
grant execute on function interno.vigilar() to service_role;

-- ── 3 · El bot: sin contestar o sin entregar ─────────────────────────
create or replace function interno.revisar_salud_wa()
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_a record;
  v_n integer := 0;
begin
  -- 1. Entró algo de un número vinculado y no salió nada después.
  insert into interno.wa_alerta (tipo, referencia, texto)
  select 'sin_respuesta', e.wamid,
         format(E'🔴 *El bot no contestó un mensaje* <!channel>\nLlegó a las %s y pasaron más de 5 minutos.\nMensaje: `%s`', interno.hora_ar(e.created_at), e.id)
  from public.wa_mensaje e
  where e.direccion = 'entrante'
    and e.vinculo_id is not null
    and e.created_at between now() - interval '2 hours' and now() - interval '5 minutes'
    and not exists (
      select 1 from public.wa_mensaje s
      where s.direccion = 'saliente' and s.telefono = e.telefono and s.created_at >= e.created_at
        -- Una respuesta que Meta rechazó no llegó: no cuenta como contestar.
        and s.estado is distinct from 'failed'
    )
  on conflict (tipo, referencia) do nothing;

  -- 2. Meta rechazó algo que mandamos. Sólo el código del error: el detalle puede citar el número.
  insert into interno.wa_alerta (tipo, referencia, texto)
  select 'saliente_fallido', s.wamid,
         format(E'🔴 *WhatsApp no entregó una respuesta del bot*\nSalió a las %s%s.\nMensaje: `%s`', interno.hora_ar(s.created_at),
                coalesce(' · error de Meta ' || substring(s.error::text from '"code"\s*:\s*"?([0-9]+)'), ''), s.id)
  from public.wa_mensaje s
  where s.direccion = 'saliente'
    and s.estado = 'failed'
    and coalesce(s.estado_at, s.created_at) > now() - interval '2 hours'
  on conflict (tipo, referencia) do nothing;

  -- 3. Silencio largo con números vinculados. Una alerta por episodio.
  insert into interno.wa_alerta (tipo, referencia, texto)
  select 'silencio', x.desde::text,
         format(E'🟠 *Hace 3 días que no entra ningún WhatsApp*\nEl último fue el %s. Puede ser que nadie haya escrito, o que Meta haya dejado de avisarnos.\nPara salir de la duda: mandale un «hola» al bot.',
                to_char(x.desde at time zone 'America/Argentina/Buenos_Aires', 'DD/MM "a las" HH24:MI'))
  from (
    select coalesce(
      (select max(created_at) from public.wa_mensaje where direccion = 'entrante'),
      (select min(vinculado_at) from public.wa_vinculo where activo)
    ) as desde
  ) x
  where exists (select 1 from public.wa_vinculo where activo)
    and x.desde < now() - interval '72 hours'
  on conflict (tipo, referencia) do nothing;

  -- Mandar a Slack lo que no salió todavía. Los textos viejos («El bot no contestó: …») llevan el nombre: no se mandan.
  for v_a in
    select id, tipo, texto from interno.wa_alerta
    where avisada_at is null and created_at > now() - interval '24 hours' and texto ~ '^(🔴|🟠)'
    order by id
  loop
    exit when not interno.avisar_slack(v_a.texto || case when v_a.tipo = 'silencio' then '' else E'\n\nPara resolverlo, contestá en este hilo mencionando a tu compu.' end);
    update interno.wa_alerta set avisada_at = now() where id = v_a.id;
    v_n := v_n + 1;
  end loop;
  return v_n;
end;
$$;

select cron.schedule('vigilancia', '* * * * *', $$select interno.vigilar()$$);
-- Un mes de historia alcanza para investigar.
select cron.schedule('vigilancia-limpieza', '17 6 * * *', $$delete from interno.app_error where created_at < now() - interval '30 days'$$);
