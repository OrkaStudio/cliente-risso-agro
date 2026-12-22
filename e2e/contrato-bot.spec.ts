import { execSync } from 'node:child_process'
import { readdirSync, statSync } from 'node:fs'
import { homedir } from 'node:os'
import { join } from 'node:path'
import { test, expect, type Page } from '@playwright/test'
import { CELULAR_E2E, CODIGO_E2E, despejarGuia, entrar, filaEnPaginas, textoDePaginas } from './helpers'

/**
 * Contrato de punta a punta del bot (TASK-080, Fase 1). Lau, ronda 8: «el bot está haciendo las cosas a medias en la
 * app, necesitamos que cubra los flujos end to end». Lo que el bot guarda (con su mismo código, canal WhatsApp) tiene
 * que verse completo y bien dicho en cada pantalla donde corresponde. Cada fila del contrato es un expect.soft: el
 * informe muestra todo lo que falta, no sólo lo primero.
 */
const DB = 'postgres://postgres:postgres@127.0.0.1:54322/postgres'
const psql = (q: string) => execSync(`docker exec supabase_db_cliente-risso-agro psql -U postgres -tA -F '|' -c "${q.replace(/"/g, '\\"')}"`, { encoding: 'utf8' }).trim()

function deno(): string {
  const raiz = join(homedir(), '.npm/_npx')
  for (const d of readdirSync(raiz).sort((a, b) => statSync(join(raiz, b)).mtimeMs - statSync(join(raiz, a)).mtimeMs)) {
    for (const p of ['node_modules/@deno/darwin-arm64/deno', 'node_modules/@deno/linux-x64-glibc/deno', 'node_modules/deno/deno']) {
      try { statSync(join(raiz, d, p)); return join(raiz, d, p) } catch { /* sigue */ }
    }
  }
  return 'deno'
}

type Carga = { marca: string; potrero: { id: string; nombre: string }; resultados: { nombre: string; ok: boolean; id?: string; error?: string }[] }
let c: Carga
const animales: Record<'alta' | 'vendida' | 'muerta', string> = { alta: '', vendida: '', muerta: '' }
const id = (n: string) => c.resultados.find((r) => r.nombre === n)!.id!



test.beforeAll(() => {
  const marca = `C${Date.now().toString(36)}`
  // La recorrida del día se suma a la del mismo potrero: sin limpiarla, después de varias corridas queda la más vieja
  // de la historia (que muestra 30) y el contrato no la ve. Sólo base local.
  psql(`delete from observacion_potrero where potrero_id in (select id from potrero where campo_id='e2e00000-0000-4000-8000-0000000000c2')`)
  const salida = execSync(`${deno()} run --no-config --no-lock --node-modules-dir=none -A e2e/contrato/cargar-por-bot.ts ${marca}`, {
    encoding: 'utf8', env: { ...process.env, SUPABASE_DB_URL: DB, SUPABASE_URL: 'http://127.0.0.1:54321', SUPABASE_SERVICE_ROLE_KEY: 'solo-local' },
  })
  c = JSON.parse(salida.trim().split('\n').at(-1)!)
  const alta = id('alta')
  animales.alta = psql(`select e.animal_id from evento e join animal a on a.id=e.animal_id where e.tipo='alta' and e.datos->>'propuesta'='${alta}' and a.estado='activo' limit 1`)
  const baja = (motivo: string) => psql(`select e.animal_id from evento e where e.empresa_id='e2e00000-0000-4000-8000-0000000000e1' and e.tipo='baja' and e.datos->>'motivo'='${motivo}' order by e.created_at desc limit 1`)
  animales.vendida = baja('venta')
  animales.muerta = baja('muerte')
})

const texto = async (page: Page) => (await page.locator('main').innerText()).replace(/\s+/g, ' ')

test('0 · el bot pudo guardar todo', () => {
  for (const r of c.resultados) expect.soft(r.ok, `${r.nombre}: ${r.error ?? ''}`).toBe(true)
  for (const [k, v] of Object.entries(animales)) expect.soft(v, `animal ${k}`).toMatch(/^[0-9a-f-]{36}$/)
})

