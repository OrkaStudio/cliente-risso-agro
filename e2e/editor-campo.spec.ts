import { test, expect, type Page } from '@playwright/test'
import { entrar, sesionDePrueba } from './helpers'
import { borrarCampo } from './mapa-e2e'

// Los campos que crea un test se borran al terminar: uno a medias trabaría la app (primero el mapa).
const creados: string[] = []
test.afterEach(() => {
  for (const n of creados.splice(0)) borrarCampo(n)
})


// Campos · el editor del mapa (Figma 39, «Dibujar en el celular»): dibujar el
// potrero que falta, volver al campo y dividir otro con una línea. Contra
// Supabase local: el campo de prueba se arma acá, con su borde y un potrero ya
// dibujado.

const SUPABASE_LOCAL = 'http://127.0.0.1:54321'
const CLAVE = 'sb_publishable_ACJWlzQHlZjBrEguHvfOxg_3BJgxAaH'
const EMPRESA = 'e2e00000-0000-4000-8000-0000000000e1'

// Unas 96 ha cerca de Las Flores; el 1 ocupa la mitad oeste.
const N = -36.0
const S = -36.008
const O = -59.1
const E = -59.088
const M = (O + E) / 2

async function rest(token: string, ruta: string, metodo: string, cuerpo?: unknown) {
  const r = await fetch(`${SUPABASE_LOCAL}/rest/v1/${ruta}`, {
    method: metodo,
    headers: { apikey: CLAVE, Authorization: `Bearer ${token}`, 'Content-Type': 'application/json', Prefer: 'return=representation' },
    body: cuerpo ? JSON.stringify(cuerpo) : undefined,
  })
  if (!r.ok) throw new Error(`${metodo} ${ruta}: ${await r.text()}`)
  return (await r.json()) as Record<string, unknown>[]
}

/** Clic en una fracción del borde del campo en pantalla (0,0 = esquina noroeste). */
/** Con CAPTURAS=<carpeta>, cada paso queda en una imagen para mirarlo. */
const captura = (page: Page, nombre: string) => process.env.CAPTURAS && page.screenshot({ path: `${process.env.CAPTURAS}/${nombre}.png` })

async function tocar(page: Page, fx: number, fy: number, trazo = '#b85c2e') {
  const caja = await page.locator(`.leaflet-overlay-pane path[stroke="${trazo}"]`).first().boundingBox()
  if (!caja) throw new Error(`no se ve el dibujo de trazo ${trazo}`)
  await page.mouse.click(caja.x + caja.width * fx, caja.y + caja.height * fy)
  await page.waitForTimeout(150)
}

