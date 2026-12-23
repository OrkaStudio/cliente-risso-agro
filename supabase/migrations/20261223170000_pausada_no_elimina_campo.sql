-- «Eliminar un campo» trajo una tabla nueva: con la cuenta pausada tampoco se escribe ahí (TASK-083).
create or replace trigger cuenta_pausada_no_escribe before insert or update or delete on public.campo_eliminado_registro
  for each row execute function interno.exigir_cuenta_habilitada();
