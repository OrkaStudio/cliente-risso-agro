-- Una cuenta pausada no se puede cargar (COB-02, TRO-95; Lau, 14/12).
--
-- Si terminó la prueba sin suscribirse, o no se pagó, la cuenta se pausa
-- (estado_de_cuenta = 'pausada', COB-01). La app le habla directo a la base,
-- así que el bloqueo vive acá y no sólo en la pantalla (COB-03).
--
-- Cómo: un trigger BEFORE en cada tabla de la cuenta que frena el alta, el
-- cambio y el borrado cuando quien escribe es una persona (hay auth.uid()) y la
-- cuenta está pausada. Vale también dentro de las funciones de Hacienda y de
-- cualquier RPC, sean SECURITY INVOKER o DEFINER, porque mira el usuario del
-- pedido y no el rol. Leer se sigue pudiendo (pantalla de bloqueo y copia de
-- los datos).
--
-- Quedan afuera, a propósito:
--   · suscripcion, baja: para pagar, darse de baja o deshacerla.
--   · miembro_empresa, acceso_quitado: entrar por una invitación, sacar a
--     alguien, marcar un aviso visto.
--   · aviso_preferencia: preferencias de la persona.
--   · wa_*: las escribe el bot con el rol de servicio (sin usuario); el bot
--     pregunta el estado a mano (COB-04).
--
-- El mensaje va con código P0001, así la app lo muestra tal cual en el botón
-- (src/lib/error-de-base.ts).

create or replace function interno.exigir_cuenta_habilitada()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_empresa uuid;
begin
  -- Procesos internos, bot y correcciones a mano: sin usuario, no se frena.
  if auth.uid() is null then
    return coalesce(new, old);
  end if;

  v_empresa := case when tg_op = 'DELETE' then old.empresa_id else new.empresa_id end;

  if v_empresa is not null and interno.estado_de_cuenta(v_empresa) = 'pausada' then
    raise exception 'La cuenta está pausada. Para seguir cargando, renová el plan en Configuración → Plan.'
      using errcode = 'P0001', hint = 'cuenta_pausada';
  end if;

  -- Un cambio que mueve la fila a otra cuenta también tiene que poder escribir en la de origen.
  if tg_op = 'UPDATE' and old.empresa_id is distinct from new.empresa_id
     and old.empresa_id is not null and interno.estado_de_cuenta(old.empresa_id) = 'pausada' then
    raise exception 'La cuenta está pausada. Para seguir cargando, renová el plan en Configuración → Plan.'
      using errcode = 'P0001', hint = 'cuenta_pausada';
  end if;

  return coalesce(new, old);
end;
$$;

revoke all on function interno.exigir_cuenta_habilitada() from public, anon, authenticated;

do $$
declare t text;
begin
  foreach t in array array[
    'animal', 'campo', 'campo_incidencia', 'campo_tarea', 'captura', 'caravana',
    'categoria_movimiento', 'cotizacion_gordo', 'establecimiento', 'evento',
    'evento_producto', 'infraestructura', 'invitacion', 'labor_potrero', 'lluvia',
    'lote', 'lote_potrero', 'marca_senal', 'movimiento_financiero',
    'movimiento_iva_linea', 'observacion_potrero', 'operacion_campo', 'potrero',
    'recorrida', 'salida_candidato', 'salida_pendiente'
  ] loop
    execute format(
      'create trigger cuenta_pausada_no_escribe before insert or update or delete on public.%I '
      'for each row execute function interno.exigir_cuenta_habilitada();', t);
  end loop;
end $$;