test('editor del mapa: dibujar el que falta y dividir otro con una línea', async ({ page }) => {
  const token = (await sesionDePrueba()).access_token as string
  const nombre = `E2E Editor ${Date.now()}`
  creados.push(nombre)
  const [campo] = await rest(token, 'campo', 'POST', {
    empresa_id: EMPRESA,
    nombre,
    tipo: 'propio',
    lat: (N + S) / 2,
    lon: M,
    contorno: [
      [N, O],
      [N, E],
      [S, E],
      [S, O],
    ],
  })
  const campoId = campo!.id as string
  const [uno, dos] = await rest(token, 'potrero', 'POST', [
    { empresa_id: EMPRESA, campo_id: campoId, nombre: '1', estado_ciclo: 'descanso', hectareas: 48, poligono: [[N, O], [N, M], [S, M], [S, O]] },
    { empresa_id: EMPRESA, campo_id: campoId, nombre: '2', estado_ciclo: 'descanso', hectareas: 48, poligono: null },
  ])

  await entrar(page)
  if (process.env.MOVIL) await page.setViewportSize({ width: 390, height: 844 })
  await page.goto(`/campos?campo=${campoId}`)
  // Al volver, el asistente abre solo su ayuda: se cierra antes de seguir dibujando.
  await page.getByRole('dialog', { name: '¿En qué te ayudo?' }).waitFor({ timeout: 8000 }).then(() => page.keyboard.press('Escape')).catch(() => {})
  await page.waitForTimeout(1500) // el mapa recién cargado se encuadra en el campo

  // Falta el 2: el editor se abre solo, con la lista del alta (y el asistente acompaña).
  await expect(page.getByRole('heading', { name: 'Dibujá el siguiente' })).toBeVisible()
  // El asistente queda acoplado a la tarjeta: ahí habla la tarjeta, no un globo aparte.
  await expect(page.getByRole('button', { name: /El asistente de Troppero/ })).toBeVisible()
  await expect(page.getByTestId('acompanante')).toHaveCount(0)
  // Al llegar abre solo su ayuda: se cierra antes de dibujar, para que ningún clic caiga encima.
  await page.getByRole('dialog', { name: '¿En qué te ayudo?' }).waitFor({ timeout: 8000 }).then(() => page.keyboard.press('Escape')).catch(() => {})
  await captura(page, '1-elegir')
  await page.getByRole('region', { name: 'Faltan dibujar' }).getByRole('button', { name: new RegExp(`^${dos!.nombre}`) }).click()
  await expect(page.getByRole('heading', { name: `Dibujá el ${dos!.nombre}` })).toBeVisible()
  await page.waitForTimeout(1200) // el vuelo del encuadre

  // La mitad este, esquina por esquina, y se cierra en el primer punto.
  await tocar(page, 0.53, 0.04)
  await tocar(page, 0.96, 0.04)
  await tocar(page, 0.96, 0.96)
  await tocar(page, 0.53, 0.96)
  await expect(page.getByText('4 esquinas')).toBeVisible()
  await captura(page, '2-dibujar')
  await tocar(page, 0.53, 0.04)

  await expect(page.getByRole('heading', { name: `El ${dos!.nombre} ya está` })).toBeVisible()
  await captura(page, '3-dibujado')
  // Era lo único que faltaba. La app ya estaba abierta (hay otros campos terminados, Lau 07/12): se vuelve al campo.
  await page.getByRole('button', { name: 'Volver al campo' }).click()
  await page.goto(`/campos?campo=${campoId}`)

  // De vuelta en el campo: todo desde «Corregir el campo» (Lau, 14/12): el potrero de la lista y «Dividirlo».
  await page.getByRole('button', { name: 'Corregir el campo' }).click()
  await page.getByRole('dialog', { name: 'Corregir el campo' }).getByRole('region', { name: 'Potreros', exact: true }).getByRole('button', { name: new RegExp(`^${uno!.nombre} `) }).click()
  await captura(page, '4-potrero')
  await page.getByRole('dialog', { name: `Corregir el ${uno!.nombre}` }).getByRole('button', { name: 'Dividirlo en dos potreros' }).click()
  await expect(page.getByRole('heading', { name: `Dividí el ${uno!.nombre} con una línea` })).toBeVisible()
  await page.waitForTimeout(1200)

  // Una línea norte-sur por el medio del 1 (el elegido, en trigo): de afuera a afuera.
  // El potrero se mide una vez: la línea en curso también se pinta en amarillo y la confundiría.
  const elegido = (await page.locator(`.leaflet-overlay-pane path[stroke="#ecc46a"]`).first().boundingBox())!
  await page.mouse.click(elegido.x + elegido.width * 0.5, elegido.y + elegido.height * -0.1)
  await page.waitForTimeout(150)
  await page.mouse.click(elegido.x + elegido.width * 0.5, elegido.y + elegido.height * 1.1)
  await page.waitForTimeout(150)
  await captura(page, '5a-linea')

  await expect(page.getByRole('heading', { name: 'Quedan dos potreros' })).toBeVisible()
  // El potrero nuevo se ve con su nombre antes de guardar.
  await expect(page.getByRole('radiogroup', { name: `Cuál sigue siendo el ${uno!.nombre}` })).toContainText('Nuevo')
  await captura(page, '5-revisar')
  await page.getByRole('button', { name: new RegExp(`^Dividir en ${uno!.nombre} y \\d+[A-Z]+$`) }).click()
  await expect(page.getByRole('heading', { name: new RegExp(`^${uno!.nombre} y \\d+[A-Z]+ listos$`) })).toBeVisible()
  await captura(page, '6-dividido')

  // En la base: tres potreros dibujados que suman el campo (antes de corregir el 2).
  const ps = await rest(token, `potrero?campo_id=eq.${campoId}&select=nombre,hectareas,poligono`, 'GET')
  expect(ps).toHaveLength(3)
  expect(ps.every((p) => Array.isArray(p.poligono))).toBe(true)
  const total = ps.reduce((s, p) => s + Number(p.hectareas), 0)
  expect(total).toBeGreaterThan(90)
  expect(total).toBeLessThan(102)
  const has = ps.map((p) => Number(p.hectareas)).sort((a, b) => a - b)
  expect(has[0]).toBeGreaterThan(20)
  expect(has[1]).toBeLessThan(30)

  // Corregir el borde del 2: se arrastra su esquina noreste hacia adentro.
  // «Listo» vuelve a «Corregir el campo», con la lista ya actualizada.
  await page.getByRole('button', { name: 'Listo', exact: true }).click()
  const panel = page.getByRole('dialog', { name: 'Corregir el campo' })
  await expect(panel.getByRole('region', { name: 'Potreros', exact: true }).getByRole('button')).toHaveCount(3)
  await panel.getByRole('region', { name: 'Potreros', exact: true }).getByRole('button', { name: new RegExp(`^${dos!.nombre} `) }).click()
  await page.getByRole('dialog', { name: `Corregir el ${dos!.nombre}` }).getByRole('button', { name: 'Corregir el borde' }).click()
  await expect(page.getByRole('heading', { name: `Corregí el borde del ${dos!.nombre}` })).toBeVisible()
  // Los puntos aparecen recién con el mapa quieto (Lau, 15/12).
  const esquinas = page.locator('.leaflet-marker-pane .marker-icon:not(.marker-icon-middle)')
  await expect(esquinas.first()).toBeVisible({ timeout: 5000 })
  await page.waitForTimeout(400)
  await expect(esquinas.first()).toBeVisible()
  const cajas = (await esquinas.evaluateAll((els) => els.map((e) => e.getBoundingClientRect().toJSON()))) as DOMRect[]
  const ne = cajas.reduce((a, b) => (b.x - b.y > a.x - a.y ? b : a))
  const mide = page.getByTestId('potrero-mide')
  const antes = await mide.textContent()
  await page.mouse.move(ne.x + ne.width / 2, ne.y + ne.height / 2)
  await page.mouse.down()
  await page.mouse.move(ne.x - 60, ne.y + 60, { steps: 8 })
  // En vivo: el número cambia mientras se arrastra, antes de soltar (Lau, 14/12).
  await expect(mide).not.toHaveText(antes ?? '')
  await expect(mide).toContainText('antes')
  await page.mouse.up()
  await expect(page.getByRole('button', { name: 'Guardar el borde' })).toBeEnabled()
  await captura(page, '7-borde')
  await page.getByRole('button', { name: 'Guardar el borde' }).click()
  await expect(page.getByRole('heading', { name: `El ${dos!.nombre} ya está` })).toBeVisible()
  const [corregido] = await rest(token, `potrero?id=eq.${dos!.id}&select=hectareas`, 'GET')
  expect(Number(corregido!.hectareas)).toBeLessThan(47)
})

