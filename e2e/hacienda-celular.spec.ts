import { test, expect, type Page } from '@playwright/test'
import { codigoDelLog, despejarGuia, elegirContrasena, invitarComoDueno, llenarEntrar } from './helpers'
import { limpiarRodeoCelular, sembrarRodeoCelular, venderUnNovilloSinDecirCual } from './mapa-e2e'

// Hacienda en el celular (24/12): se llega a la ficha de cualquier animal, con o sin caravana, se le anota y
// se corrige ahí mismo, y al volver la lista está como estaba. Cada corrida siembra sus animales y los borra.
test.use({ viewport: { width: 390, height: 844 }, hasTouch: true })
test.setTimeout(120_000)

let visual: string
let potreroSembrado: string
test.beforeEach(() => {
  visual = `77${String(Date.now()).slice(-6)}`
  potreroSembrado = sembrarRodeoCelular(visual)
})
test.afterEach(() => limpiarRodeoCelular())

const barra = (page: Page) => page.getByRole('navigation', { name: 'Modo Campo' })
const lista = (page: Page) => page.locator('section[aria-labelledby="hacienda-lista"]')
const caja = (page: Page) => page.locator('main > div').first()
const scroll = (page: Page) => caja(page).evaluate((e) => e.scrollTop)

async function entrarAlCelular(page: Page) {
  await despejarGuia(page)
  await llenarEntrar(page)
  await expect(barra(page)).toBeVisible()
}
/** Hacienda → el potrero → sus toros: todos sin caravana. */
async function verLosToros(page: Page) {
  await barra(page).getByRole('link', { name: 'Hacienda' }).click()
  await lista(page).getByRole('button', { name: new RegExp(`^${potreroSembrado}`) }).click()
  await lista(page).getByRole('button', { name: /^Toros/ }).click()
}

test('con caravana: ficha, anotar un peso, corregir la raza, y volver a la misma lista', async ({ page }) => {
  await entrarAlCelular(page)
  await barra(page).getByRole('link', { name: 'Hacienda' }).click()
  await page.getByLabel('Buscá una caravana').fill(visual)
  await lista(page).getByRole('button', { name: new RegExp(visual) }).click()
  await expect(page).toHaveURL(/\/campo\/hacienda\/[0-9a-f-]{36}$/)
  await expect(page.getByRole('img', { name: new RegExp(`^Caravana ${visual}`) })).toBeVisible()

  await page.getByRole('button', { name: 'Anotarle algo' }).click()
  const anotar = page.getByRole('dialog', { name: /Qué le pasó/ })
  await anotar.getByRole('radio', { name: 'Pesada' }).click()
  await anotar.getByLabel('Cuánto pesó').fill('412')
  await anotar.getByRole('button', { name: 'Anotar la pesada' }).click()
  await expect(anotar).toBeHidden()
  await expect(page.getByRole('region', { name: 'Su historia' })).toContainText('412 kg')

  await page.getByRole('button', { name: 'Corregir datos' }).click()
  const corregir = page.getByRole('dialog', { name: 'Corregir datos' })
  await corregir.getByLabel('Raza').fill('Hereford')
  await corregir.getByRole('button', { name: 'Guardar 1 cambio' }).click()
  await expect(corregir).toBeHidden()
  await expect(page.getByRole('region', { name: 'Su historia' })).toContainText('Raza: sin dato → Hereford')

  await page.getByRole('button', { name: 'Hacienda', exact: true }).click()
  await expect(page.getByLabel('Buscá una caravana')).toHaveValue(visual)
  await expect(lista(page).getByRole('button', { name: new RegExp(visual) })).toBeVisible()
})

