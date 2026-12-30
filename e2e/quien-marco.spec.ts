import { execSync } from 'node:child_process'
import { expect, test, type Page } from '@playwright/test'
import { entrar } from './helpers'

// Ronda 9 del bot, 24/12: quién marcó un pago (B3) y el formulario del alquiler abierto desde el WhatsApp (E9).
const sql = (q: string) => execSync('docker exec -i supabase_db_cliente-risso-agro psql -U postgres -At -v ON_ERROR_STOP=1', { input: q }).toString().trim()
const ID = '00000000-0000-4000-8000-00000000e2e9'
const LARGO = 'Veterinaria y Agropecuaria Hermanos Fernández de General Madariaga'
const EMPRESA = "(select id from empresa where nombre = 'E2E Pruebas')"
const DUENO = `(select user_id from miembro_empresa where empresa_id = ${EMPRESA} order by (rol = 'dueno') desc limit 1)`
const CAMPO = `(select id from campo where nombre = 'E2E Campo base' and empresa_id = ${EMPRESA})`
const foto = (page: Page, n: string) => (process.env.CAPTURA ? page.screenshot({ path: `${process.env.CAPTURA}/${n}.png` }) : null)

test.beforeEach(() => {
  sql(`delete from movimiento_financiero where id = '${ID}';
    insert into movimiento_financiero (id, empresa_id, campo_id, categoria_id, tipo, monto, estado, fecha_devengo, fecha_vencimiento, descripcion, contraparte, created_by, revisado_at)
    values ('${ID}', ${EMPRESA}, ${CAMPO}, (select id from categoria_movimiento where nombre = 'Alquiler de campo' and empresa_id is null), 'gasto', 81000, 'pendiente', current_date, current_date, 'E2E quién marcó', '${LARGO}', ${DUENO}, now());`)
})
test.afterAll(() => { sql(`delete from movimiento_financiero where id = '${ID}'`) })
const abrirFicha = async (page: Page) => {
  await page.getByRole('link', { name: 'Agenda', exact: true }).click()
  await page.getByRole('radio', { name: 'Lista por semana' }).click()
  await page.getByRole('button', { name: /E2E quién marcó/ }).first().click()
  const panel = page.getByRole('dialog', { name: 'E2E quién marcó' })
  await expect(panel).toBeVisible()
  return panel
}

test('la ficha dice quién lo marcó, cuándo y por dónde, y el detalle largo se lee entero', async ({ page }) => {
  await entrar(page)
  const panel = await abrirFicha(page)
  await expect(panel.getByText('Lo marcó')).toBeHidden()
  const dd = panel.getByText(LARGO)
  expect(await dd.evaluate((e) => e.scrollWidth <= e.clientWidth + 1)).toBe(true)
  await panel.getByRole('group', { name: 'Cuándo' }).getByRole('button', { name: 'Hoy' }).click()
  await panel.getByRole('button', { name: /^Marcar pagado/ }).click()
  await expect(panel).toBeHidden()
  expect(sql(`select liquidado_canal || ' ' || (liquidado_por = ${DUENO}) from movimiento_financiero where id = '${ID}'`)).toBe('app true')
  // Como si lo hubieran marcado por WhatsApp.
  sql(`begin; select set_config('troppero.canal','whatsapp',true), set_config('request.jwt.claims', json_build_object('sub', ${DUENO})::text, true);
    update movimiento_financiero set estado='pendiente', fecha_cobro_pago=null where id='${ID}'; update movimiento_financiero set estado='liquidado', fecha_cobro_pago=current_date where id='${ID}'; commit;`)
  await page.reload()
  const otra = await abrirFicha(page)
  await expect(otra.getByText('Lo marcó')).toBeVisible()
  await expect(otra.getByText(', por WhatsApp')).toHaveCount(1)
  await foto(page, 'quien-marco')
})

test('«Cargar el alquiler» del WhatsApp abre el formulario con el campo marcado, y cerrarlo limpia la dirección', async ({ page }) => {
  await entrar(page)
  const campo = sql(`select ${CAMPO}`)
  await page.goto(`/analitica?alquiler=${campo}`)
  const hoja = page.getByRole('dialog')
  await expect(hoja).toContainText('E2E Campo base')
  await foto(page, 'alquiler-compu')
  await hoja.getByRole('button', { name: 'Cerrar' }).click()
  await expect(hoja).toBeHidden()
  await expect(page).not.toHaveURL(/alquiler=/)
})

test('en el celular, el mismo enlace abre el formulario en su Plata', async ({ page }) => {
  await entrar(page)
  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto('/analitica?alquiler=cargar')
  await expect(page).toHaveURL(/\/campo\/plata\?alquiler=cargar/)
  const hoja = page.getByRole('dialog')
  await expect(hoja).toContainText('E2E Campo base')
  await page.waitForTimeout(500)
  await foto(page, 'alquiler-celu')
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
})
