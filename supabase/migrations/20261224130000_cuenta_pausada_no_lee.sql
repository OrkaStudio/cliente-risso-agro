-- Con la cuenta en pausa «no se puede ver ni cargar» (términos). Cargar ya lo frenaba la base; ver,
-- sólo la pantalla: por fuera de la app se seguía leyendo todo (TASK-083, 24/12).
--
-- Quedan a la vista la cuenta, los campos y los potreros (nombre y forma): la app los necesita para
-- saber que la cuenta no es nueva. La hacienda, la plata y el resto, no. No se borra nada.

create or replace function public.empresas_sin_pausa()
returns setof uuid language sql stable security definer set search_path = ''
as $$
  select m.empresa_id from public.miembro_empresa m
  where m.user_id = auth.uid() and interno.estado_de_cuenta(m.empresa_id) <> 'pausada'
$$;
revoke all on function public.empresas_sin_pausa() from public, anon;
grant execute on function public.empresas_sin_pausa() to authenticated;

-- Al no ver las filas, un cambio o un borrado no encontraría nada y diría que salió bien: lo que el
-- celular tenía sin subir se perdería. Se frena antes, con el mismo mensaje que al cargar.
create or replace function interno.exigir_cuenta_para_cambiar()
returns trigger language plpgsql security definer set search_path = ''
as $$
begin
  if auth.uid() is not null
     and exists (select 1 from public.auth_empresa_ids())
     and not exists (select 1 from public.auth_empresa_ids() e where interno.estado_de_cuenta(e) <> 'pausada') then
    raise exception 'La cuenta está pausada. Para seguir cargando, renová el plan en Configuración → Plan.'
      using errcode = 'P0001', hint = 'cuenta_pausada';
  end if;
  return null;
end;
$$;
revoke all on function interno.exigir_cuenta_para_cambiar() from public, anon, authenticated;

do $$
declare t text;
begin
  foreach t in array array[
    'animal', 'campo_eliminado_registro', 'campo_incidencia', 'campo_tarea', 'captura', 'caravana', 'evento',
    'evento_producto', 'infraestructura', 'labor_potrero', 'lluvia', 'lote', 'lote_potrero', 'marca_senal',
    'movimiento_financiero', 'movimiento_iva_linea', 'observacion_potrero', 'operacion_campo',
    'recorrida', 'salida_candidato', 'salida_pendiente'
  ] loop
    execute format('create policy cuenta_pausada_no_lee on public.%I as restrictive for select to authenticated '
      'using (empresa_id in (select public.empresas_sin_pausa()))', t);
    execute format('create trigger cuenta_pausada_no_cambia before update or delete on public.%I '
      'for each statement execute function interno.exigir_cuenta_para_cambiar()', t);
  end loop;
end $$;

-- Las fotos de los comprobantes de gastos, igual.
create policy cuenta_pausada_no_lee_comprobantes on storage.objects as restrictive for select to authenticated
  using (bucket_id <> 'comprobantes' or (storage.foldername(name))[1] in (select public.empresas_sin_pausa()::text));
