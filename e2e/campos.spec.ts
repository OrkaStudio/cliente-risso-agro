import { test, expect } from '@playwright/test'
import { CELULAR_E2E, CODIGO_E2E, entrar } from './helpers'
import { borrarCampo } from './mapa-e2e'

// Los campos que crea un test se borran al terminar: uno a medias trabaría la app (primero el mapa).
const creados: string[] = []
test.afterEach(() => {
  for (const n of creados.splice(0)) borrarCampo(n)
})


test('campos: sumar un campo, y si todavía no está en el mapa, ubicarlo', async ({ page }) => {
  const campo = `E2E Campo ${Date.now()}`
  creados.push(campo)
  await entrar(page)

  await page.getByRole('link', { name: 'Campos', exact: true }).click()

  // Sumar un campo: la localidad sale del buscador (Open-Meteo), nunca texto suelto
  await page.getByRole('button', { name: '+ Sumar un campo' }).click()
  // El mismo alta que en el onboarding, en el panel lateral: las hectáreas son obligatorias.
  const alta = page.getByRole('dialog', { name: 'Sumar un campo' })
  await alta.getByLabel('Cómo se llama').fill(campo)
  await alta.getByRole('combobox', { name: 'Dónde está' }).fill('Chascomús')
  await page.getByRole('option', { name: /Chascom/ }).first().click()
  await alta.getByLabel('Cuántas hectáreas').fill('50')
  await alta.getByRole('button', { name: 'Guardar el campo' }).click()
  await expect(alta).toBeHidden()

  // Queda elegido y, como no tiene borde, Campos se vuelve el mapa para armarlo: sin salir de la web.
  await expect(page.getByRole('heading', { name: `Armemos ${campo} en el mapa` })).toBeVisible()
  await page.getByRole('button', { name: 'Empezar' }).click()
  // En Buenos Aires arranca por el número de partida de la boleta.
  await expect(page.getByRole('heading', { name: '¿Tenés a mano la boleta de ARBA?' })).toBeVisible()
  await expect(page).toHaveURL(/\/campos/)

  // Con otro campo terminado, el nuevo no traba la app (Lau, 07/12): queda «Falta el mapa» en la barra.
  await page.goto('/hacienda')
  await expect(page).toHaveURL(/\/hacienda$/)
  const barra = page.getByRole('radiogroup', { name: 'Qué campo estás viendo' })
  await expect(barra.getByRole('radio', { name: new RegExp(campo) })).toContainText('Falta el mapa')

  // Sumado por error y sin hacienda: desde su mapa se saca.
  await barra.getByRole('radio', { name: new RegExp(campo) }).click()
  await page.getByRole('link', { name: 'Campos', exact: true }).click()
  await page.getByRole('button', { name: 'Sumé este campo por error: sacarlo' }).click()
  await page.getByRole('button', { name: `Sí, sacar ${campo}` }).click()
  await expect(barra.getByRole('radio', { name: new RegExp(campo) })).toHaveCount(0)
})

test('el Modo Campo no se abre desde la compu: ni botón ni URL', async ({ page }) => {
  await entrar(page)
  await expect(page.getByRole('link', { name: /Modo Campo/ })).toHaveCount(0)

  await page.goto('/campo/recorrida')
  await expect(page.getByRole('button', { name: 'Salir' })).toBeVisible()
  await expect(page).not.toHaveURL(/\/campo(\/|$)/)
  await page.screenshot({ path: 'test-results/modo-campo-compu.png' })
})

test('en el celular el Modo Campo sigue abriendo', async ({ browser }) => {
  const context = await browser.newContext({ viewport: { width: 390, height: 844 } })
  const page = await context.newPage()
  await page.goto('/login')
  await page.getByLabel('Tu celular, el que tiene WhatsApp').fill(CELULAR_E2E)
  await page.getByRole('button', { name: 'Recibir el código' }).click()
  await page.waitForURL('**/login/codigo')
  await page.locator('#codigo').fill(CODIGO_E2E)
  await expect(page.getByRole('navigation', { name: 'Modo Campo' })).toBeVisible()
  await expect(page).toHaveURL(/\/campo$/)
  await page.screenshot({ path: 'test-results/modo-campo-celular.png' })
  await context.close()
})

test('el campo se elige en la barra: filtra donde estás y «Todos» es la vista general', async ({ page }) => {
  await entrar(page)
  const barra = page.getByRole('radiogroup', { name: 'Qué campo estás viendo' })
  await page.getByRole('link', { name: 'Hacienda', exact: true }).click()
  await barra.getByRole('radio', { name: /E2E Campo base \d+ cab/ }).click()
  // Te quedás en la pantalla; ella dice qué estás viendo y no deja elegir otro. El campo va en la dirección (TRA-02).
  await expect(page).toHaveURL(/\/hacienda\?campo=[0-9a-f-]{36}$/)
  await expect(barra.getByRole('radio', { name: /E2E Campo base \d+ cab/ })).toHaveAttribute('aria-checked', 'true')
  await expect(page.getByText('Estás viendo').locator('..')).toContainText('E2E Campo base')
  await expect(page.getByRole('radiogroup', { name: 'Qué campo estás viendo' })).toHaveCount(1)

  // Al recargar sigue en ese campo (auditoría del 7/12, TRA-02).
  await page.reload()
  await expect(barra.getByRole('radio', { name: /E2E Campo base \d+ cab/ })).toHaveAttribute('aria-checked', 'true')
  await expect(page.getByText('Estás viendo').locator('..')).toContainText('E2E Campo base')

  // Cambiar de sección lo lleva; «Todos» lo saca de la dirección.
  await page.getByRole('link', { name: 'Campos', exact: true }).click()
  await expect(page).toHaveURL(/\/campos\?campo=[0-9a-f-]{36}$/)
  await barra.getByRole('radio', { name: /^Todos tus campos/ }).click()
  await expect(page).toHaveURL(/\/campos$/)
  await expect(page.getByRole('heading', { name: /^Tus \d+ campos$/ })).toBeVisible()
  await expect(page.getByRole('group', { name: 'Mapa de todos tus campos' })).toBeVisible()
})
