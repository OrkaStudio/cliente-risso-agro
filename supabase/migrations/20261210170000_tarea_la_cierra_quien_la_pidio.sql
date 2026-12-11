-- Quien pidió una tarea también la puede cerrar (Lau, 10/12: «Fran le pide al bot que Juan vacune el 7B: Fran
-- también la puede marcar Listo»). Antes sólo la persona responsable o quien carga en Campos. El trigger
-- wa_piloto_integridad sigue cuidando las transiciones (no cambia).
drop policy if exists tarea_actualizar on public.campo_tarea;
create policy tarea_actualizar on public.campo_tarea for update to authenticated
  using (
    empresa_id in (select public.empresas_donde('campos', array['carga']))
    or ((responsable_id = (select auth.uid()) or created_by = (select auth.uid())) and empresa_id in (select public.auth_empresa_ids()))
  )
  with check (
    empresa_id in (select public.empresas_donde('campos', array['carga']))
    or ((responsable_id = (select auth.uid()) or created_by = (select auth.uid())) and empresa_id in (select public.auth_empresa_ids()))
  );
