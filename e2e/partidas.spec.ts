import { test, expect, type Page } from '@playwright/test'
import { entrar, sesionDePrueba } from './helpers'
import { borrarCampo } from './mapa-e2e'

// Un campo con varias partidas (Grancar, 07/12). Contra Supabase local y el
// catastro real de ARBA (Las Flores, partido 058): las partidas 000449 y 006580
// tienen un camino de 15 m en el medio; la 005326 queda a 26 m de la 006580 y a
// 165 m de la 000449.

const SUPABASE_LOCAL = 'http://127.0.0.1:54321'
const CLAVE = 'sb_publishable_ACJWlzQHlZjBrEguHvfOxg_3BJgxAaH'
const EMPRESA = 'e2e00000-0000-4000-8000-0000000000e1'

const creados: string[] = []
test.afterEach(() => {
  for (const n of creados.splice(0)) borrarCampo(n)
})

const captura = (page: Page, nombre: string) => process.env.CAPTURAS && page.screenshot({ path: `${process.env.CAPTURAS}/${nombre}.png` })

async function campoSinBorde(hectareas: number) {
  const token = (await sesionDePrueba()).access_token as string
  const nombre = `E2E Partidas ${Date.now()}`
  creados.push(nombre)
  const r = await fetch(`${SUPABASE_LOCAL}/rest/v1/campo`, {
    method: 'POST',
    headers: { apikey: CLAVE, Authorization: `Bearer ${token}`, 'Content-Type': 'application/json', Prefer: 'return=representation' },
    body: JSON.stringify({ empresa_id: EMPRESA, nombre, tipo: 'propio', provincia: 'Buenos Aires', localidad: 'Las Flores', lat: -36.055, lon: -59.097, hectareas }),
  })
  if (!r.ok) throw new Error(await r.text())
  const [campo] = (await r.json()) as { id: string }[]
  return campo!.id
}

async function traer(page: Page, partida: string, partido = '058') {
  await page.getByLabel('Partido').fill(partido)
  await page.getByLabel('Partida', { exact: true }).fill(partida)
  await page.getByRole('button', { name: 'Traer mi campo' }).click()
  await expect(page.getByRole('heading', { name: '¿Es tu campo?' })).toBeVisible({ timeout: 20_000 })
}

async function abrir(page: Page, campoId: string) {
  await entrar(page)
  if (process.env.MOVIL) await page.setViewportSize({ width: 390, height: 844 })
  await page.goto(`/campos?campo=${campoId}`)
  await page.getByRole('dialog', { name: '¿En qué te ayudo?' }).waitFor({ timeout: 5000 }).then(() => page.keyboard.press('Escape')).catch(() => {})
  await page.getByRole('button', { name: 'Empezar' }).click()
  await page.getByRole('button', { name: /Sí, la tengo/ }).click()
}

test('varias partidas con un camino en el medio: un solo campo', async ({ page }) => {
  const campoId = await campoSinBorde(32)
  await abrir(page, campoId)
  await traer(page, '000449')
  await page.waitForTimeout(600)
  await captura(page, '1-una-partida')
  // En el celular la tarjeta no entra entera: lo dice «Más abajo», que baja hasta lo que falta.
  if (process.env.MOVIL) {
    await expect(page.getByRole('button', { name: 'Más abajo' })).toBeVisible()
    await page.getByRole('button', { name: 'Más abajo' }).click()
    await expect(page.getByRole('button', { name: 'Más abajo' })).toHaveCount(0)
  }

  await page.getByRole('button', { name: 'Sumar partida' }).click()
  await expect(page.getByRole('heading', { name: 'La otra partida' })).toBeVisible()
  await traer(page, '006580')
  const lista = page.getByRole('list', { name: 'Partidas de este campo' })
  await expect(lista.getByRole('listitem')).toHaveCount(2)
  await expect(page.getByText('El borde cruza el camino que las separa.')).toBeVisible()
  await page.waitForTimeout(800)
  await captura(page, '2-dos-partidas')

  // La misma partida otra vez no se suma.
  await page.getByRole('button', { name: 'Sumar partida' }).click()
  await page.getByLabel('Partido').fill('058')
  await page.getByLabel('Partida', { exact: true }).fill('006580')
  await page.getByRole('button', { name: 'Traer mi campo' }).click()
  await expect(page.getByText('La partida 058-006580 ya está sumada')).toBeVisible({ timeout: 20_000 })

  // La tercera, a un camino de la segunda.
  await traer(page, '005326')
  await expect(lista.getByRole('listitem')).toHaveCount(3)
  await page.waitForTimeout(800)
  await captura(page, '3-tres-partidas')

  // Sacar una recalcula.
  await page.getByRole('button', { name: 'Sacar la partida 058-005326' }).click()
  await expect(lista.getByRole('listitem')).toHaveCount(2)

  await page.getByRole('button', { name: 'Sí, es mi campo entero' }).click()
  await expect(page.getByRole('heading', { name: /mide unas \d+ ha/ })).toBeVisible()
  await captura(page, '4-borde-listo')
})