test('1 · ficha del animal: de dónde viene, qué pasó y quién lo cargó', async ({ page }) => {
  await entrar(page)
  await page.goto(`/hacienda/${animales.vendida}`)
  await expect(page.getByText('Su historia')).toBeVisible()
  let t = await texto(page)
  expect.soft(t, 'vendida: dice que se vendió').toMatch(/Se vendió/)
  expect.soft(t, 'vendida: la cantidad es la que se vendió, no la que se pidió').not.toMatch(/Venta de 10 vacas/)
  expect.soft(t, 'vendida: dice que se cargó por WhatsApp').toMatch(/por WhatsApp/i)
  expect.soft(t, 'vendida: dice de qué potrero salió').toMatch(new RegExp(c.potrero.nombre))
  expect.soft(t, 'vendida: no dice que está en el rodeo').not.toMatch(/(?<!ESTUVO )EN EL RODEO|(?<!Estuvo )En el rodeo/)
  expect.soft(t, 'vendida: cuánto estuvo').toMatch(/Estuvo en el rodeo/i)
  await page.screenshot({ path: 'test-results/contrato/1-vendida.png', fullPage: true })

  await page.goto(`/hacienda/${animales.muerta}`)
  await expect(page.getByText('Su historia')).toBeVisible()
  t = await texto(page)
  expect.soft(t, 'muerta: dice que murió').toMatch(/Murió/)
  expect.soft(t, 'muerta: por WhatsApp').toMatch(/por WhatsApp/i)
  await page.screenshot({ path: 'test-results/contrato/1-muerta.png', fullPage: true })

  await page.goto(`/hacienda/${animales.alta}`)
  await expect(page.getByText('Su historia')).toBeVisible()
  t = await texto(page)
  expect.soft(t, 'alta: dice que entró').toMatch(/Entró/)
  expect.soft(t, 'alta: por WhatsApp').toMatch(/por WhatsApp/i)
  expect.soft(t, 'alta: la nota que se dijo queda en la ficha').toContain(`Entraron por el contrato ${c.marca}`)
  await page.screenshot({ path: 'test-results/contrato/1-alta.png', fullPage: true })
})

test('2 · lo que pasó en el potrero: todo lo que entró, salió y se vio', async ({ page }) => {
  await entrar(page)
  await page.goto(`/campos?potrero=${c.potrero.id}`)
  await page.getByRole('button', { name: `Ver la historia del ${c.potrero.nombre}` }).click()
  await expect(page.getByRole('heading', { name: `Lo que pasó en el ${c.potrero.nombre}` })).toBeVisible()
  const t = await texto(page)
  expect.soft(t, 'entraron las 6 vacas').toMatch(/Entraron 6 vacas/)
  expect.soft(t, 'se vendieron 2 vacas').toMatch(/Se vendieron 2 vacas/)
  expect.soft(t, 'murió 1 vaca').toMatch(/Murió 1 vaca/)
  expect.soft(t, 'la recorrida con el eléctrico').toMatch(new RegExp(`eléctrico cortado[^]*${c.marca}|${c.marca}[^]*eléctrico cortado`))
  expect.soft(t, 'quién y por dónde').toMatch(/por WhatsApp/i)
  await page.screenshot({ path: 'test-results/contrato/2-potrero.png', fullPage: true })
})

test('3 · Plata: cada movimiento con su origen', async ({ page }) => {
  await entrar(page)
  await page.goto(`/analitica/movimientos?q=${c.marca}`)
  await expect(page.getByText(`Gasoil ${c.marca}`).first()).toBeVisible()
  const t = await texto(page)
  // Movimientos es lo que ya pasó (pagado o cobrado); lo pendiente vive en Agenda (grupo 4).
  for (const d of [`Gasoil ${c.marca}`, `Venta de las vacas ${c.marca}`]) expect.soft(t, `aparece «${d}»`).toContain(d)
  expect.soft(t, 'dice que se cargaron por WhatsApp').toMatch(/WhatsApp/i)
  await page.screenshot({ path: 'test-results/contrato/3-movimientos.png', fullPage: true })
})

test('4 · Agenda: lo que hay que pagar y cobrar, con quién lo cargó', async ({ page }) => {
  await entrar(page)
  for (const [n, monto] of [['deuda', '120.000'], ['a_cobrar', '300.000']] as const) {
    await page.goto(`/agenda?mov=${id(n)}`)
    const detalle = page.getByRole('dialog')
    await expect(detalle).toBeVisible()
    const t = (await detalle.innerText()).replace(/\s+/g, ' ')
    expect.soft(t, `${n}: el monto`).toContain(monto)
    expect.soft(t, `${n}: Lo cargó`).toMatch(/Lo cargó/)
    expect.soft(t, `${n}: por WhatsApp`).toMatch(/WhatsApp/i)
    await page.screenshot({ path: `test-results/contrato/4-agenda-${n}.png`, fullPage: true })
  }
})

