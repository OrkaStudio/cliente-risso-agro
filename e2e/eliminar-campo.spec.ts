import { execSync } from 'node:child_process'
import { expect, test, type Page } from '@playwright/test'
import { entrar } from './helpers'
import { asegurarSegundoCampo } from './mapa-e2e'

// Eliminar un campo (Lau, 23/12): una pantalla que pregunta sólo por lo que tiene.
// Cada test siembra su campo y lo limpia: no toca los compartidos. Sólo Supabase local.

const EMPRESA = 'e2e00000-0000-4000-8000-0000000000e1'
const sql = (q: string) => execSync('docker exec -i supabase_db_cliente-risso-agro psql -U postgres -tAq', { input: q }).toString().trim()
const foto = (page: Page, n: string) => (process.env.CAPTURA ? page.screenshot({ path: `${process.env.CAPTURA}/${n}.png` }) : undefined)

const NOMBRES = `('E2E La Loma', 'E2E La Loma destino')`
function limpiar() {
  sql(`
    delete from animal where origen = 'e2e-eliminar';
    delete from movimiento_financiero where empresa_id = '${EMPRESA}' and (campo_eliminado = 'E2E La Loma' or campo_id in (select id from campo where nombre in ${NOMBRES}));
    delete from campo where empresa_id = '${EMPRESA}' and nombre in ${NOMBRES};`)
}
/** Un campo terminado, con lo que se pida. */
function sembrar({ animales = 0, plata = false }) {
  limpiar()
  const cuadrado = (lat: number) => `'[[${lat},-59.35],[${lat},-59.339],[${lat - 0.009},-59.339],[${lat - 0.009},-59.35]]'::jsonb`
  sql(`
    insert into campo (empresa_id, nombre, contorno) values ('${EMPRESA}', 'E2E La Loma', ${cuadrado(-35.7)}), ('${EMPRESA}', 'E2E La Loma destino', ${cuadrado(-35.73)});
    insert into potrero (empresa_id, campo_id, nombre, poligono) select '${EMPRESA}', id, '1', contorno from campo where nombre in ${NOMBRES};
    insert into animal (empresa_id, categoria, estado, origen, potrero_id)
      select '${EMPRESA}', 'vaca', 'activo', 'e2e-eliminar', p.id from potrero p join campo c on c.id = p.campo_id, generate_series(1, ${animales}) where c.nombre = 'E2E La Loma';
    ${plata ? `insert into movimiento_financiero (empresa_id, campo_id, tipo, categoria_id, monto, estado, descripcion, fecha_devengo, fecha_vencimiento, fecha_cobro_pago)
      select '${EMPRESA}', c.id, 'gasto', k.id, x.monto, x.estado::estado_movimiento, x.que, x.f, x.f, case when x.estado = 'liquidado' then x.f end
      from campo c, (select id from categoria_movimiento where empresa_id is null order by nombre limit 1) k,
        (values (1000000, 'liquidado', 'E2E loma pagado', current_date), (2000000, 'pendiente', 'E2E loma falta', current_date + 40), (2000000, 'pendiente', 'E2E loma falta', current_date + 70)) x(monto, estado, que, f)
      where c.nombre = 'E2E La Loma';` : ''}`)
}
async function abrir(page: Page) {
  await entrar(page)
  await page.goto('/campos')
  await page.getByRole('radiogroup', { name: 'Qué campo estás viendo' }).getByRole('radio', { name: /E2E La Loma(?! destino)/ }).click()
  await page.getByRole('button', { name: 'Corregir el campo' }).click()
  await page.getByRole('button', { name: 'Eliminar este campo' }).click()
  const panel = page.getByRole('dialog', { name: 'Eliminar E2E La Loma' })
  await expect(panel.getByRole('button', { name: 'Eliminar E2E La Loma' })).toBeEnabled()
  return panel
}

test.beforeAll(() => asegurarSegundoCampo())
test.afterAll(limpiar)