test('un potrero del alta que ya no existe se saca, y si era el último el mapa queda listo', async ({ page }) => {
  const token = (await sesionDePrueba()).access_token as string
  const nombre = `E2E Sobra ${Date.now()}`
  creados.push(nombre)
  const [campo] = await rest(token, 'campo', 'POST', { empresa_id: EMPRESA, nombre, tipo: 'propio', lat: (N + S) / 2, lon: M, contorno: [[N, O], [N, E], [S, E], [S, O]] })
  await rest(token, 'potrero', 'POST', [
    { empresa_id: EMPRESA, campo_id: campo!.id, nombre: '1', estado_ciclo: 'descanso', hectareas: 96, poligono: [[N, O], [N, E], [S, E], [S, O]] },
    { empresa_id: EMPRESA, campo_id: campo!.id, nombre: '2', estado_ciclo: 'descanso', hectareas: 10, poligono: null },
  ])

  await entrar(page)
  // Con otros campos terminados, uno a medias no traba la app (Lau, 07/12).
  await page.goto('/hacienda')
  await expect(page).toHaveURL(/\/hacienda$/)
  // El 2, que no existe, se saca desde la lista del campo.
  await page.goto(`/campos?campo=${campo!.id}`)
  await page.getByRole('dialog', { name: '¿En qué te ayudo?' }).waitFor({ timeout: 8000 }).then(() => page.keyboard.press('Escape')).catch(() => {})
  await page.getByRole('button', { name: /^El 2\w* ya no existe$/ }).click()
  await page.getByRole('button', { name: 'Sí, sacarlo' }).click()
  await expect(page.getByRole('heading', { name: /campos?, en el mapa$/ })).toBeVisible()
  await page.goto('/hacienda')
  await expect(page).toHaveURL(/\/hacienda$/)
})