test('sin caravana: el grupo se abre de a tandas, los iguales van juntos, y se le pone la caravana', async ({ page }) => {
  await entrarAlCelular(page)
  await verLosToros(page)
  const grupo = lista(page).getByRole('button', { name: /toros sin caravana/ })
  await expect(grupo).toHaveAttribute('aria-expanded', 'false')
  await grupo.click()

  // 60 se distinguen por cuándo nacieron: se ven 20, y de a 20 más. No hay ningún número que parezca una caravana.
  const renglones = grupo.locator('xpath=..').getByRole('listitem')
  await expect(renglones).toHaveCount(20)
  await grupo.locator('xpath=..').getByRole('button', { name: 'Ver 20 más' }).click()
  await expect(renglones).toHaveCount(40)

  // Volver deja la misma lista, el grupo abierto y el mismo lugar.
  const treinta = renglones.nth(30)
  await treinta.scrollIntoViewIfNeeded()
  const antes = await scroll(page)
  expect(antes).toBeGreaterThan(500)
  await treinta.getByRole('button').click()
  await expect(page.getByRole('button', { name: 'Ponerle caravana' })).toBeVisible()
  await page.getByRole('button', { name: 'Hacienda', exact: true }).click()
  await expect(renglones).toHaveCount(40)
  await expect.poll(() => scroll(page)).toBe(antes)

  // Los que no tienen nada van en un renglón al final; desde la ficha se pasa de uno a otro.
  await grupo.locator('xpath=..').getByRole('button', { name: 'Ver 20 más' }).click()
  await grupo.locator('xpath=..').getByRole('button', { name: /^Ver \d+ más/ }).click()
  await renglones.filter({ hasText: '300 iguales' }).getByRole('button').click()
  await expect(page.getByText('Es uno de 300 iguales')).toBeVisible()
  const primera = page.url()
  await page.getByRole('button', { name: 'Ver otro' }).click()
  await expect(page).not.toHaveURL(primera)
  await expect(page.getByRole('heading', { name: 'Toro', level: 1 })).toBeVisible()

  const nueva = `88${String(Date.now()).slice(-6)}`
  await page.getByRole('button', { name: 'Ponerle caravana' }).click()
  const corregir = page.getByRole('dialog', { name: 'Corregir datos' })
  await corregir.getByLabel('Visible').fill(nueva)
  await corregir.getByRole('button', { name: 'Guardar 1 cambio' }).click()
  await expect(corregir).toBeHidden()
  await expect(page.getByRole('img', { name: `Caravana ${nueva}` })).toBeVisible()

  // Un solo «atrás» vuelve a la lista (pasar de uno a otro no la aleja), ya con el suyo de a uno.
  await page.getByRole('button', { name: 'Hacienda', exact: true }).click()
  await expect(lista(page).getByRole('button', { name: new RegExp(nueva) })).toBeVisible()
  await expect(renglones.filter({ hasText: '299 iguales' })).toHaveCount(1)
})

test('desde un potrero de Campos se llega a sus animales, y dar de baja lo dice', async ({ page }) => {
  await entrarAlCelular(page)
  await barra(page).getByRole('link', { name: 'Campos' }).click()
  const potrero = page.locator('section[aria-labelledby="potrero-titulo"]')
  await page.goto('/campo/campos/e2e00000-0000-4000-8000-0000000000c2')
  // La etiqueta está sobre el dibujo del potrero, que es el que recibe el toque.
  await page.locator('.leaflet-tooltip', { hasText: potreroSembrado }).first().click({ force: true })
  await potrero.getByRole('button', { name: /^Ver los \d+ animales/ }).click()
  await expect(lista(page).getByRole('button', { name: `Sacar «${potreroSembrado}, E2E Campo dos»` })).toBeVisible()
  await lista(page).getByRole('button', { name: new RegExp(visual) }).click()
  await page.getByRole('button', { name: 'Dar de baja' }).click()
  const baja = page.getByRole('dialog', { name: /^Sale el/ })
  await baja.getByRole('radio', { name: 'Murió' }).click()
  await baja.getByRole('button', { name: 'Anotar que murió' }).click()
  await expect(baja).toBeHidden()
  await expect(page.getByText(`Murió en el ${potreroSembrado} de E2E Campo dos`)).toBeVisible()
  await expect(page.getByRole('button', { name: 'Anotarle algo' })).toHaveCount(0)
})