test('una partida lejos (165 m): el mismo campo en dos partes, y se guarda', async ({ page }) => {
  const campoId = await campoSinBorde(18)
  await abrir(page, campoId)
  await traer(page, '000449')
  await page.getByRole('button', { name: 'Sumar partida' }).click()
  await traer(page, '005326')
  await expect(page.getByText(/Quedan en 2 pedazos separados \(a 1\d0 m o más\): es el mismo campo igual/)).toBeVisible()
  await page.waitForTimeout(800)
  await captura(page, '5-separadas')
  await page.getByRole('button', { name: 'Sí, es mi campo entero' }).click()
  await expect(page.getByRole('heading', { name: /mide unas 17,8 ha/ })).toBeVisible()
  await captura(page, '6-separadas-borde')
  await page.getByRole('button', { name: 'Seguir con los potreros' }).click()
  await expect(page.getByText(/17,8 ha en 2 partes, todavía sin potreros/)).toBeVisible()

  const token = (await sesionDePrueba()).access_token as string
  const leer = async (ruta: string) =>
    (await (await fetch(`${SUPABASE_LOCAL}/rest/v1/${ruta}`, { headers: { apikey: CLAVE, Authorization: `Bearer ${token}` } })).json()) as Record<string, unknown>[]
  const [c] = await leer(`campo?id=eq.${campoId}&select=contorno,otras_partes,partidas`)
  expect((c!.otras_partes as unknown[]).length).toBe(1)
  expect(c!.partidas).toEqual([
    { partida: '058-000449', ha: expect.any(Number) },
    { partida: '058-005326', ha: expect.any(Number) },
  ])

  // «Es un solo potrero»: uno por parte, numerados como siempre.
  await page.getByRole('button', { name: 'No, es un solo potrero' }).click()
  await expect.poll(async () => (await leer(`potrero?campo_id=eq.${campoId}&select=nombre&order=nombre`)).map((p) => String(p.nombre).replace(/[A-Z]$/, ''))).toEqual(['1', '2'])
  await page.waitForTimeout(1200)
  await captura(page, '7-separadas-listo')
})

test('sin potreros en el alta: después del primero se puede dibujar otro (Lau, 07/12)', async ({ page }) => {
  const campoId = await campoSinBorde(10)
  await abrir(page, campoId)
  await traer(page, '000449')
  await page.getByRole('button', { name: 'Sí, es mi campo' }).click()
  await page.getByRole('button', { name: 'Seguir con los potreros' }).click()
  await page.getByRole('button', { name: 'Sí, los dibujo ahora' }).click()
  // El asistente abre solo su ayuda: se cierra para que ningún clic caiga encima.
  await page.getByRole('dialog', { name: '¿En qué te ayudo?' }).waitFor({ timeout: 4000 }).then(() => page.keyboard.press('Escape')).catch(() => {})
  await page.waitForTimeout(1200)
  // Un triángulo chico en el medio del campo, cerrado en el primer punto. El recuadro se mide
  // una vez: el dibujo en curso también es terracota y lo cambiaría.
  const caja = await page.locator('.leaflet-overlay-pane path[stroke="#b85c2e"]').first().boundingBox()
  if (!caja) throw new Error('no se ve el borde del campo')
  for (const [x, y] of [[0.45, 0.45], [0.55, 0.45], [0.5, 0.55], [0.45, 0.45]] as const) {
    await page.mouse.click(caja.x + caja.width * x, caja.y + caja.height * y)
    await page.waitForTimeout(150)
  }
  await page.getByRole('button', { name: /^Guardar el 1/ }).click()
  await expect(page.getByRole('heading', { name: /El 1[A-Z]? ya está/ })).toBeVisible()
  await captura(page, '8-primero-sin-alta')
  // Lo primero es seguir dibujando; terminar es la alternativa.
  await expect(page.getByRole('button', { name: 'Dibujar otro potrero' })).toBeVisible()
  await expect(page.getByRole('button', { name: 'Ya están todos' })).toBeVisible()
  await page.getByRole('button', { name: 'Dibujar otro potrero' }).click()
  await expect(page.getByRole('heading', { name: /Dibujá/ })).toBeVisible()
})