test('5 · Inicio: lo importante a la vista, sin buscarlo', async ({ page }) => {
  await entrar(page)
  await page.goto('/')
  await page.getByRole('radiogroup', { name: 'Qué campo estás viendo' }).getByRole('radio', { name: /E2E Campo dos/ }).click()
  await page.waitForTimeout(1500)
  const t = await texto(page)
  // La bienvenida (11/12): pastillas con qué pasa y dónde.
  expect.soft(t, 'la pastilla del campo').toMatch(new RegExp(`Eléctrico cortado\\s*${c.potrero.nombre}`))
  // «Para atender»: la fila dice qué es y cuándo; al abrirla, qué hacer (sin repetirlo).
  const atender = page.locator('#para-atender')
  expect.soft((await atender.innerText()).replace(/\s+/g, ' '), 'lo cargado hoy dice «hoy», no «ayer»').toMatch(/Eléctrico cortado Hoy/i)
  const fila = atender.getByRole('button', { name: new RegExp(`${c.potrero.nombre} · Eléctrico cortado`) }).first()
  await fila.click()
  await expect(fila).toHaveAttribute('aria-expanded', 'true')
  await expect(atender.getByRole('button', { name: 'Ver el potrero' }).first()).toBeVisible()
  expect.soft(t, 'la lluvia que se cargó se ve como «tu pluviómetro»').toMatch(/Tu pluviómetro: 17 mm el \d{2}\/\d{2}/)
  // Lo que se cargó, al lado de «Para atender» (opción B, 10/12): cada cosa dicha como pasó y con quién.
  const cargado = page.locator('#lo-cargado')
  await expect(cargado.getByRole('heading', { name: 'Lo que se cargó' })).toBeVisible()
  // Las corridas anteriores también cargaron: se leen todas las páginas (13/12: la lista va de a páginas).
  const lc = await textoDePaginas(cargado)
  expect.soft(lc, 'la venta, con lo que se vendió').toMatch(new RegExp(`Se vendieron 2 vacas del ${c.potrero.nombre}`))
  expect.soft(lc, 'la muerte').toMatch(/Murió 1 vaca/)
  expect.soft(lc, 'el alta').toMatch(/Entraron 6 vacas/)
  expect.soft(lc, 'el eléctrico').toMatch(new RegExp(`Eléctrico cortado en el ${c.potrero.nombre}`))
  expect.soft(lc, 'el cobro con su monto').toMatch(/Cobro · Venta de las vacas[^]*\+\$900\.000/)
  expect.soft(lc, 'la deuda con su vencimiento').toMatch(/Deuda · Siembra[^]*Vence el/)
  expect.soft(lc, 'quién, por dónde y cuándo').toMatch(/, por WhatsApp ?\d{2}\/\d{2} \d{2}:\d{2}/)
  expect.soft(lc, 'con el nombre, nunca «Vos»').not.toMatch(/\bVos\b/)
  await cargado.scrollIntoViewIfNeeded()
  await page.screenshot({ path: 'test-results/contrato/5-inicio.png' })
  // Cada fila se abre ahí mismo (Lau, 14/12) y su botón lleva a su lugar: la venta de varias, al potrero.
  await (await filaEnPaginas(cargado, cargado.getByRole('button', { name: new RegExp(`Se vendieron 2 vacas del ${c.potrero.nombre}`) }))).click()
  await expect(page).not.toHaveURL(/\/campos\?potrero=/)
  await cargado.getByRole('button', { name: 'Ver el potrero' }).click()
  await expect(page).toHaveURL(new RegExp(`/campos\\?potrero=${c.potrero.id}`))
})

test('5b · Hoy en el celular: «Lo nuevo» al lado de «Para atender»', async ({ browser }) => {
  const ctx = await browser.newContext({ baseURL: process.env.E2E_BASE_URL ?? 'http://localhost:5173', viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true })
  const page = await ctx.newPage()
  // En el celular no hay «Salir» en la barra: se entra igual y se espera el Hoy.
  await despejarGuia(page)
  await page.goto('/login')
  await page.getByLabel('Tu celular, el que tiene WhatsApp').fill(CELULAR_E2E)
  await page.getByRole('button', { name: 'Recibir el código' }).click()
  await page.waitForURL('**/login/codigo')
  await page.locator('#codigo').fill(CODIGO_E2E)
  await page.getByRole('tab', { name: /Lo nuevo/ }).click()
  const t = await textoDePaginas(page.locator('section[aria-label="Para hacer hoy y lo nuevo"]'))
  expect.soft(t, 'la venta').toMatch(/Se vendieron 2 vacas/)
  expect.soft(t, 'el cobro').toMatch(/\+\$900\.000/)
  expect.soft(t, 'quién').toMatch(/, por WhatsApp/)
  expect.soft(t, 'con el nombre, nunca «Vos»').not.toMatch(/\bVos\b/)
  await page.screenshot({ path: 'test-results/contrato/5b-hoy-celu.png', fullPage: true })
  // Tocar la venta la abre ahí mismo; «Ver el potrero» lleva a ese potrero, no sólo al campo.
  const lista = page.locator('section[aria-label="Para hacer hoy y lo nuevo"]')
  await (await filaEnPaginas(lista, lista.getByRole('button', { name: /Se vendieron 2 vacas/ }))).click()
  await lista.getByRole('button', { name: 'Ver el potrero' }).click()
  await expect(page).toHaveURL(new RegExp(`/campo/campos/[^?]+\\?potrero=${c.potrero.id}`))
  await expect(page.getByText(c.potrero.nombre).first()).toBeVisible()
  await ctx.close()
})