test('corregir el campo: las hectáreas se cruzan con los potreros y cada acción vuelve al panel', async ({ page }) => {
  const token = (await sesionDePrueba()).access_token as string
  const nombre = `E2E Corregir ${Date.now()}`
  creados.push(nombre)
  const [campo] = await rest(token, 'campo', 'POST', { empresa_id: EMPRESA, nombre, tipo: 'propio', hectareas: 96, lat: (N + S) / 2, lon: M, contorno: [[N, O], [N, E], [S, E], [S, O]] })
  const campoId = campo!.id as string
  await rest(token, 'potrero', 'POST', [
    { empresa_id: EMPRESA, campo_id: campoId, nombre: '1', estado_ciclo: 'descanso', hectareas: 48, poligono: [[N, O], [N, M], [S, M], [S, O]] },
    { empresa_id: EMPRESA, campo_id: campoId, nombre: '2', estado_ciclo: 'descanso', hectareas: 48, poligono: [[N, M], [N, E], [S, E], [S, M]] },
  ])

  await entrar(page)
  await page.goto(`/campos?campo=${campoId}`)
  await page.getByRole('button', { name: 'Corregir el campo' }).click()
  const panel = page.getByRole('dialog', { name: 'Corregir el campo' })
  const total = panel.getByLabel('Hectáreas del campo')
  const cruce = panel.getByTestId('cruce-hectareas')
  // Lo cargado, y la cuenta con los potreros.
  await expect(total).toHaveValue('96')
  await expect(cruce).toContainText('Los 2 potreros suman lo mismo · 96 ha')
  // Las tres acciones del dibujo, sin bajar.
  for (const a of ['Corregir el borde', 'Agrandar el campo', 'Dibujar un potrero', 'Achicar o agrandar', 'Dividir en dos']) await expect(panel.getByRole('button', { name: a })).toBeInViewport()
  await captura(page, 'corregir-1-panel')

  // Una equivocación en el total: se corrige y el cruce lo dice al momento.
  await total.fill('100')
  await expect(cruce).toContainText('4 ha sin potrero')
  // El borde dibujado mide 96: se avisa, con el botón para usar esa medida.
  await expect(panel.getByTestId('borde-mide')).toContainText('El borde dibujado mide 96 ha')
  await expect(panel.getByRole('button', { name: 'Usar 96 ha' })).toBeVisible()
  await total.fill('')
  await expect(panel.getByRole('button', { name: 'Guardar' })).toBeDisabled()
  await total.fill('100')
  await captura(page, 'corregir-2-total')
  await panel.getByRole('button', { name: 'Guardar' }).click()
  await expect(panel).toBeHidden()
  await expect.poll(async () => Number((await rest(token, `campo?id=eq.${campoId}&select=hectareas`, 'GET'))[0]!.hectareas)).toBe(100)
  // La tarjeta del campo muestra el total cargado.
  await expect(page.getByText('En qué están las 100 hectáreas')).toBeVisible()
  // Lo que los potreros no cubren se ve en la barra.
  await expect(page.getByText('Sin potrero 4 ha')).toBeVisible()
  // Y que el borde dibujado no da el total.
  await expect(page.getByTestId('tarjeta-borde-mide')).toContainText('El borde dibujado mide 96 ha')
  await captura(page, 'corregir-2b-tarjeta')

  // Un potrero desde la lista: sus hectáreas, y el cruce del campo se actualiza.
  await page.getByRole('button', { name: 'Corregir el campo' }).click()
  await panel.getByRole('region', { name: 'Potreros', exact: true }).getByRole('button', { name: /^2\w* / }).click()
  // El nombre lleva la letra del campo (2E, 2F…).
  const pot = page.getByRole('dialog', { name: /^Corregir el 2\w*$/ })
  await pot.getByLabel('Hectáreas').fill('52')
  await pot.getByRole('button', { name: 'Guardar' }).click()
  // Al cerrar el potrero se vuelve a «Corregir el campo».
  await expect(panel).toBeVisible()
  await expect(cruce).toContainText('Los 2 potreros suman lo mismo · 100 ha')
  await captura(page, 'corregir-3-potrero')

  // Cada acción del dibujo arranca directo y, al cancelar, vuelve al panel.
  await panel.getByRole('button', { name: 'Corregir el borde', exact: true }).click()
  await expect(page.getByRole('button', { name: 'Guardar el borde' })).toBeVisible()
  await page.getByRole('button', { name: 'Cancelar' }).click()
  await expect(panel).toBeVisible()
  await panel.getByRole('button', { name: 'Agrandar el campo' }).click()
  await expect(page.getByRole('heading', { name: 'Agrandá el campo' })).toBeVisible()
  await page.getByRole('button', { name: 'Cancelar' }).click()
  await expect(panel).toBeVisible()
  await panel.getByRole('button', { name: 'Dibujar un potrero' }).click()
  await expect(page.getByRole('heading', { name: 'Dibujá el potrero nuevo' })).toBeVisible()
  await captura(page, 'corregir-4-dibujar')
  await page.getByRole('button', { name: 'Cancelar dibujo' }).click()
  await expect(panel).toBeVisible()

  // Achicar el borde: se avisa que mide menos que lo cargado y que el 2 queda con una parte afuera.
  await panel.getByRole('button', { name: 'Corregir el borde', exact: true }).click()
  await expect(page.getByRole('button', { name: 'Guardar el borde' })).toBeVisible()
  // Los puntos aparecen recién con el mapa quieto (Lau, 15/12).
  const esquinas = page.locator('.leaflet-marker-pane .marker-icon:not(.marker-icon-middle)')
  await expect(esquinas.first()).toBeVisible({ timeout: 5000 })
  await page.waitForTimeout(400)
  const cajas = (await esquinas.evaluateAll((els) => els.map((e) => e.getBoundingClientRect().toJSON()))) as DOMRect[]
  const ne = cajas.reduce((a, b) => (b.x - b.y > a.x - a.y ? b : a))
  const se = cajas.reduce((a, b) => (b.x + b.y > a.x + a.y ? b : a))
  const titulo = page.getByRole('heading', { name: /mide unas/ })
  for (const c of [ne, se]) {
    const antes = await titulo.textContent()
    await page.mouse.move(c.x + c.width / 2, c.y + c.height / 2)
    await page.mouse.down()
    await page.mouse.move(c.x - 50, c.y + c.height / 2, { steps: 8 })
    // Las hectáreas del campo cambian mientras se arrastra, sin soltar (Lau, 14/12).
    await expect(titulo).not.toHaveText(antes ?? '')
    await page.mouse.up()
    await page.waitForTimeout(300)
  }
  // Una sola pregunta: con cuántas hectáreas queda (lo que mide el borde viene marcado).
  await expect(page.getByTestId('ha-del-campo')).toContainText('100 ha')
  await expect(page.getByTestId('ha-del-campo').getByRole('radio', { checked: true })).toHaveAccessibleName(/^\d+ ha$/)
  await expect(page.getByTestId('borde-recortes')).toContainText(/Se recorta el 2\w* · 2\w* 48 → \d+ ha/)
  await captura(page, 'corregir-5-borde-chico')
  await page.getByRole('button', { name: 'Guardar el borde' }).click()
  await expect(panel).toBeVisible()
  const [c] = await rest(token, `campo?id=eq.${campoId}&select=hectareas`, 'GET')
  expect(Number(c!.hectareas)).toBeLessThan(96)
  const ps = await rest(token, `potrero?campo_id=eq.${campoId}&select=nombre,hectareas&order=nombre`, 'GET')
  expect(Number(ps[1]!.hectareas)).toBeLessThan(48)
  // El total nuevo coincide con los potreros recortados.
  await expect(cruce).toContainText('suman lo mismo')
  await expect(panel.getByTestId('borde-mide')).toHaveCount(0)
  await captura(page, 'corregir-6-despues')
})

