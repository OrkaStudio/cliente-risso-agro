import { test, expect } from '@playwright/test'
import { entrar } from './helpers'

// Una dirección que no existe se dice dentro de la app, con el camino al Inicio (no «Algo salió mal»).
test('una página que no existe lleva al Inicio', async ({ page }) => {
  await entrar(page)
  await page.goto('/algo-que-no-existe')
  await expect(page.getByRole('heading', { name: 'No encontramos esta página' })).toBeVisible()
  await page.getByRole('button', { name: 'Ir al Inicio' }).click()
  await expect(page).toHaveURL(/\/$/)
})

// El celular no tiene Agenda propia (auditoría del 7/12, MOV-03): /campo/agenda lleva a lo que vence en Plata.
test('en el celular, /campo/agenda lleva a «Lo que viene» de Plata', async ({ page }) => {
  // Se entra en la compu, donde está «Salir», y después se pasa al tamaño del celular.
  await entrar(page)
  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto('/campo')
  await expect(page.getByRole('navigation', { name: 'Modo Campo' })).toBeVisible()
  await page.goto('/campo/agenda')
  await expect(page).toHaveURL(/\/campo\/plata#lo-que-viene$/)
  await expect(page.getByRole('heading', { name: 'No encontramos esta página' })).toHaveCount(0)
  // Con movimientos, la tarjeta queda a la vista, debajo del encabezado que flota.
  const viene = page.getByRole('heading', { name: 'Lo que viene' })
  if (await viene.count()) await expect(viene).toBeInViewport()
})