test('la tarjeta del borde entra sin scroll en una notebook (Lau, 07/12)', async ({ page }) => {
  // Una notebook de 13": 1288 × 740 de página. El alta no cuadra (500 ha): el caso más largo.
  await page.setViewportSize({ width: 1288, height: 740 })
  const campoId = await campoSinBorde(500)
  await entrar(page)
  await page.setViewportSize({ width: 1288, height: 740 })
  await page.goto(`/campos?campo=${campoId}`)
  await page.getByRole('dialog', { name: '¿En qué te ayudo?' }).waitFor({ timeout: 5000 }).then(() => page.keyboard.press('Escape')).catch(() => {})
  await page.getByRole('button', { name: 'Empezar' }).click()
  await page.getByRole('button', { name: /Sí, la tengo/ }).click()
  const sinScroll = async (nombre: string) => {
    await page.waitForTimeout(600)
    await captura(page, nombre)
    const t = page.locator('aside').filter({ has: page.getByRole('heading', { level: 2 }) }).first()
    const [alto, visible] = await t.evaluate((el) => [el.scrollHeight, el.clientHeight])
    expect(alto, `${nombre}: la tarjeta tiene scroll`).toBeLessThanOrEqual(visible! + 1)
  }
  await traer(page, '000449')
  await sinScroll('9-una-partida-no-cuadra')
  await page.getByRole('button', { name: 'Sumar partida' }).click()
  await traer(page, '006580')
  await page.getByRole('button', { name: 'Sumar partida' }).click()
  await traer(page, '005326')
  await sinScroll('10-tres-partidas-no-cuadra')
  await page.getByRole('button', { name: 'Sí, es mi campo entero' }).click()
  await expect(page.getByRole('heading', { name: /mide unas/ })).toBeVisible()
  await sinScroll('11-borde-no-cuadra')
  await expect(page.getByRole('button', { name: 'Más abajo' })).toHaveCount(0)
})

test('una partida de otro partido (a cientos de km) no se une: se avisa y se saca (Lau, 07/12)', async ({ page }) => {
  const campoId = await campoSinBorde(32)
  await abrir(page, campoId)
  await traer(page, '006580')
  await page.getByRole('button', { name: 'Sumar partida' }).click()
  // El caso de Lau: 059 en vez de 058.
  await traer(page, '000146', '059')
  await expect(page.getByText(/Las dos partidas están a \d+[,.]?\d* km/)).toBeVisible()
  await expect(page.getByRole('button', { name: 'Sí, es mi campo entero' })).toBeDisabled()
  await captura(page, '12-otro-partido')
  await page.getByRole('button', { name: 'Sacar la partida 059-000146' }).click()
  await expect(page.getByRole('button', { name: 'Sí, es mi campo' })).toBeEnabled()
})

// Lau, 09/12: en la app publicada no aparecía cómo sumar una partida a un campo que ya tenía borde
// (sólo dentro de «Corregir el borde», y escondida mientras se ajustaba). Campo sin provincia, como
// los cargados antes de pedirla: igual está en Buenos Aires y tiene catastro.
test('a un campo con borde se le suma otra partida', async ({ page }) => {
  const token = (await sesionDePrueba()).access_token as string
  const nombre = `E2E Con borde ${Date.now()}`
  creados.push(nombre)
  const cuadro: [number, number][] = [[-36.05, -59.1], [-36.05, -59.094], [-36.056, -59.094], [-36.056, -59.1]]
  const post = async (tabla: string, cuerpo: unknown) => {
    const r = await fetch(`${SUPABASE_LOCAL}/rest/v1/${tabla}`, {
      method: 'POST',
      headers: { apikey: CLAVE, Authorization: `Bearer ${token}`, 'Content-Type': 'application/json', Prefer: 'return=representation' },
      body: JSON.stringify(cuerpo),
    })
    if (!r.ok) throw new Error(await r.text())
    return ((await r.json()) as { id: string }[])[0]!.id
  }
  const campoId = await post('campo', { empresa_id: EMPRESA, nombre, tipo: 'propio', provincia: null, lat: -36.053, lon: -59.097, hectareas: 36, contorno: cuadro })
  await post('potrero', { empresa_id: EMPRESA, campo_id: campoId, nombre: '1', hectareas: 36, poligono: cuadro })

  await entrar(page)
  await page.goto(`/campos?campo=${campoId}`)
  await page.getByRole('button', { name: 'Corregir el campo' }).click()

  // «Sumar otra parte» ofrece buscarla por número de partida (Lau, 14/12: una sola acción, dos caminos).
  await page.getByRole('dialog', { name: 'Corregir el campo' }).getByRole('button', { name: 'Agrandar el campo' }).click()
  await page.getByRole('button', { name: 'Buscarla por número de partida' }).click()
  await expect(page.getByRole('heading', { name: 'Tocá la otra partida' })).toBeVisible()

  // Mientras se corrige el borde no se ofrece: ya está en «Corregir el campo» (Lau, 15/12).
  await page.goto(`/campos?campo=${campoId}`)
  await page.getByRole('button', { name: 'Corregir el campo' }).click()
  await page.getByRole('dialog', { name: 'Corregir el campo' }).getByRole('button', { name: 'Corregir el borde', exact: true }).click()
  await expect(page.getByRole('button', { name: 'Guardar el borde' })).toBeVisible()
  await expect(page.getByRole('button', { name: 'Sumar otra partida' })).toHaveCount(0)
  await expect(page.getByRole('button', { name: 'Sumar otra parte' })).toHaveCount(0)
})