test('agrandar el borde: la franja nueva se suma al potrero de al lado, se deshace, o se hace un potrero nuevo', async ({ page }) => {
  const token = (await sesionDePrueba()).access_token as string
  const nombre = `E2E Agrandar ${Date.now()}`
  creados.push(nombre)
  const [campo] = await rest(token, 'campo', 'POST', { empresa_id: EMPRESA, nombre, tipo: 'propio', hectareas: 96, lat: (N + S) / 2, lon: M, contorno: [[N, O], [N, E], [S, E], [S, O]] })
  const campoId = campo!.id as string
  await rest(token, 'potrero', 'POST', [
    { empresa_id: EMPRESA, campo_id: campoId, nombre: '1', estado_ciclo: 'descanso', hectareas: 48, poligono: [[N, O], [N, M], [S, M], [S, O]] },
    { empresa_id: EMPRESA, campo_id: campoId, nombre: '2', estado_ciclo: 'descanso', hectareas: 48, poligono: [[N, M], [N, E], [S, E], [S, M]] },
  ])
  const potreros = async () => (await rest(token, `potrero?campo_id=eq.${campoId}&select=nombre,hectareas&order=nombre`, 'GET')) as { nombre: string; hectareas: number }[]

  await entrar(page)
  await page.goto(`/campos?campo=${campoId}`)
  const panel = page.getByRole('dialog', { name: 'Corregir el campo' })
  const agrandar = async () => {
    await panel.getByRole('button', { name: 'Corregir el borde', exact: true }).click()
    await expect(page.getByRole('button', { name: 'Guardar el borde' })).toBeVisible()
    // Los puntos aparecen recién con el mapa quieto (Lau, 15/12).
    const esquinas = page.locator('.leaflet-marker-pane .marker-icon:not(.marker-icon-middle)')
    await expect(esquinas.first()).toBeVisible({ timeout: 5000 })
    await page.waitForTimeout(400)
    const cajas = (await esquinas.evaluateAll((els) => els.map((e) => e.getBoundingClientRect().toJSON()))) as DOMRect[]
    const ne = cajas.reduce((a, b) => (b.x - b.y > a.x - a.y ? b : a))
    const se = cajas.reduce((a, b) => (b.x + b.y > a.x + a.y ? b : a))
    // Las dos esquinas del este, hacia afuera: queda una franja nueva pegada al 2.
    for (const c of [ne, se]) {
      await page.mouse.move(c.x + c.width / 2, c.y + c.height / 2)
      await page.mouse.down()
      await page.mouse.move(c.x + 70, c.y + c.height / 2, { steps: 8 })
      await page.mouse.up()
      await page.waitForTimeout(300)
    }
  }

  await page.getByRole('button', { name: 'Corregir el campo' }).click()
  await agrandar()
  const franja = page.getByTestId('franja')
  await expect(franja).toContainText(/\d+ ha nuevas sin potrero/)
  // De entrada, sumarlas al potrero de al lado; el mapa ya lo muestra así.
  await expect(franja.getByRole('radio', { name: /^Sumarlas al 2\w*$/ })).toHaveAttribute('aria-checked', 'true')
  await captura(page, 'agrandar-1-franja')
  await page.getByRole('button', { name: 'Guardar el borde' }).click()
  await expect(panel).toBeVisible()
  await expect.poll(async () => Number((await potreros())[1]!.hectareas)).toBeGreaterThan(48)
  expect(await potreros()).toHaveLength(2)

  // Deshacer: el borde, el 2 y el total vuelven a como estaban.
  await page.getByRole('button', { name: 'Deshacer' }).click()
  await expect.poll(async () => Number((await potreros())[1]!.hectareas)).toBe(48)
  await expect.poll(async () => Number((await rest(token, `campo?id=eq.${campoId}&select=hectareas`, 'GET'))[0]!.hectareas)).toBe(96)

  // Otra vez, ahora como potrero nuevo.
  await agrandar()
  await franja.getByRole('radio', { name: 'Potrero nuevo' }).click()
  await expect(franja.getByRole('radio', { name: 'Potrero nuevo' })).toHaveAttribute('aria-checked', 'true')
  await captura(page, 'agrandar-2-nuevo')
  await page.getByRole('button', { name: 'Guardar el borde' }).click()
  await expect(panel).toBeVisible()
  await expect.poll(async () => (await potreros()).length).toBe(3)
  expect(Number((await potreros())[1]!.hectareas)).toBe(48)
  await expect(panel.getByTestId('cruce-hectareas')).toContainText('suman lo mismo')
  await captura(page, 'agrandar-3-despues')
})