test('una salida sin identificar: la ficha pregunta si fue éste, y queda vendido', async ({ page }) => {
  const id = venderUnNovilloSinDecirCual()
  expect(id).toMatch(/^[0-9a-f-]{36}$/)
  await entrarAlCelular(page)
  await page.goto(`/campo/hacienda/${id}`)
  const pregunta = page.getByRole('region', { name: '¿Fue ésta?' })
  await expect(pregunta).toContainText('se vendió 1 novillo')
  await pregunta.getByRole('button', { name: 'Sí, fue ésta' }).click()
  await expect(pregunta).toHaveCount(0)
  await expect(page.getByText('Vendido', { exact: true })).toBeVisible()
})

test('sin señal: lo dice, no se guarda, y con señal se guarda una sola vez', async ({ page, context }) => {
  await entrarAlCelular(page)
  await barra(page).getByRole('link', { name: 'Hacienda' }).click()
  await page.getByLabel('Buscá una caravana').fill(visual)
  await lista(page).getByRole('button', { name: new RegExp(visual) }).click()
  await expect(page.getByRole('region', { name: 'Su historia' })).toContainText('Entró al rodeo')
  await page.getByRole('button', { name: 'Anotarle algo' }).click()
  const anotar = page.getByRole('dialog', { name: /Qué le pasó/ })
  await anotar.getByRole('radio', { name: 'Pesada' }).click()
  await anotar.getByLabel('Cuánto pesó').fill('333')
  await context.setOffline(true)
  await expect(anotar.getByText(/Sin señal: esto todavía no se guarda/)).toBeVisible()
  await anotar.getByRole('button', { name: 'Anotar la pesada' }).click()
  await expect(anotar.getByRole('button', { name: 'Probar de nuevo' })).toBeVisible()
  await expect(anotar.getByLabel('Cuánto pesó')).toHaveValue('333')
  await context.setOffline(false)
  // Volvió la señal: nada se mandó solo.
  await page.waitForTimeout(1500)
  await expect(page.getByText('333 kg')).toHaveCount(0)
  await anotar.getByRole('button', { name: 'Probar de nuevo' }).click()
  await expect(anotar).toBeHidden()
  await expect(page.getByRole('region', { name: 'Su historia' }).getByText('333 kg')).toHaveCount(1)
})

test('quien sólo ve la Hacienda llega a la ficha y no tiene nada para tocar', async ({ page }) => {
  const numero = `22417${String(Date.now()).slice(-5)}`
  const token = await invitarComoDueno(numero, 'Vera Mirada', 'encargado', { hacienda: 've', campos: 'no', plata: 'no' })
  await despejarGuia(page)
  await page.goto(`/invitacion/${token}`)
  await page.getByRole('button', { name: 'Entrar con mi celular' }).click()
  await page.waitForURL('**/login/codigo')
  await page.waitForTimeout(800)
  await page.locator('#codigo').fill(codigoDelLog(`549${numero}`))
  await elegirContrasena(page)
  await expect(barra(page)).toBeVisible()
  await verLosToros(page)
  await lista(page).getByRole('button', { name: /toros sin caravana/ }).click()
  await lista(page).getByRole('listitem').getByRole('listitem').first().getByRole('button').click()
  await expect(page.getByRole('heading', { name: 'Toro', level: 1 })).toBeVisible()
  await expect(page.getByRole('region', { name: 'Su historia' })).toBeVisible()
  for (const accion of ['Anotarle algo', 'Corregir datos', 'Dar de baja', 'Ponerle caravana', 'Cargar raza', 'Elegir el potrero', 'Sí, fue ésta', 'Sigue en el campo'])
    await expect(page.getByRole('button', { name: accion })).toHaveCount(0)
})
