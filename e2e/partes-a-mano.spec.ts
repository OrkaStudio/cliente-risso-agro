import { test, expect, type Page } from '@playwright/test'
import { entrar, sesionDePrueba } from './helpers'
import { borrarCampo } from './mapa-e2e'

// Un campo de varias partes separadas fuera de Buenos Aires (La Cubana, Misiones, 10/12):
// sin catastro, la otra parte se dibuja a mano con «Sumar otra parte». Contra Supabase
// local, en Montecarlo.

const SUPABASE_LOCAL = 'http://127.0.0.1:54321'
const CLAVE = 'sb_publishable_ACJWlzQHlZjBrEguHvfOxg_3BJgxAaH'
const EMPRESA = 'e2e00000-0000-4000-8000-0000000000e1'
const LAT = -26.568
const LON = -54.758

const creados: string[] = []
test.afterEach(() => {
  for (const n of creados.splice(0)) borrarCampo(n)
})

/** Con CAPTURAS=<carpeta>, cada paso queda en una imagen para mirarlo. */
const captura = (page: Page, nombre: string) => process.env.CAPTURAS && page.screenshot({ path: `${process.env.CAPTURAS}/${nombre}${process.env.MOVIL ? '-celular' : '-compu'}.png` })

async function rest(token: string, ruta: string, metodo = 'GET', cuerpo?: unknown) {
  const r = await fetch(`${SUPABASE_LOCAL}/rest/v1/${ruta}`, {
    method: metodo,
    headers: { apikey: CLAVE, Authorization: `Bearer ${token}`, 'Content-Type': 'application/json', Prefer: 'return=representation' },
    body: cuerpo ? JSON.stringify(cuerpo) : undefined,
  })
  if (!r.ok) throw new Error(`${metodo} ${ruta}: ${await r.text()}`)
  return (await r.json()) as Record<string, unknown>[]
}

/** Un rectángulo en fracciones del mapa (0,0 = arriba a la izquierda), cerrado en el primer punto. */
async function dibujar(page: Page, x0: number, y0: number, x1: number, y1: number) {
  const caja = (await page.locator('.leaflet-container').first().boundingBox())!
  const en = async (fx: number, fy: number) => {
    await page.mouse.click(caja.x + caja.width * fx, caja.y + caja.height * fy)
    await page.waitForTimeout(150)
  }
  for (const [x, y] of [[x0, y0], [x1, y0], [x1, y1], [x0, y1], [x0, y0]] as const) await en(x, y)
}

async function abrir(page: Page, campoId: string) {
  await entrar(page)
  if (process.env.MOVIL) await page.setViewportSize({ width: 390, height: 844 })
  await page.goto(`/campos?campo=${campoId}`)
  // Al llegar, el asistente abre solo su ayuda: se cierra para que ningún clic caiga encima.
  await page.getByRole('dialog', { name: '¿En qué te ayudo?' }).waitFor({ timeout: 6000 }).then(() => page.keyboard.press('Escape')).catch(() => {})
}