test('corregir el borde de un potrero mueve el alambrado con el vecino: lo libre se le suma, lo tomado se le descuenta', async ({ page }) => {
  const token = (await sesionDePrueba()).access_token as string
  const nombre = `E2E Alambrado ${Date.now()}`
  creados.push(nombre)
  const [campo] = await rest(token, 'campo', 'POST', { empresa_id: EMPRESA, nombre, tipo: 'propio', hectareas: 96, lat: (N + S) / 2, lon: M, contorno: [[N, O], [N, E], [S, E], [S, O]] })
  const campoId = campo!.id as string
  await rest(token, 'potrero', 'POST', [
    { empresa_id: EMPRESA, campo_id: campoId, nombre: '1', estado_ciclo: 'descanso', hectareas: 48, poligono: [[N, O], [N, M], [S, M], [S, O]] },
    { empresa_id: EMPRESA, campo_id: campoId, nombre: '2', estado_ciclo: 'descanso', hectareas: 48, poligono: [[N, M], [N, E], [S, E], [S, M]] },
  ])
  const ha = async () => Object.fromEntries(((await rest(token, `potrero?campo_id=eq.${campoId}&select=nombre,hectareas`, 'GET')) as { nombre: string; hectareas: number }[]).map((p) => [p.nombre[0], Number(p.hectareas)]))

  await entrar(page)
  await page.goto(`/campos?campo=${campoId}`)
  const panel = page.getByRole('dialog', { name: 'Corregir el campo' })
  // Corre el lado este del 1 (el alambrado con el 2) `dx` píxeles.
  const moverAlambrado = async (dx: number) => {
    if (!(await panel.isVisible())) await page.getByRole('button', { name: 'Corregir el campo' }).click()
    await panel.getByRole('region', { name: 'Potreros', exact: true }).getByRole('button', { name: /^1\w* / }).click()
    await page.getByRole('dialog', { name: /^Corregir el 1\w*$/ }).getByRole('button', { name: 'Corregir el borde' }).click()
    await expect(page.getByRole('heading', { name: /^Corregí el borde del 1\w*$/ })).toBeVisible()
    // Los puntos aparecen recién con el mapa quieto (Lau, 15/12).
    const esquinas = page.locator('.leaflet-marker-pane .marker-icon:not(.marker-icon-middle)')
    await expect(esquinas.first()).toBeVisible({ timeout: 5000 })
    await page.waitForTimeout(400)
    const cajas = (await esquinas.evaluateAll((els) => els.map((e) => e.getBoundingClientRect().toJSON()))) as DOMRect[]
    const ne = cajas.reduce((a, b) => (b.x - b.y > a.x - a.y ? b : a))
    const se = cajas.reduce((a, b) => (b.x + b.y > a.x + a.y ? b : a))
    for (const c of [ne, se]) {
      await page.mouse.move(c.x + c.width / 2, c.y + c.height / 2)

      await page.mouse.down()
      await page.mouse.move(c.x + c.width / 2 + dx, c.y + c.height / 2, { steps: 8 })
      await page.mouse.up()
    }
  }

  // Achicarlo: lo que deja libre se le suma al 2 (lo que viene marcado).
  await moverAlambrado(-60)
  const libre = page.getByTestId('libre')
  await expect(libre).toContainText('quedan sin potrero')
  await expect(libre.getByRole('radio', { name: /^Sumarlas al 2\w*$/ })).toHaveAttribute('aria-checked', 'true')
  await captura(page, '8-alambrado-libre')
  await page.getByRole('button', { name: 'Guardar el borde' }).click()
  await expect(page.getByRole('heading', { name: /^1\w* y 2\w* listos$/ })).toBeVisible()
  let h = await ha()
  expect(h['1']).toBeLessThan(47)
  expect(h['2']).toBeGreaterThan(49)
  // Cada potrero se guarda redondeado a la hectárea: la suma puede correrse en 1.
  expect(Math.abs(h['1']! + h['2']! - 96)).toBeLessThanOrEqual(1)

  // Deshacer deja los dos como estaban.
  await page.getByRole('button', { name: 'Deshacer' }).click()
  await expect(page.getByText(/^Listo: el 1\w* volvió a como estaba$/)).toBeVisible()
  h = await ha()
  expect([h['1'], h['2']]).toEqual([48, 48])

  // Agrandarlo: le saca al 2, y se avisa antes.
  await page.getByRole('button', { name: 'Volver al campo' }).click()
  await moverAlambrado(60)
  await expect(page.getByTestId('le-saca')).toContainText(/al 2\w*/)
  await captura(page, '9-alambrado-saca')
  await page.getByRole('button', { name: 'Guardar el borde' }).click()
  await expect(page.getByRole('heading', { name: /^1\w* y 2\w* listos$/ })).toBeVisible()
  h = await ha()
  expect(h['1']).toBeGreaterThan(49)
  expect(h['2']).toBeLessThan(47)
  // Cada potrero se guarda redondeado a la hectárea: la suma puede correrse en 1.
  expect(Math.abs(h['1']! + h['2']! - 96)).toBeLessThanOrEqual(1)
})

