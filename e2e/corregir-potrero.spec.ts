import { execSync } from 'node:child_process'
import { expect, test, type Page } from '@playwright/test'
import { entrar } from './helpers'
import { asegurarSegundoCampo } from './mapa-e2e'

// Lo que se corrige de un potrero (30/12): eliminar uno vacío (a una clienta le quedó uno de 0 ha y no tenía cómo
// sacarlo) y cambiarle el número, con la letra del campo fija.
// El test siembra su campo y lo limpia: no toca los compartidos. Sólo Supabase local.

const EMPRESA = 'e2e00000-0000-4000-8000-0000000000e1'
const CAMPO = 'E2E Con pedacito'
const sql = (q: string) => execSync('docker exec -i supabase_db_cliente-risso-agro psql -U postgres -tAq', { input: q }).toString().trim()
const foto = (page: Page, n: string) => (process.env.CAPTURA ? page.screenshot({ path: `${process.env.CAPTURA}/${n}.png` }) : undefined)
const nombres = () => sql(`select string_agg(regexp_replace(p.nombre, '\\D', '', 'g'), ' ' order by regexp_replace(p.nombre, '\\D', '', 'g')::int) from potrero p join campo c on c.id = p.campo_id where c.nombre = '${CAMPO}'`)

function limpiar() {
  sql(`delete from animal where origen = 'e2e-potrero'; delete from campo where empresa_id = '${EMPRESA}' and nombre = '${CAMPO}';`)
}
/** Dos potreros de verdad (el 2 con animales) y el 3, un cuadradito vacío. */
function sembrar() {
  limpiar()
  const caja = (n: number, s: number, o: number, e: number) => `'[[${n},${o}],[${n},${e}],[${s},${e}],[${s},${o}]]'::jsonb`
  sql(`
    insert into campo (empresa_id, nombre, contorno) values ('${EMPRESA}', '${CAMPO}', ${caja(-35.7, -35.709, -59.35, -59.33)});
    insert into potrero (empresa_id, campo_id, nombre, hectareas, poligono)
      select '${EMPRESA}', c.id, x.n, x.ha, x.p from campo c, (values
        ('1', 90, ${caja(-35.7, -35.709, -59.35, -59.34)}), ('2', 86, ${caja(-35.7, -35.709, -59.34, -59.331)}), ('3', 9, ${caja(-35.7, -35.709, -59.331, -59.33)})) x(n, ha, p) where c.nombre = '${CAMPO}';
    insert into animal (empresa_id, categoria, estado, origen, potrero_id)
      select '${EMPRESA}', 'vaca', 'activo', 'e2e-potrero', p.id from potrero p join campo c on c.id = p.campo_id, generate_series(1, 2) where c.nombre = '${CAMPO}' and p.nombre like '2%';`)
}
async function corregir(page: Page, numero: number) {
  const campo = page.getByRole('dialog', { name: 'Corregir el campo' })
  if (!(await campo.isVisible())) await page.getByRole('button', { name: 'Corregir el campo' }).click()
  await campo.getByRole('button', { name: new RegExp(`^${numero}[A-Z]`) }).click()
  const panel = page.getByRole('dialog', { name: new RegExp(`^Corregir el ${numero}[A-Z]`) })
  await expect(panel).toBeVisible()
  return panel
}

test.beforeAll(() => asegurarSegundoCampo())
test.beforeEach(sembrar)
test.afterAll(limpiar)

test('eliminar un potrero: el vacío se va, el que tiene animales dice qué hacer', async ({ page }) => {
  await entrar(page)
  await page.goto('/campos')
  await page.getByRole('radiogroup', { name: 'Qué campo estás viendo' }).getByRole('radio', { name: new RegExp(CAMPO) }).click()

  const dos = await corregir(page, 2)
  await expect(dos.getByText(/primero pasá sus 2 animales a otro potrero/)).toBeVisible()
  await expect(dos.getByRole('button', { name: 'Eliminar este potrero' })).toHaveCount(0)
  await foto(page, 'potrero-con-animales')
  await dos.getByRole('button', { name: 'Cerrar' }).click()

  const tres = await corregir(page, 3)
  await tres.getByRole('button', { name: 'Eliminar este potrero' }).scrollIntoViewIfNeeded()
  await foto(page, 'potrero-eliminar')
  await tres.getByRole('button', { name: 'Eliminar este potrero' }).click()
  await tres.getByRole('button', { name: 'No, dejarlo' }).click()
  expect(nombres()).toBe('1 2 3')
  await tres.getByRole('button', { name: 'Eliminar este potrero' }).click()
  await tres.getByRole('button', { name: /^Sí, eliminar el 3/ }).scrollIntoViewIfNeeded()
  await foto(page, 'potrero-confirmar')
  await tres.getByRole('button', { name: /^Sí, eliminar el 3/ }).click()
  await expect(page.getByText(/Listo: eliminaste el 3/)).toBeVisible()
  await expect(page.getByRole('dialog', { name: 'Corregir el campo' }).getByRole('button', { name: /^3[A-Z]/ })).toHaveCount(0)
  await foto(page, 'potrero-listo')
  expect(nombres()).toBe('1 2')
})

test('si le cargaron algo mientras tanto, no se elimina y dice por qué', async ({ page }) => {
  await entrar(page)
  await page.goto('/campos')
  await page.getByRole('radiogroup', { name: 'Qué campo estás viendo' }).getByRole('radio', { name: new RegExp(CAMPO) }).click()
  const tres = await corregir(page, 3)
  sql(`insert into animal (empresa_id, categoria, estado, origen, potrero_id) select '${EMPRESA}', 'vaca', 'activo', 'e2e-potrero', p.id from potrero p join campo c on c.id = p.campo_id where c.nombre = '${CAMPO}' and p.nombre like '3%'`)
  await tres.getByRole('button', { name: 'Eliminar este potrero' }).click()
  await tres.getByRole('button', { name: /^Sí, eliminar el 3/ }).click()
  await expect(tres.getByRole('alert')).toHaveText(/El 3[A-Z] tiene 1 animal\. Pasá la hacienda a otro potrero/)
  await foto(page, 'potrero-no-se-pudo')
  expect(nombres()).toBe('1 2 3')
})

test('cambiarle el número: la letra queda fija, no se repite y no pierde los animales', async ({ page }) => {
  await entrar(page)
  await page.goto('/campos')
  await page.getByRole('radiogroup', { name: 'Qué campo estás viendo' }).getByRole('radio', { name: new RegExp(CAMPO) }).click()
  const dos = await corregir(page, 2)
  const numero = dos.getByLabel('Número del potrero')
  await expect(numero).toHaveValue('2')
  await numero.fill('1')
  await expect(dos.getByText(/Ya hay un 1[A-Z] en este campo/)).toBeVisible()
  await expect(dos.getByRole('button', { name: 'Guardar' })).toBeDisabled()
  await numero.fill('')
  await expect(dos.getByRole('button', { name: 'Guardar' })).toBeDisabled()
  await numero.fill('012 Bajo')
  await expect(numero).toHaveValue('12')
  await foto(page, 'potrero-numero')
  await dos.getByRole('button', { name: 'Guardar' }).click()
  await expect(page.getByText(/Listo: el 2([A-Z]+) ahora es el 12\1/)).toBeVisible()
  await expect(page.getByRole('dialog', { name: 'Corregir el campo' }).getByRole('button', { name: /^12[A-Z].*2 cabezas/ })).toBeVisible()
  await foto(page, 'potrero-numero-listo')
  expect(nombres()).toBe('1 3 12')
})
