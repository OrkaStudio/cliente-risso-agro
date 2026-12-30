import { execSync } from 'node:child_process'
import { test, expect } from '@playwright/test'
import { codigoDelLog, entrar, elegirContrasena } from './helpers'

/**
 * Salir de una cuenta y entrar con otra persona en el mismo navegador (Lau, 10/12): Campos de Grancar
 * decía «Todavía no hay campos» porque buscaba su campo entre los de la cuenta anterior, y podía
 * mostrar campos ajenos. Lo que la app tenía en memoria es de quien estaba: se olvida.
 */
const U = 'aa000000-0000-4000-8000-0000000000a1', E = 'aa000000-0000-4000-8000-0000000000e1', C = 'aa000000-0000-4000-8000-0000000000c1'
const psql = (sql: string) => execSync('docker exec -i supabase_db_cliente-risso-agro psql -U postgres -v ON_ERROR_STOP=1 -q', { input: sql })

test.beforeAll(() => {
  // Una cuenta como la de Grancar: un solo campo, sin mapa todavía, con su potrero cargado.
  psql(`delete from public.potrero where campo_id = '${C}'; delete from public.campo where id = '${C}';
    delete from public.miembro_empresa where user_id = '${U}'; delete from public.empresa where id = '${E}';
    delete from auth.identities where user_id = '${U}'; delete from auth.users where id = '${U}';
    insert into auth.users(id, instance_id, aud, role, phone, phone_confirmed_at, raw_user_meta_data, raw_app_meta_data, created_at, updated_at,
      confirmation_token, recovery_token, email_change_token_new, email_change, phone_change, phone_change_token, email_change_token_current, reauthentication_token)
      values ('${U}', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', '5492249990001', now(), '{"nombre":"Alfredo"}',
        '{"provider":"phone","providers":["phone"]}', now(), now(), '', '', '', '', '', '', '', '');
    insert into public.empresa(id, nombre, onboarding_completo_at) values ('${E}', 'Otra persona QA', now());
    insert into public.miembro_empresa(user_id, empresa_id, rol) values ('${U}', '${E}', 'dueno');
    insert into public.campo(id, empresa_id, nombre, provincia, lat, lon, hectareas, otras_partes) values ('${C}', '${E}', 'Malujaje', 'Buenos Aires', -36.01427, -59.09986, 458, '[]'::jsonb);
    insert into public.potrero(empresa_id, campo_id, nombre, hectareas, estado_ciclo) values ('${E}', '${C}', '1A', 458, 'descanso');`)
})

test('otra persona entra en el mismo navegador: ve sus campos, nunca los de la anterior', async ({ page }) => {
  await entrar(page)
  await page.goto('/campos')
  await expect(page.getByText('E2E Campo base').first()).toBeVisible()
  await page.getByRole('button', { name: /Salir/ }).last().click()
  await page.waitForURL('**/login')
  // Alfredo tiene una cuenta de antes, sin contraseña: entra por «Me olvidé la contraseña».
  await page.getByRole('button', { name: 'Me olvidé la contraseña' }).click()
  await page.waitForURL('**/login/recuperar')
  // El celular se pide con la misma etiqueta en las dos pantallas: esperar a la nueva.
  await expect(page.getByRole('button', { name: 'Recibir el código' })).toBeVisible()
  await page.getByLabel('Tu celular, el que tiene WhatsApp').fill('2249990001')
  await page.getByRole('button', { name: 'Recibir el código' }).click()
  await page.waitForURL('**/login/codigo')
  await page.waitForTimeout(1500)
  await page.locator('#codigo').fill(codigoDelLog('5492249990001'))
  await elegirContrasena(page)
  await page.waitForURL((u) => !u.pathname.startsWith('/login'))
  await page.getByRole('link', { name: /^Campos/ }).first().click()
  await expect(page.getByText(/Falta terminar Malujaje/)).toBeVisible()
  await expect(page.getByText('Todavía no hay campos')).toHaveCount(0)
  await expect(page.getByText('E2E Campo base')).toHaveCount(0)
})