// Las herramientas de los potreros, a la vista en «Corregir el campo» (Lau, 15/12): dividir estaba escondido adentro de
// cada potrero. Y «Sumar otra parte» dibujada adentro del campo ofrece lo que seguramente se quería: un potrero.
test('herramientas de los potreros desde el panel y otra parte adentro del campo', async ({ page }) => {
  const token = (await sesionDePrueba()).access_token as string
  const nombre = `E2E Herramientas ${Date.now()}`
  creados.push(nombre)
  const [campo] = await rest(token, 'campo', 'POST', { empresa_id: EMPRESA, nombre, tipo: 'propio', hectareas: 96, lat: (N + S) / 2, lon: M, contorno: [[N, O], [N, E], [S, E], [S, O]] })
  const campoId = campo!.id as string
  await rest(token, 'potrero', 'POST', [
    { empresa_id: EMPRESA, campo_id: campoId, nombre: '1', estado_ciclo: 'descanso', hectareas: 48, poligono: [[N, O], [N, M], [S, M], [S, O]] },
    { empresa_id: EMPRESA, campo_id: campoId, nombre: '2', estado_ciclo: 'descanso', hectareas: 48, poligono: [[N, M], [N, E], [S, E], [S, M]] },
  ])
  await entrar(page)
  await page.goto(`/campos?campo=${campoId}`)
  await page.getByRole('button', { name: 'Corregir el campo' }).click()
  const panel = page.getByRole('dialog', { name: 'Corregir el campo' })

  // Dividir: se elige el potrero en el mismo panel y arranca la división de ese.
  await panel.getByRole('button', { name: 'Dividir en dos' }).click()
  const elegir = panel.getByTestId('elegir-potrero')
  await expect(elegir).toContainText('¿Cuál dividís?')
  await captura(page, 'herramientas-1-elegir')
  await elegir.getByRole('button', { name: /^2/ }).click()
  await expect(page.getByRole('heading', { name: /^Dividí el 2\w* con una línea$/ })).toBeVisible()
  await page.getByRole('button', { name: 'Cancelar', exact: true }).click()

  // Cancelar vuelve al panel. Otra parte dibujada adentro: ofrece dividir ese potrero o dibujar uno.
  await expect(panel).toBeVisible()
  await panel.getByRole('button', { name: 'Agrandar el campo' }).click()
  await page.waitForTimeout(1200)
  // Un cuadrado chico entero adentro del 1 (la mitad oeste del campo).
  // La caja del campo se mide una vez: el trazo en curso usa el mismo color y la correría.
  const caja = (await page.locator('.leaflet-overlay-pane path[stroke="#b85c2e"]').first().boundingBox())!
  for (const [fx, fy] of [[0.15, 0.3], [0.35, 0.3], [0.35, 0.7], [0.15, 0.7], [0.15, 0.3]] as const) {
    await page.mouse.click(caja.x + caja.width * fx, caja.y + caja.height * fy)
    await page.waitForTimeout(150)
  }
  const adentro = page.getByTestId('otra-parte-adentro')
  await expect(adentro).toContainText('Eso ya es parte del campo.')
  await captura(page, 'herramientas-2-adentro')
  await expect(adentro.getByRole('button', { name: /^Dividir el 1\w*$/ })).toBeVisible()
  await adentro.getByRole('button', { name: 'Dibujar un potrero' }).click()
  await expect(page.getByRole('heading', { name: /Dibujá/ }).first()).toBeVisible()

  // Un potrero nuevo encima de los dos, contra el alambrado norte: les saca ese lugar a cada uno (Lau, 15/12).
  await page.waitForTimeout(800)
  for (const [fx, fy] of [[0.4, 0.02], [0.6, 0.02], [0.6, 0.3], [0.4, 0.3], [0.4, 0.02]] as const) {
    await page.mouse.click(caja.x + caja.width * fx, caja.y + caja.height * fy)
    await page.waitForTimeout(150)
  }
  const saca = page.getByTestId('le-saca')
  await expect(saca).toContainText(/Le saca .* al 1\w* y .* al 2\w*/)
  await captura(page, 'herramientas-3-le-saca')
  await page.getByRole('button', { name: /^Guardar el / }).click()
  await expect(page.getByText('Deshacer')).toBeVisible()
  // En la base: los tres suman lo que el campo (96 ha; cada uno redondeado a la hectárea) y los de antes quedaron más chicos.
  const ps = (await rest(token, `potrero?campo_id=eq.${campoId}&select=nombre,hectareas`, 'GET')) as { nombre: string; hectareas: number }[]
  expect(ps).toHaveLength(3)
  expect(Math.abs(ps.reduce((t, p) => t + Number(p.hectareas), 0) - 96)).toBeLessThanOrEqual(1)
  for (const p of ps.filter((x) => x.nombre === '1' || x.nombre === '2')) expect(Number(p.hectareas)).toBeLessThan(48)

  // Una franja de lado a lado del 1, con los puntos cerca (no encima) de los alambrados: se pegan a ellos,
  // el 1 queda partido y el pedazo de abajo pasa a ser otro potrero (Lau, 15/12).
  await page.getByRole('button', { name: 'Listo', exact: true }).click()
  await panel.getByRole('button', { name: 'Dibujar un potrero' }).click()
  await page.waitForTimeout(1000)
  for (const [fx, fy] of [[0.01, 0.6], [0.49, 0.6], [0.49, 0.7], [0.01, 0.7], [0.01, 0.6]] as const) {
    await page.mouse.click(caja.x + caja.width * fx, caja.y + caja.height * fy)
    await page.waitForTimeout(150)
  }
  await expect(page.getByTestId('sueltos')).toContainText(/El 1\w* queda partido/)
  await expect(page.getByRole('radio', { name: /^Otro potrero, el \d+\w*$/ })).toHaveAttribute('aria-checked', 'true')
  await captura(page, 'herramientas-4-partido')
  await page.getByRole('radiogroup', { name: 'Qué hay' }).getByRole('radio', { name: 'Sembrado' }).click()
  await page.waitForTimeout(300)
  await captura(page, 'herramientas-4b-sembrado')
  await page.getByRole('button', { name: /^Guardar el / }).click()
  const leer = async () => (await rest(token, `potrero?campo_id=eq.${campoId}&select=nombre,hectareas,estado_ciclo`, 'GET')) as { nombre: string; hectareas: number; estado_ciclo: string }[]
  await expect.poll(async () => (await leer()).length).toBe(5)
  const todos = await leer()
  await expect(page.getByRole('heading', { name: /^4\w*, 5\w* y 1\w* listos$/ })).toBeVisible()
  await captura(page, 'herramientas-5-partido-listo')
  expect(Math.abs(todos.reduce((t, p) => t + Number(p.hectareas), 0) - 96)).toBeLessThanOrEqual(2)
  // Elegido «Sembrado», queda sembrado; y el mapa de «listos» muestra los potreros reales, no un relleno propio (Lau, 15/12).
  expect(todos.find((p) => /^4/.test(p.nombre))?.estado_ciclo).toBe('cultivo')

  // Deshacer: vuelven los tres de antes y la tarjeta «listos» se va (Lau, 15/12: «toqué deshacer y no funcionó»).
  await expect(page.getByRole('button', { name: 'Deshacer' })).toHaveCount(1)
  await page.getByRole('button', { name: 'Deshacer' }).click()
  await expect.poll(async () => (await leer()).length).toBe(3)
  await expect(page.getByRole('heading', { name: /listos$/ })).toBeHidden()
  await expect(page.getByRole('heading', { name: 'Corregir el campo' })).toBeVisible()
  await captura(page, 'herramientas-6-deshecho')

  // Achicar o agrandar desde el panel: el panel se va, el mapa se acerca y recién ahí aparecen los puntos (Lau, 15/12).
  await page.getByRole('region', { name: 'Los potreros' }).getByRole('button', { name: 'Achicar o agrandar' }).click()
  await page.getByTestId('elegir-potrero').getByRole('button', { name: /^1\w*/ }).click()
  for (const ms of [150, 500, 900, 1800]) {
    await page.waitForTimeout(ms === 150 ? 150 : ms - [150, 500, 900, 1800][[150, 500, 900, 1800].indexOf(ms) - 1]!)
    await captura(page, `herramientas-7-transicion-${ms}`)
  }
  await expect(page.locator('.leaflet-marker-icon.marker-icon').first()).toBeVisible()
})