test('eliminar un campo: pasa los animales, guarda lo pagado y borra lo que falta', async ({ page }) => {
  sembrar({ animales: 3, plata: true })
  const panel = await abrir(page)
  const eliminar = panel.getByRole('button', { name: 'Eliminar E2E La Loma' })
  await foto(page, 'elim-abre')
  // No viene nada elegido, y dice qué falta de a una cosa.
  await eliminar.click()
  await expect(panel.getByRole('alert')).toHaveText('Tocá qué pasa con los animales.')
  await panel.getByRole('button', { name: 'Pasarlos a otro campo' }).click()
  await eliminar.click()
  await expect(panel.getByRole('alert')).toHaveText('Tocá a qué campo van los animales.')
  const lista = panel.getByRole('radio', { name: /E2E La Loma destino/ })
  if (await lista.count()) await lista.click()
  else {
    await panel.getByRole('combobox', { name: 'Campo' }).click()
    await page.getByRole('option', { name: 'E2E La Loma destino' }).click()
  }
  await eliminar.click()
  await expect(panel.getByRole('alert')).toHaveText('Tocá a qué potrero de E2E La Loma destino van.')
  await foto(page, 'elim-potrero')
  const nombre = sql(`select p.nombre from potrero p join campo c on c.id = p.campo_id where c.nombre = 'E2E La Loma destino'`)
  await panel.getByRole('button', { name: new RegExp(nombre) }).first().click()
  await expect(panel.getByText(`Los 3 animales van al potrero ${nombre} de E2E La Loma destino`)).toBeVisible()
  await eliminar.click()
  await expect(panel.getByRole('alert')).toHaveText('Tocá si guardás o borrás lo que ya pagaste.')
  await panel.getByRole('group', { name: 'Lo que ya pagaste' }).getByRole('button', { name: 'Guardar' }).click()
  await eliminar.click()
  await expect(panel.getByRole('alert')).toHaveText('Tocá si guardás o borrás lo que falta pagar.')
  const falta = panel.getByRole('group', { name: 'Lo que falta pagar' })
  await expect(falta).toContainText('$ 4.000.000')
  await falta.getByRole('button', { name: 'Borrar' }).click()
  await falta.scrollIntoViewIfNeeded()
  await foto(page, 'elim-linea')
  await eliminar.click()
  await expect(page.getByText('Listo: eliminaste E2E La Loma')).toBeVisible()
  await expect(page.getByRole('radio', { name: /E2E La Loma(?! destino)/ })).toHaveCount(0)
  await foto(page, 'elim-listo')
  expect(sql(`select count(*) from animal a join potrero p on p.id = a.potrero_id join campo c on c.id = p.campo_id where a.origen = 'e2e-eliminar' and c.nombre = 'E2E La Loma destino'`)).toBe('3')
  expect(sql(`select string_agg(descripcion, ',') from movimiento_financiero where campo_eliminado = 'E2E La Loma'`)).toBe('E2E loma pagado')
  expect(sql(`select count(*) from movimiento_financiero where descripcion = 'E2E loma falta'`)).toBe('0')

  // Lo guardado se lee con su nombre en Plata, y se puede corregir sin pasarlo a otro campo.
  await page.goto('/analitica/movimientos')
  await page.getByRole('radiogroup', { name: 'Qué campo estás viendo' }).getByRole('radio', { name: /^Todos tus campos/ }).click()
  await expect(page.getByText(/E2E La Loma \(eliminado\)/).first()).toBeVisible()
  await foto(page, 'elim-plata')
})

test('eliminar un campo: borra animales y toda la plata', async ({ page }) => {
  sembrar({ animales: 1, plata: true })
  const panel = await abrir(page)
  await panel.getByRole('button', { name: 'Borrarlo' }).click()
  await panel.getByRole('group', { name: 'Lo que ya pagaste' }).getByRole('button', { name: 'Borrar' }).click()
  await panel.getByRole('group', { name: 'Lo que falta pagar' }).getByRole('button', { name: 'Borrar' }).click()
  await expect(panel.getByText('Lo que se borra no se recupera: el mapa, los potreros, los animales y la plata que borrás.')).toBeVisible()
  await panel.getByRole('button', { name: 'Eliminar E2E La Loma' }).click()
  await expect(page.getByText('Listo: eliminaste E2E La Loma')).toBeVisible()
  expect(sql(`select (select count(*) from animal where origen = 'e2e-eliminar') + (select count(*) from movimiento_financiero where descripcion like 'E2E loma%')`)).toBe('0')
})