test('fuera de Buenos Aires: se marca el borde, se suma otra parte a mano y se guarda', async ({ page }) => {
  const token = (await sesionDePrueba()).access_token as string
  const nombre = `E2E Partes ${Date.now()}`
  creados.push(nombre)
  const [campo] = await rest(token, 'campo', 'POST', { empresa_id: EMPRESA, nombre, tipo: 'propio', provincia: 'Misiones', localidad: 'Montecarlo', lat: LAT, lon: LON, hectareas: null })
  const campoId = campo!.id as string

  await abrir(page, campoId)
  await page.getByRole('button', { name: 'Empezar' }).click()
  // Sin catastro: se busca en el mapa y se marca a mano.
  await page.getByRole('button', { name: 'Marcar el borde' }).click()
  await page.waitForTimeout(600)
  await dibujar(page, 0.12, 0.12, 0.34, 0.38)
  await expect(page.getByRole('heading', { name: /mide unas \d+ ha/ })).toBeVisible()
  const sumar = page.getByRole('button', { name: 'Sumar otra parte' })
  await expect(sumar).toBeVisible()

  // La otra parte, separada, con los mismos controles de dibujo.
  await sumar.click()
  await expect(page.getByRole('heading', { name: 'Sumá otra parte' })).toBeVisible()
  await expect(page.getByText('Dibujá la otra parte del campo. Queda en el mismo campo aunque esté separada.')).toBeVisible()
  await dibujar(page, 0.12, 0.55, 0.3, 0.8)
  const lista = page.getByRole('list', { name: 'Partes de este campo' })
  await expect(lista.getByRole('listitem')).toHaveCount(2)
  await page.waitForTimeout(1000) // el encuadre de las dos partes
  // En el mapa, las dos con el mismo trazo y su nombre.
  await expect(page.locator('.leaflet-overlay-pane path[stroke="#b85c2e"]')).toHaveCount(2)
  await expect(page.locator('.tropero-etiqueta', { hasText: 'Parte 2' })).toBeVisible()
  // En el celular la tarjeta va debajo del mapa: se baja hasta la lista de partes.
  if (process.env.MOVIL) await lista.scrollIntoViewIfNeeded()
  await page.waitForTimeout(300)
  await captura(page, 'partes-1-dos-partes')

  // Las hectáreas suman las dos.
  const has = await lista.getByRole('listitem').allInnerTexts()
  const deCada = has.map((t) => Number(/· ([\d.,]+) ha/.exec(t)![1]!.replace(/\./g, '').replace(',', '.')))
  const titulo = await page.getByRole('heading', { name: /mide unas/ }).innerText()
  const total = Number(/unas ([\d.,]+) ha/.exec(titulo)![1]!.replace(/\./g, '').replace(',', '.'))
  expect(Math.abs(total - (deCada[0]! + deCada[1]!))).toBeLessThanOrEqual(1)

  // Entera adentro de una parte no suma nada: se avisa.
  await sumar.click()
  await page.waitForTimeout(300)
  // Adentro de la parte 1, medida en pantalla (el mapa se encuadró en las dos).
  const p1 = (await page.locator('.leaflet-overlay-pane path[stroke="#b85c2e"]').first().boundingBox())!
  for (const [x, y] of [[0.3, 0.3], [0.7, 0.3], [0.7, 0.7], [0.3, 0.7], [0.3, 0.3]] as const) {
    await page.mouse.click(p1.x + p1.width * x, p1.y + p1.height * y)
    await page.waitForTimeout(150)
  }
  await expect(page.getByText('Eso ya es parte del campo. Dibujá lo que falta: pegado al borde o afuera.')).toBeVisible()
  // Pegada a la parte 1 (se pisa con su borde): la agranda, no es otra parte (Lau, 14/12).
  const antes = total
  for (const [x, y] of [[0.8, 0.3], [1.25, 0.3], [1.25, 0.6], [0.8, 0.6], [0.8, 0.3]] as const) {
    await page.mouse.click(p1.x + p1.width * x, p1.y + p1.height * y)
    await page.waitForTimeout(150)
  }
  await expect(lista.getByRole('listitem')).toHaveCount(2)
  await expect.poll(async () => Number(/unas ([\d.,]+) ha/.exec(await page.getByRole('heading', { name: /mide unas/ }).innerText())![1]!.replace(/\./g, '').replace(',', '.'))).toBeGreaterThan(antes)
  await captura(page, 'partes-1b-pegada')
  await sumar.click()
  await page.waitForTimeout(300)
  // Una tercera, y se saca antes de guardar.
  // A la derecha de las dos (abajo a la izquierda está el zoom; en la compu, la tarjeta tapa la derecha).
  if (process.env.MOVIL) await dibujar(page, 0.8, 0.06, 0.92, 0.16)
  else await dibujar(page, 0.5, 0.06, 0.56, 0.16)
  await expect(lista.getByRole('listitem')).toHaveCount(3)
  await lista.getByRole('listitem').nth(2).getByRole('button', { name: /Sacar esta parte/ }).click()
  await expect(lista.getByRole('listitem')).toHaveCount(2)

  await page.getByRole('button', { name: 'Seguir con los potreros' }).click()
  await expect(page.getByText(/ha en 2 partes, todavía sin potreros/)).toBeVisible()

  // En la base: el borde principal en `contorno` y la otra en `otras_partes`.
  const [c] = await rest(token, `campo?id=eq.${campoId}&select=contorno,otras_partes,partidas`)
  // La parte 1 se agrandó con lo dibujado pegado: tiene más esquinas que el rectángulo.
  expect((c!.contorno as unknown[]).length).toBeGreaterThan(4)
  expect(c!.otras_partes as unknown[]).toHaveLength(1)
  expect((c!.otras_partes as unknown[][])[0]).toHaveLength(4)
  expect(c!.partidas).toBeNull()

  // «Es un solo potrero»: uno por parte.
  await page.getByRole('button', { name: 'No, es un solo potrero' }).click()
  await expect.poll(async () => (await rest(token, `potrero?campo_id=eq.${campoId}&select=nombre`)).length).toBe(2)

  // El campo guardado, en el mapa de Campos (en el celular, el del Modo Campo): las dos partes.
  await page.goto(process.env.MOVIL ? `/campo/campos/${campoId}` : `/campos?campo=${campoId}`)
  await page.getByRole('dialog', { name: '¿En qué te ayudo?' }).waitFor({ timeout: 4000 }).then(() => page.keyboard.press('Escape')).catch(() => {})
  await expect(page.locator('path[stroke="#fbfaf6"][stroke-width="2.5"]')).toHaveCount(2, { timeout: 15_000 })
  await page.waitForTimeout(1500)
  await captura(page, 'partes-3-guardado')
})