// Una tira de pocos metros sin potrero entre dos potreros (el mismo alambrado dibujado dos veces) se cierra sola
// al mirar el campo: va al potrero de al lado (Lau, 15/12: «no tiene sentido ese espacio en el medio»).
test('las rendijas entre potreros se cierran solas', async ({ page }) => {
  const token = (await sesionDePrueba()).access_token as string
  const nombre = `E2E Rendija ${Date.now()}`
  creados.push(nombre)
  const g = 3 / 90_000 // ~3 m
  const [campo] = await rest(token, 'campo', 'POST', { empresa_id: EMPRESA, nombre, tipo: 'propio', hectareas: 96, lat: (N + S) / 2, lon: M, contorno: [[N, O], [N, E], [S, E], [S, O]] })
  const campoId = campo!.id as string
  await rest(token, 'potrero', 'POST', [
    { empresa_id: EMPRESA, campo_id: campoId, nombre: '1', estado_ciclo: 'descanso', hectareas: 48, poligono: [[N, O], [N, M], [S, M], [S, O]] },
    { empresa_id: EMPRESA, campo_id: campoId, nombre: '2', estado_ciclo: 'descanso', hectareas: 48, poligono: [[N, M + g], [N, E], [S, E], [S, M + g]] },
  ])
  const puntos = async () =>
    JSON.stringify(((await rest(token, `potrero?campo_id=eq.${campoId}&select=nombre,poligono&order=nombre`, 'GET')) as { nombre: string; poligono: number[][] }[]).map((p) => p.poligono))
  const antes = await puntos()
  await entrar(page)
  await page.goto(`/campos?campo=${campoId}`)
  // Uno de los dos cambia su dibujo para tapar la tira.
  await expect.poll(puntos, { timeout: 15_000 }).not.toBe(antes)
  // Ya no queda la tira: el 1 llega hasta donde empieza el 2.
  const [uno] = (await rest(token, `potrero?campo_id=eq.${campoId}&nombre=like.1*&select=poligono`, 'GET')) as { poligono: number[][] }[]
  expect(Math.max(...uno!.poligono.map((p) => p[1]!))).toBeCloseTo(M + g, 5)
  // Y las hectáreas cargadas no se tocan.
  const ps = (await rest(token, `potrero?campo_id=eq.${campoId}&select=hectareas`, 'GET')) as { hectareas: number }[]
  expect(ps.map((p) => Number(p.hectareas))).toEqual([48, 48])
})