test('eliminar un campo vacío: no pregunta nada', async ({ page }) => {
  sembrar({})
  const panel = await abrir(page)
  await expect(panel.getByText('No tiene animales ni plata.', { exact: false })).toBeVisible()
  await foto(page, 'elim-vacio')
  await panel.getByRole('button', { name: 'Eliminar E2E La Loma' }).click()
  await expect(page.getByText('Listo: eliminaste E2E La Loma')).toBeVisible()
  expect(sql(`select count(*) from campo where nombre = 'E2E La Loma'`)).toBe('0')
})

// Lau, 23/12: que el traspaso y lo que falta pagar queden bien después de eliminar, no sólo en la base.
test('eliminar un campo: los animales aparecen en el otro y lo que falta se sigue pagando desde la Agenda', async ({ page }) => {
  sembrar({ animales: 3, plata: true })
  const activos = () => sql(`select count(*) from animal where empresa_id = '${EMPRESA}' and estado = 'activo'`)
  const antes = activos()
  const panel = await abrir(page)
  await panel.getByRole('button', { name: 'Pasarlos a otro campo' }).click()
  const boton = panel.getByRole('radio', { name: /E2E La Loma destino/ })
  if (await boton.count()) await boton.click()
  else {
    await panel.getByRole('combobox', { name: 'Campo' }).click()
    await page.getByRole('option', { name: 'E2E La Loma destino' }).click()
  }
  await expect(panel.getByText('¿A qué potrero de E2E La Loma destino?', { exact: false })).toBeVisible()
  const nombre = sql(`select p.nombre from potrero p join campo c on c.id = p.campo_id where c.nombre = 'E2E La Loma destino'`)
  await panel.getByRole('button', { name: new RegExp(nombre) }).first().click()
  await panel.getByRole('group', { name: 'Lo que ya pagaste' }).getByRole('button', { name: 'Guardar' }).click()
  await panel.getByRole('group', { name: 'Lo que falta pagar' }).getByRole('button', { name: 'Guardar' }).click()
  await foto(page, 'elim-guardar')
  await panel.getByRole('button', { name: 'Eliminar E2E La Loma' }).click()
  await expect(page.getByText('Listo: eliminaste E2E La Loma')).toBeVisible()

  // Los animales: ni uno más ni uno menos, contados en el campo nuevo, y su ficha dice de dónde vinieron.
  expect(activos()).toBe(antes)
  const barra = page.getByRole('radiogroup', { name: 'Qué campo estás viendo' })
  await expect(barra.getByRole('radio', { name: /E2E La Loma destino/ })).toContainText('3 cab')
  await barra.getByRole('radio', { name: /E2E La Loma destino/ }).click()
  await page.getByRole('link', { name: 'Hacienda', exact: true }).click()
  await page.getByRole('button', { name: new RegExp(`Ver los animales del ${nombre}`) }).click()
  await foto(page, 'elim-hacienda')
  await page.goto(`/hacienda/${sql(`select id from animal where origen = 'e2e-eliminar' limit 1`)}`)
  await expect(page.getByText(/Venía del \S+ de E2E La Loma \(eliminado\)/).first()).toBeVisible()
  await foto(page, 'elim-ficha')

  // Lo que falta: sigue en la Agenda con el nombre del campo, y se puede pagar.
  await barra.getByRole('radio', { name: /^Todos tus campos/ }).click()
  await page.getByRole('link', { name: 'Agenda', exact: true }).click()
  await page.getByRole('radio', { name: 'Lista por semana' }).click()
  const filas = page.getByRole('button', { name: /Pagás: E2E loma falta/ })
  await expect(filas).toHaveCount(2)
  await filas.first().scrollIntoViewIfNeeded()
  await foto(page, 'elim-agenda')
  await filas.first().click()
  const pagar = page.getByRole('dialog', { name: 'E2E loma falta' })
  await expect(pagar.getByText('E2E La Loma (eliminado)').first()).toBeVisible()
  await pagar.getByRole('group', { name: 'Cuándo' }).getByRole('button', { name: 'Hoy' }).click()
  await pagar.getByRole('group', { name: 'Cómo' }).getByRole('button', { name: 'Transferencia' }).click()
  await foto(page, 'elim-pagar')
  await pagar.getByRole('button', { name: 'Marcar pagado' }).click()
  await expect(pagar).toBeHidden()
  expect(sql(`select string_agg(estado::text, ',' order by fecha_vencimiento) from movimiento_financiero where descripcion = 'E2E loma falta' and campo_eliminado = 'E2E La Loma'`)).toBe('liquidado,pendiente')
})
