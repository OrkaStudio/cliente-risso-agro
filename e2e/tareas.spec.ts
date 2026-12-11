import { execSync } from 'node:child_process'
import { test, expect, type Page } from '@playwright/test'
import { CELULAR_E2E, CODIGO_E2E, despejarGuia, entrar } from './helpers'

// Las tareas del bot y del asistente (10/12): se ven en la Agenda el día que vencen y en «Para atender» del Inicio
// (compu y celular), y se marcan con «Listo» y su Deshacer. Las crea este archivo por psql y las borra al terminar.

const E2E = 'e2e00000-0000-4000-8000-000000000001'
const EMPRESA = 'e2e00000-0000-4000-8000-0000000000e1'
const CAMPO = 'e2e00000-0000-4000-8000-0000000000c1'
const PREFIJO = `[e2e ${Date.now()}]`
const HOY_TAREA = `${PREFIJO} Revisar el molino`
const VENCIDA = `${PREFIJO} Vacunar la recría`

const psql = (q: string) => execSync('docker exec -i supabase_db_cliente-risso-agro psql -U postgres -tA -v ON_ERROR_STOP=1 -q', { input: q, encoding: 'utf8' }).trim()
// El disparador de auditoría pide quién hace el cambio: como la cuenta de prueba.
const comoE2E = `select set_config('request.jwt.claims', '{"sub":"${E2E}","role":"authenticated"}', false);`
const diaAR = (dias: number) => new Date(Date.now() + dias * 86_400_000).toLocaleDateString('en-CA', { timeZone: 'America/Argentina/Buenos_Aires' })
const estadoDe = (desc: string) => psql(`select estado from campo_tarea where descripcion = '${desc}'`)

test.beforeAll(() => {
  const potrero = psql(`select id from potrero where campo_id = '${CAMPO}' order by nombre limit 1`)
  psql(`${comoE2E}
    insert into campo_tarea (empresa_id, campo_id, potrero_id, descripcion, responsable_id, vence, created_by) values
      ('${EMPRESA}', '${CAMPO}', '${potrero}', '${HOY_TAREA}', '${E2E}', '${diaAR(0)}', '${E2E}'),
      ('${EMPRESA}', '${CAMPO}', null, '${VENCIDA}', '${E2E}', '${diaAR(-2)}', '${E2E}');`)
})

test.afterAll(() => {
  psql(`delete from campo_tarea where descripcion like '${PREFIJO}%'`)
})

/** «Para atender»: la fila puede estar debajo de «Ver N más». */
async function filaEnParaAtender(page: Page, scope: ReturnType<Page['locator']>, nombre: string) {
  const fila = scope.getByRole('button', { name: new RegExp(nombre.replace(/[[\]]/g, '\\$&')) })
  const mas = scope.getByRole('button', { name: /^Ver \d+ más$/ })
  await expect(fila.or(mas).first()).toBeVisible()
  if (!(await fila.count())) await mas.click()
  await expect(fila.first()).toBeVisible()
  return fila.first()
}

test('tareas en el Inicio de la compu: se ven, se marcan «Listo» y se deshacen', async ({ page }) => {
  await entrar(page)
  const panel = page.locator('#para-atender')
  // La bienvenida las cuenta en el renglón de su campo.
  await expect(page.getByText(/una tarea vencida/).first()).toBeVisible()
  const fila = await filaEnParaAtender(page, panel, HOY_TAREA)
  await expect(fila).toContainText('Hoy · a cargo de Prueba')
  await expect(fila).not.toContainText('Vos')
  const vencida = await filaEnParaAtender(page, panel, VENCIDA)
  await expect(vencida).toContainText('Venció hace 2 días')

  await fila.click()
  await expect(panel.getByRole('button', { name: 'Ver el potrero' })).toBeVisible()
  await panel.getByRole('button', { name: `Listo: ${HOY_TAREA}` }).click()
  await expect(page.getByText('Listo: tarea hecha')).toBeVisible()
  await expect.poll(() => estadoDe(HOY_TAREA)).toBe('completa')
  await expect(panel.getByRole('button', { name: new RegExp(HOY_TAREA.replace(/[[\]]/g, '\\$&')) })).toHaveCount(0)

  await page.getByRole('button', { name: 'Deshacer' }).click()
  await expect.poll(() => estadoDe(HOY_TAREA)).toBe('pendiente')
  await filaEnParaAtender(page, panel, HOY_TAREA)
})

test('tareas en la Agenda: el día que vencen, con su chip, y «Listo» en el día', async ({ page }) => {
  await entrar(page)
  await page.getByRole('link', { name: 'Agenda', exact: true }).click()
  await expect(page.getByRole('heading', { name: 'Agenda', level: 1 })).toBeVisible()
  await page.getByRole('radio', { name: 'Calendario' }).click()
  // Si la vencida cayó el mes pasado, está en noviembre.
  if (diaAR(-2).slice(0, 7) !== diaAR(0).slice(0, 7)) await page.getByRole('button', { name: /sin resolver|^(Enero|Febrero|Marzo|Abril|Mayo|Junio|Julio|Agosto|Septiembre|Octubre|Noviembre|Diciembre)$/ }).first().click()
  const chip = page.getByRole('button', { name: `Tarea vencida: ${VENCIDA}` })
  await expect(chip).toBeVisible()
  await chip.click()
  const dia = page.getByRole('dialog')
  await expect(dia.getByText(VENCIDA)).toBeVisible()
  await expect(dia.getByText(/Venció hace 2 días/).first()).toBeVisible()
  await dia.getByRole('button', { name: `Listo: ${VENCIDA}` }).click()
  await expect(page.getByText('Listo: tarea hecha')).toBeVisible()
  await expect.poll(() => estadoDe(VENCIDA)).toBe('completa')
  // Hecha sigue en su día, en gris y sin «Listo».
  await expect(dia.getByRole('listitem').filter({ hasText: VENCIDA })).toContainText('Hecha')
  await page.getByRole('button', { name: 'Deshacer' }).click()
  await expect.poll(() => estadoDe(VENCIDA)).toBe('pendiente')
  await expect(dia.getByRole('button', { name: `Listo: ${VENCIDA}` })).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(page.getByRole('button', { name: `Tarea vencida: ${VENCIDA}` })).toBeVisible()

  // En la lista por semana, la de hoy con su «Listo».
  await page.getByRole('radio', { name: 'Lista por semana' }).click()
  await expect(page.getByRole('button', { name: `Listo: ${HOY_TAREA}` })).toBeVisible()
})

test('tareas en el Hoy del celular', async ({ browser }) => {
  const ctx = await browser.newContext({ baseURL: process.env.E2E_BASE_URL ?? 'http://localhost:5173', viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true })
  const page = await ctx.newPage()
  await despejarGuia(page)
  await page.goto('/login')
  await page.getByLabel('Tu celular, el que tiene WhatsApp').fill(CELULAR_E2E)
  await page.getByRole('button', { name: 'Recibir el código' }).click()
  await page.waitForURL('**/login/codigo')
  await page.locator('#codigo').fill(CODIGO_E2E)
  await page.getByRole('tab', { name: /Para atender/ }).click()
  const sec = page.locator('section[aria-label="Para hacer hoy y lo nuevo"]')
  const fila = await filaEnParaAtender(page, sec, VENCIDA)
  await expect(fila).toContainText('Venció hace 2 días · a cargo de Prueba')
  await fila.click()
  await expect(sec.getByRole('button', { name: `Listo: ${VENCIDA}` })).toBeVisible()
  await ctx.close()
})
