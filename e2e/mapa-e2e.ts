import { execSync } from 'node:child_process'

// Primero el mapa (Lau, 30/10): un campo de «E2E Pruebas» sin borde o con un
// potrero sin dibujar traba toda la app. Los tests dejan la empresa completa:
// al arrancar se borran los campos a medias de corridas viejas, y cada test que
// crea uno pendiente lo borra al terminar. Sólo Supabase local.

const EMPRESA = 'e2e00000-0000-4000-8000-0000000000e1'
const BASE = 'e2e00000-0000-4000-8000-0000000000c1'

function sql(q: string): string {
  return execSync(`docker exec -i supabase_db_cliente-risso-agro psql -U postgres -tAq`, { input: q }).toString()
}

/** El borde y el 1A del campo base: un cuadrado de ~1 km y su mitad oeste (como en supabase/seed.sql). */
export function completarCampoBase() {
  sql(`
    update public.campo set contorno = '[[-35.9,-59.2],[-35.9,-59.189],[-35.909,-59.189],[-35.909,-59.2]]'::jsonb
      where id = '${BASE}' and contorno is null;
    update public.potrero set poligono = '[[-35.9,-59.2],[-35.9,-59.1945],[-35.909,-59.1945],[-35.909,-59.2]]'::jsonb
      where campo_id = '${BASE}' and nombre = '1A' and poligono is null;
  `)
}

/**
 * Un segundo campo terminado (borde y su potrero dibujados), lejos del base. Con
 * un solo campo la app no pregunta «Campo» ni muestra «Todos tus campos», y los
 * tests de Hacienda y Campos los usan: antes dependían de sobrantes de corridas viejas.
 */
export function asegurarSegundoCampo() {
  sql(`
    insert into public.campo (id, empresa_id, nombre, contorno)
    values ('e2e00000-0000-4000-8000-0000000000c2', '${EMPRESA}', 'E2E Campo dos',
            '[[-35.95,-59.25],[-35.95,-59.239],[-35.959,-59.239],[-35.959,-59.25]]'::jsonb)
    on conflict (id) do nothing;
    insert into public.potrero (empresa_id, campo_id, nombre, poligono)
    select '${EMPRESA}', 'e2e00000-0000-4000-8000-0000000000c2', '2A',
           '[[-35.95,-59.25],[-35.95,-59.239],[-35.959,-59.239],[-35.959,-59.25]]'::jsonb
    where not exists (select 1 from public.potrero where campo_id = 'e2e00000-0000-4000-8000-0000000000c2');
  `)
}

/** Borra los campos de prueba que quedaron sin terminar (sus animales quedan sin potrero). */
export function borrarCamposPendientes() {
  // La plata no se va más en cascada con el campo (23/12): primero ella.
  sql(`
    create temp table pendientes as select c.id from public.campo c
    where c.empresa_id = '${EMPRESA}' and c.id <> '${BASE}'
      and (c.contorno is null or not exists (select 1 from public.potrero p where p.campo_id = c.id)
           or exists (select 1 from public.potrero p where p.campo_id = c.id and p.poligono is null));
    delete from public.movimiento_financiero where campo_id in (select id from pendientes);
    delete from public.campo where id in (select id from pendientes);
  `)
}

/** Borra un campo de prueba por su nombre exacto. */
export function borrarCampo(nombre: string) {
  const cuales = `empresa_id = '${EMPRESA}' and nombre = '${nombre.replace(/'/g, "''")}'`
  sql(`delete from public.movimiento_financiero where campo_id in (select id from public.campo where ${cuales}); delete from public.campo where ${cuales};`)
}

/**
 * Animales sin caravana en el 1A del campo base, para los tests que se la ponen
 * (planilla, ficha). Cada test se siembra los suyos: no dependen de que otro test
 * los haya dejado (con las corridas se agotaban y fallaban).
 */
export function sembrarSinCaravana(categoria: 'ternero' | 'toro', cuantos = 1) {
  sql(`
    insert into public.animal (empresa_id, categoria, estado, origen, potrero_id)
    select '${EMPRESA}', '${categoria}'::public.categoria_animal, 'activo', 'e2e', p.id
    from public.potrero p, generate_series(1, ${cuantos})
    where p.campo_id = '${BASE}' and p.nombre = '1A';
  `)
}

/**
 * Un rodeo para el celular en el potrero de «E2E Campo dos» (devuelve cómo se llama): un novillo con caravana, 60 toros que se
 * distinguen por cuándo nacieron y 300 sin nada que los distinga. Se borra con `limpiarRodeoCelular`.
 */
export function sembrarRodeoCelular(visual: string): string {
  asegurarSegundoCampo()
  limpiarRodeoCelular()
  sql(`
    with p as (select id from public.potrero where campo_id = 'e2e00000-0000-4000-8000-0000000000c2' order by nombre limit 1),
    n as (
      insert into public.animal (empresa_id, categoria, estado, origen, potrero_id)
      select '${EMPRESA}', 'novillo', 'activo', 'e2e-celular', id from p returning id
    ),
    t as (
      insert into public.animal (empresa_id, categoria, estado, origen, potrero_id, fecha_nacimiento)
      select '${EMPRESA}', 'toro', 'activo', 'e2e-celular', id, case when i <= 60 then date '2020-01-01' + i end
      from p, generate_series(1, 360) i
    )
    insert into public.caravana (empresa_id, animal_id, numero_visual) select '${EMPRESA}', id, '${visual}' from n;
  `)
  return sql(`select nombre from public.potrero where campo_id = 'e2e00000-0000-4000-8000-0000000000c2' order by nombre limit 1`).trim()
}

export function limpiarRodeoCelular() {
  // Primero sus salidas sin identificar: si no, quedarían restando del número sin animales posibles.
  sql(`
    create temp table mios as select id from public.animal where empresa_id = '${EMPRESA}' and origen = 'e2e-celular';
    delete from public.salida_pendiente where salida_id in (select salida_id from public.salida_candidato where animal_id in (select id from mios));
    delete from public.animal where id in (select id from mios);
  `)
}

/**
 * Se vende uno de dos novillos con caravana sin decir cuál, y devuelve uno de los posibles. (Los sin caravana
 * no sirven para esto: salen directo, no quedan «posibles».)
 */
export function venderUnNovilloSinDecirCual(): string {
  return sql(`
    with n as (
      insert into public.animal (empresa_id, categoria, estado, origen, potrero_id)
      select empresa_id, categoria, estado, origen, potrero_id from public.animal where empresa_id = '${EMPRESA}' and origen = 'e2e-celular' and categoria = 'novillo' limit 1
      returning id
    )
    insert into public.caravana (empresa_id, animal_id, numero_visual) select '${EMPRESA}', id, 'E2E-OTRO' from n;
    begin;
    select set_config('request.jwt.claims', '{"sub":"e2e00000-0000-4000-8000-000000000001","role":"authenticated"}', true) \\g /dev/null
    set local role authenticated;
    select public.salida_por_cantidad(p_empresa_id => '${EMPRESA}', p_potrero_id => (select potrero_id from public.animal where origen = 'e2e-celular' limit 1), p_items => '[{"categoria":"novillo","cantidad":1}]'::jsonb, p_motivo => 'venta') \\g /dev/null
    commit;
    select p.animal_id from public.v_posibles_salida p join public.animal a on a.id = p.animal_id where a.origen = 'e2e-celular' limit 1;
  `).trim()
}
