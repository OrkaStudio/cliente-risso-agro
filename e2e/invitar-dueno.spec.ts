import { execSync } from 'node:child_process'
import { test, expect } from '@playwright/test'
import { codigoDelLog, entrar, elegirContrasena } from './helpers'

/**
 * Invitar como dueño (Lau, 10/12: la hija de Grancar con la misma jerarquía que el padre, para toda la app).
 * El dueño elige «Dueño, como vos»; quien acepta entra como dueño: ve y carga todo, y nadie lo puede sacar.
 */
const sql = (q: string) => execSync(`docker exec -i supabase_db_cliente-risso-agro psql -U postgres -d postgres -tA`, { input: q }).toString().trim()

test('invitar a otro dueño: elige «Dueño, como vos», acepta y queda como dueño', async ({ page, browser }) => {
  const numero = `22417${String(Date.now()).slice(-5)}`
  await page.setViewportSize({ width: 1366, height: 900 })
  await entrar(page)
  await page.goto('/configuracion?tab=personas')
  await page.getByRole('button', { name: /Invitar a alguien/ }).click()
  const panel = page.getByRole('dialog')
  await panel.getByLabel('Nombre').fill('Hija Dueña')
  await panel.getByLabel('Celular con WhatsApp').fill(numero)
  await panel.getByRole('radio', { name: 'Otro dueño' }).click()
  await expect(panel.getByText('Lo mismo que vos: ve y carga todo, en la app y por WhatsApp, e invita gente.')).toBeVisible()
  await expect(panel.getByText('Un dueño no se puede sacar.')).toBeVisible()
  await page.screenshot({ path: 'test-results/fotos/invitar-dueno.png' })
  await panel.getByRole('button', { name: /^Invitar a Hija/ }).click()
  await expect(page.getByText(/Listo: invitaste a Hija/)).toBeVisible()
  const token = sql(`select token from public.invitacion where celular = '549${numero}' order by creada_at desc limit 1`)
  expect(sql(`select rol from public.invitacion where token = '${token}'`)).toBe('dueno')

  // Quien acepta, en otro navegador.
  const ctx = await browser.newContext({ baseURL: process.env.E2E_BASE_URL ?? 'http://localhost:5173', viewport: { width: 390, height: 844 } })
  const otra = await ctx.newPage()
  await otra.goto(`/invitacion/${token}`)
  await expect(otra.getByRole('heading', { name: /te sumó como dueño de/ })).toBeVisible()
  await expect(otra.getByText('Invitar gente y elegir qué ve cada uno')).toBeVisible()
  await otra.getByRole('button', { name: 'Entrar con mi celular' }).click()
  await otra.waitForURL('**/login/codigo')
  await otra.waitForTimeout(800)
  await otra.locator('#codigo').fill(codigoDelLog(`549${numero}`))
  await elegirContrasena(otra)
  await otra.waitForURL((u) => !u.pathname.startsWith('/login'))
  await expect(otra).not.toHaveURL(/\/onboarding/)
  expect(sql(`select m.rol || ':' || coalesce(m.niveles::text, 'null') from public.miembro_empresa m join auth.users u on u.id = m.user_id where u.phone = '549${numero}'`)).toBe('dueno:null')
  await ctx.close()

  // En Personas aparece como dueño, y no se puede tocar (nadie saca a un dueño).
  await page.goto('/configuracion?tab=personas')
  const fila = page.getByRole('listitem').filter({ hasText: 'Hija Dueña' }).first()
  await expect(fila.getByText('Dueño', { exact: true }).filter({ visible: true }).first()).toBeVisible()
  await page.screenshot({ path: 'test-results/fotos/personas-con-dueno.png', fullPage: true })

  // Limpieza: la persona de prueba sale de la cuenta (directo en la base: desde la app no se puede).
  sql(`delete from public.miembro_empresa where user_id = (select id from auth.users where phone = '549${numero}')`)
})