/**
 * Un campo hecho (borde con partida y su potrero) al que se le suma una parte dibujada
 * a mano y se guarda. Vuelve con el token y el id, parado en el paso que pide sus potreros.
 */
async function sumarParteAUnCampoHecho(page: Page, nombre: string, capturar = false) {
  const token = (await sesionDePrueba()).access_token as string
  creados.push(nombre)
  const cuadro: [number, number][] = [[LAT, LON], [LAT, LON + 0.006], [LAT - 0.006, LON + 0.006], [LAT - 0.006, LON]]
  const partidas = [{ partida: '000-000001', ha: 40 }]
  const [campo] = await rest(token, 'campo', 'POST', { empresa_id: EMPRESA, nombre, tipo: 'propio', provincia: 'Misiones', localidad: 'Montecarlo', lat: LAT, lon: LON, hectareas: 40, contorno: cuadro, partidas })
  const campoId = campo!.id as string
  await rest(token, 'potrero', 'POST', { empresa_id: EMPRESA, campo_id: campoId, nombre: '1', hectareas: 40, poligono: cuadro })

  await abrir(page, campoId)
  // Todo desde «Corregir el campo» (Lau, 14/12): las tres acciones del dibujo, a la vista.
  await page.getByRole('button', { name: 'Corregir el campo' }).click()
  const panel = page.getByRole('dialog', { name: 'Corregir el campo' })
  await expect(panel.getByRole('button', { name: 'Corregir el borde' })).toBeVisible()
  await page.waitForTimeout(800)
  if (capturar) await captura(page, 'partes-2-campo-hecho')
  await panel.getByRole('button', { name: 'Sumar otra parte' }).click()
  await expect(page.getByRole('heading', { name: 'Sumá otra parte' })).toBeVisible()
  // En Misiones no hay catastro: la otra parte sólo se dibuja.
  await expect(page.getByRole('button', { name: 'Buscarla por número de partida' })).toHaveCount(0)
  await page.waitForTimeout(1200) // el encuadre del campo
  // Se aleja un poco: el campo queda chico en el medio y la parte nueva va a un costado.
  await page.getByRole('button', { name: 'Zoom out' }).click()
  await page.waitForTimeout(500)
  await page.getByRole('button', { name: 'Zoom out' }).click()
  await page.waitForTimeout(800)
  await dibujar(page, 0.04, 0.06, 0.12, 0.16)
  const lista = page.getByRole('list', { name: 'Partes de este campo' })
  await expect(lista.getByRole('listitem')).toHaveCount(2)
  // La que vino con partida no se saca desde acá; la recién dibujada, sí.
  await expect(lista.getByRole('listitem').nth(0).getByRole('button')).toHaveCount(0)
  await expect(lista.getByRole('listitem').nth(1).getByRole('button', { name: /Sacar esta parte/ })).toBeVisible()
  await page.getByRole('button', { name: 'Guardar el borde' }).click()
  await expect(page.getByRole('heading', { name: 'La parte nueva no tiene potreros' })).toBeVisible()

  const [c] = await rest(token, `campo?id=eq.${campoId}&select=contorno,otras_partes,partidas`)
  expect(c!.contorno).toEqual(cuadro)
  expect(c!.otras_partes as unknown[]).toHaveLength(1)
  expect(c!.partidas).toEqual(partidas)

  // La parte nueva no tiene potreros: se piden, y el campo no figura terminado.
  await expect(page.getByRole('radio', { name: new RegExp(nombre) })).toContainText('Falta el mapa')
  return { token, campoId }
}

