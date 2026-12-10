import { execSync } from 'node:child_process'
import { test, expect } from '@playwright/test'
import { CELULAR_E2E, CODIGO_E2E, despejarGuia, entrar } from './helpers'

/**
 * Los avisos por WhatsApp (09/12): cada uno elige qué le llega y a qué hora, y queda guardado. Van dentro de
 * «Tu cuenta» (Lau, 10/12) y, por ahora, sólo para quienes están en el piloto (interno.aviso_piloto).
 */
const E2E = 'e2e00000-0000-4000-8000-000000000001'
// El celular abre su propio contexto: toma el mismo servidor que el resto (por defecto, el de siempre).
const BASE = process.env.E2E_BASE_URL ?? 'http://localhost:5173'
const piloto = (si: boolean) =>
  execSync(`docker exec supabase_db_cliente-risso-agro psql -U postgres -d postgres -tAc "${si ? `insert into interno.aviso_piloto(user_id) values('${E2E}') on conflict do nothing` : `delete from interno.aviso_piloto where user_id = '${E2E}'`}"`)

test('avisos: fuera del piloto no se ven; adentro, prender, apagar y la hora quedan guardados', async ({ page }) => {
  piloto(false)
  await entrar(page)
  await page.goto('/configuracion?tab=cuenta')
  await expect(page.getByRole('region', { name: 'Tu ficha' })).toBeVisible()
  await expect(page.getByText('Avisos por WhatsApp')).toHaveCount(0)
  // Ya no hay una pestaña aparte.
  await expect(page.getByRole('tab', { name: /Avisos/ })).toHaveCount(0)

  piloto(true)
  await page.reload()
  const pagos = page.getByRole('switch', { name: /^Pagos/ })
  await expect(pagos).toBeVisible()
  const antes = (await pagos.getAttribute('aria-checked')) === 'true'
  await pagos.click()
  await expect(pagos).toHaveAttribute('aria-checked', String(!antes))
  const hora = page.getByLabel('Los avisos del día te llegan a las')
  await hora.selectOption({ label: '8 de la mañana' })
  await expect(page.getByText('Te llegan a las 8 de la mañana')).toBeVisible()
  await page.reload()
  await expect(page.getByRole('switch', { name: /^Pagos/ })).toHaveAttribute('aria-checked', String(!antes))
  await expect(page.getByLabel('Los avisos del día te llegan a las')).toHaveValue('8')
  await page.screenshot({ path: 'test-results/fotos/avisos-compu.png', fullPage: true })
  // Deja todo como estaba: pagos y la hora de siempre.
  await page.getByRole('switch', { name: /^Pagos/ }).click()
  await page.getByLabel('Los avisos del día te llegan a las').selectOption({ label: '9 de la mañana' })
  await expect(page.getByText('Te llegan a las 9 de la mañana')).toBeVisible()
})

test('avisos en el celular, dentro de Tu cuenta', async ({ browser }) => {
  piloto(true)
  const ctx = await browser.newContext({ baseURL: BASE, viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true })
  const page = await ctx.newPage()
  await despejarGuia(page)
  await page.goto('/login')
  await page.getByLabel('Tu celular, el que tiene WhatsApp').fill(CELULAR_E2E)
  await page.getByRole('button', { name: 'Recibir el código' }).click()
  await page.waitForURL('**/login/codigo')
  await page.locator('#codigo').fill(CODIGO_E2E)
  await page.waitForURL(/\/campo/)
  await page.goto('/campo/configuracion?tab=cuenta')
  await expect(page.getByRole('switch', { name: /^Tareas/ })).toBeVisible()
  await expect(page.getByLabel('Los avisos del día te llegan a las')).toBeVisible()
  await page.screenshot({ path: 'test-results/fotos/avisos-celu.png', fullPage: true })
  await ctx.close()
})
