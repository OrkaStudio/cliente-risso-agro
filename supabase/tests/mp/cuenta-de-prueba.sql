-- La cuenta local para probar pagos: celular 2240 00-0009, contraseña Campo-2026. Sólo la base local.
do $$
declare u uuid := '9a905000-0000-4000-8000-000000000009'; e uuid := '9a905000-0000-4000-8000-0000000000e9'; c uuid := '9a905000-0000-4000-8000-0000000000c9'; v uuid;
begin
  -- Otra prueba puede haber dejado el número sin contraseña: siempre se entra con ésta.
  update auth.users set encrypted_password = extensions.crypt('Campo-2026', extensions.gen_salt('bf')),
    raw_user_meta_data = coalesce(raw_user_meta_data, '{}') || '{"contrasena_elegida_at":"2026-12-22T00:00:00Z"}' where phone = '5492240000009';
  if exists (select 1 from public.miembro_empresa m join auth.users x on x.id = m.user_id where m.empresa_id = e and x.phone = '5492240000009') then return; end if;
  -- Las pruebas de navegador borran a la persona y dejan la cuenta sin dueño: se arma de nuevo.
  delete from public.empresa where id = e;
  -- El número puede existir de otra prueba: se le suma la empresa y nada más.
  select id into v from auth.users where phone = '5492240000009';
  if v is not null then u := v; else
  insert into auth.users (instance_id, id, aud, role, phone, phone_confirmed_at, encrypted_password, raw_app_meta_data, raw_user_meta_data, created_at, updated_at,
    confirmation_token, recovery_token, email_change_token_new, email_change, email_change_token_current, phone_change, phone_change_token, reauthentication_token)
  values ('00000000-0000-0000-0000-000000000000', u, 'authenticated', 'authenticated', '5492240000009', now(), extensions.crypt('Campo-2026', extensions.gen_salt('bf')), '{"provider":"phone","providers":["phone"]}',
    '{"nombre":"Prueba","apellido":"Pagos","celular":"+5492240000009","contrasena_elegida_at":"2026-12-22T00:00:00Z"}', now(), now(), '', '', '', '', '', '', '', '');
  insert into auth.identities (id, user_id, provider_id, provider, identity_data, created_at, updated_at, last_sign_in_at)
  values (gen_random_uuid(), u, u::text, 'phone', jsonb_build_object('sub', u, 'phone', '5492240000009'), now(), now(), now());
  end if;
  insert into public.empresa (id, nombre, onboarding_completo_at, mapa_completo_at) values (e, 'Prueba de pagos', now(), now());
  insert into public.miembro_empresa (user_id, empresa_id, rol) values (u, e, 'dueno');
  insert into public.campo (id, empresa_id, nombre, contorno) values (c, e, 'Campo de prueba', '[[-35.9,-59.2],[-35.9,-59.189],[-35.909,-59.189],[-35.909,-59.2]]'::jsonb);
  insert into public.potrero (empresa_id, campo_id, nombre, poligono) values (e, c, '1A', '[[-35.9,-59.2],[-35.9,-59.1945],[-35.909,-59.1945],[-35.909,-59.2]]'::jsonb);
  update public.suscripcion set prueba_hasta = now() + interval '20 days', exenta = false where empresa_id = e;
end $$;
