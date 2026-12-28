-- Confirmar el celular con un botón de WhatsApp (Fran, 22–24/12).
--
-- Se entra con celular y contraseña. Para probar que el celular es de quien lo escribió, a la cuenta nueva y al
-- invitado se les manda la plantilla `util_alta_cuenta_v1` («Activar mi cuenta»); quien ya tiene cuenta nos escribe
-- (28/12). Las dos cosas llegan firmadas por Meta desde ese número. Con eso, el bot manda al MISMO WhatsApp el link para elegir la contraseña:
-- quien pidió la confirmación desde otra pantalla nunca lo recibe.
--
-- La cuenta se crea recién al elegir la contraseña: un pedido que nadie contesta no deja nada en auth.users.
-- `interno` no está expuesto por la API; sólo escriben la función `confirmar-celular` y el bot, con la conexión directa.
-- Aditiva: una tabla nueva, nada de lo que existe cambia.

create table interno.confirmacion_celular (
  id uuid primary key default gen_random_uuid(),
  -- Como lo guarda Supabase Auth: sin «+».
  celular text not null check (celular ~ '^549\d{10}$'),
  motivo text not null check (motivo in ('alta', 'invitacion', 'recuperar')),
  -- Lo que escribió al crear la cuenta; se usa al elegir la contraseña.
  nombre text check (char_length(nombre) <= 60),
  apellido text check (char_length(apellido) <= 60),
  mail text check (char_length(mail) <= 200),
  legales text check (char_length(legales) <= 20),
  invitacion_token text,
  -- Para el tope de pedidos por conexión; la IP no se guarda.
  origen_hash text,
  creada_at timestamptz not null default now(),
  -- Hasta cuándo vale el botón.
  vence_at timestamptz not null default now() + interval '15 minutes',
  -- Salió el WhatsApp (si Meta falló, queda en null y no cuenta para los topes).
  enviada_at timestamptz,
  si_at timestamptz,
  no_at timestamptz,
  -- El link para elegir la contraseña: sólo su sha-256, un uso.
  clave_hash text unique,
  clave_vence_at timestamptz,
  usada_at timestamptz,
  -- Escribió la persona («Quiero volver a entrar a Troppero»): no gasta del tope de mensajes que iniciamos nosotros.
  por_mensaje boolean not null default false
);
create index confirmacion_celular_numero on interno.confirmacion_celular (celular, creada_at desc);
create index confirmacion_celular_creada on interno.confirmacion_celular (creada_at);

alter table interno.confirmacion_celular enable row level security;
revoke all on interno.confirmacion_celular from public, anon, authenticated, service_role;

comment on table interno.confirmacion_celular is
  'Pedidos para confirmar un celular con el botón de WhatsApp. Se borran a los 30 días.';