test('a un campo hecho se le suma otra parte, sin pisar sus partidas, y se dibujan sus potreros', async ({ page }) => {
  const nombre = `E2E Parte nueva ${Date.now()}`
  const { token, campoId } = await sumarParteAUnCampoHecho(page, nombre, true)
  await page.waitForTimeout(1200) // el encuadre de la parte
  await captura(page, 'partes-4-parte-sin-potreros')

  await page.getByRole('button', { name: 'Dibujar sus potreros' }).click()
  await page.waitForTimeout(1200)
  // La parte nueva es la que quedó grande en el medio: el potrero, adentro.
  const cajas = await page.locator('.leaflet-overlay-pane path[stroke="#b85c2e"]').evaluateAll((els) => els.map((e) => e.getBoundingClientRect().toJSON() as DOMRect))
  const parte = cajas.reduce((a, b) => (b.width * b.height > a.width * a.height ? b : a))
  for (const [x, y] of [[0.3, 0.3], [0.7, 0.3], [0.7, 0.7], [0.3, 0.7], [0.3, 0.3]] as const) {
    await page.mouse.click(parte.x + parte.width * x, parte.y + parte.height * y)
    await page.waitForTimeout(150)
  }
  await page.getByRole('button', { name: /^Guardar el / }).click()
  await expect(page.getByRole('heading', { name: /ya está$/ })).toBeVisible()
  await expect.poll(async () => (await rest(token, `potrero?campo_id=eq.${campoId}&select=nombre`)).length).toBe(2)
  await expect(page.getByRole('radio', { name: new RegExp(nombre) })).not.toContainText('Falta el mapa')
})

test('la parte nueva es un solo potrero', async ({ page }) => {
  const nombre = `E2E Parte sola ${Date.now()}`
  const { token, campoId } = await sumarParteAUnCampoHecho(page, nombre)
  await page.getByRole('button', { name: 'Es un solo potrero' }).click()
  await expect(page.getByRole('heading', { name: /ya está$/ })).toBeVisible()
  await page.waitForTimeout(1000)
  await captura(page, 'partes-5-un-solo-potrero')
  const ps = await rest(token, `potrero?campo_id=eq.${campoId}&select=nombre,poligono`)
  expect(ps).toHaveLength(2)
  expect(ps.every((p) => Array.isArray(p.poligono))).toBe(true)
  await expect(page.getByRole('radio', { name: new RegExp(nombre) })).not.toContainText('Falta el mapa')
})
