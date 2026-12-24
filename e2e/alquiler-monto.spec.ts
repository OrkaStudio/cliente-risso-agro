import { execSync } from 'node:child_process'
import { expect, test, type Page } from '@playwright/test'
import { entrar } from './helpers'

// El alquiler que se actualiza (Grancar, 22/12): un monto nuevo para los pagos que siguen, al pagar o antes.
const sql = (q: string) => execSync('docker exec -i supabase_db_cliente-risso-agro psql -U postgres -At -v ON_ERROR_STOP=1', { input: q }).toString().trim()
const CAMPO = "(select c.id from campo c join empresa e on e.id = c.empresa_id where c.nombre = 'E2E Campo base' and e.nombre = 'E2E Pruebas')"
const SERIE = '00000000-0000-4000-8000-00000000e2e7'
const montos = () => sql(`select string_agg(round(monto)::text || ':' || estado, ' ' order by fecha_vencimiento) from movimiento_financiero where serie_id = '${SERIE}'`)

// Cinco pagos por trimestre: el primero ya pagado y el segundo vence en 3 días.
test.beforeEach(() => {
  sql(`delete from movimiento_financiero where serie_id = '${SERIE}';
    insert into movimiento_financiero (empresa_id, campo_id, categoria_id, tipo, monto, estado, fecha_devengo, fecha_vencimiento, fecha_cobro_pago, descripcion, serie_id, created_by, revisado_at)
    select c.empresa_id, c.id, (select id from categoria_movimiento where nombre = 'Alquiler de campo' and empresa_id is null), 'gasto', 100000, (case when i = 1 then 'liquidado' else 'pendiente' end)::estado_movimiento, f, f, case when i = 1 then f end,
      'Alquiler E2E se actualiza · $ 100.000 · hasta 31/12/2030 (cuota ' || i || '/5)', '${SERIE}', (select user_id from miembro_empresa where empresa_id = c.empresa_id order by (rol = 'dueno') desc limit 1), now()
    from campo c, generate_series(1, 5) i, lateral (select (current_date + 3 + make_interval(months => 3 * (i - 2)))::date f) x where c.id = ${CAMPO};`)
})
test.afterAll(() => { sql(`delete from movimiento_financiero where serie_id = '${SERIE}'`) })

async function abrir(page: Page) {
  await entrar(page)
  await page.getByRole('link', { name: 'Agenda', exact: true }).click()
  await page.getByRole('radio', { name: 'Lista por semana' }).click()
  await page.getByRole('button', { name: /Pagás: Alquiler E2E se actualiza/ }).first().click()
  const panel = page.getByRole('dialog', { name: 'Alquiler E2E se actualiza' })
  await expect(panel).toBeVisible()
  return panel
}
const foto = (page: Page, n: string) => (process.env.CAPTURA ? page.screenshot({ path: `${process.env.CAPTURA}/${n}.png` }) : null)

test('alquiler: al pagar otro monto, pregunta por los que siguen y «Deshacer» vuelve todo', async ({ page }) => {
  const panel = await abrir(page)
  await panel.getByRole('button', { name: 'Fue otro monto' }).click()
  // Con el mismo monto no hay nada que preguntar.
  const alcance = panel.getByRole('group', { name: 'Para cuáles vale el monto nuevo' })
  await expect(alcance).toBeHidden()
  await panel.getByRole('textbox', { name: 'Cuánto fue' }).fill('125000')
  await panel.getByRole('group', { name: 'Cuándo' }).getByRole('button', { name: 'Hoy' }).click()
  await panel.getByRole('button', { name: /^Marcar pagado/ }).click()
  await expect(panel.getByRole('alert')).toContainText('Tocá si los que siguen también cambian')
  expect(montos()).toBe('100000:liquidado 100000:pendiente 100000:pendiente 100000:pendiente 100000:pendiente')
  await alcance.getByRole('button', { name: 'Sí, los 3 que siguen' }).click()
  await expect(panel.getByRole('status').filter({ hasText: 'Esto va a pasar' })).toContainText('pasan de $100.000 a $125.000')
  await foto(page, 'pagar')
  await panel.getByRole('button', { name: /^Marcar pagado/ }).click()
  await expect(panel).toBeHidden()
  await expect(page.getByText(/Los 3 que siguen quedaron en \$125.000/)).toBeVisible()
  expect(montos()).toBe('100000:liquidado 125000:liquidado 125000:pendiente 125000:pendiente 125000:pendiente')
  await page.getByRole('button', { name: 'Deshacer' }).click()
  await expect.poll(montos).toBe('100000:liquidado 100000:pendiente 100000:pendiente 100000:pendiente 100000:pendiente')
})

test('alquiler: al pagar otro monto, «No, sólo éste» deja los demás igual', async ({ page }) => {
  const panel = await abrir(page)
  await panel.getByRole('button', { name: 'Fue otro monto' }).click()
  await panel.getByRole('textbox', { name: 'Cuánto fue' }).fill('125000')
  await panel.getByRole('button', { name: 'No, sólo éste' }).click()
  await panel.getByRole('group', { name: 'Cuándo' }).getByRole('button', { name: 'Hoy' }).click()
  await panel.getByRole('button', { name: /^Marcar pagado/ }).click()
  await expect(panel).toBeHidden()
  expect(montos()).toBe('100000:liquidado 125000:liquidado 100000:pendiente 100000:pendiente 100000:pendiente')
})

test('alquiler: si le avisaron el aumento, se cambia antes de pagar', async ({ page }) => {
  const panel = await abrir(page)
  await panel.getByRole('button', { name: /¿Cambió el alquiler\?/ }).click()
  await panel.getByRole('button', { name: 'Cambiar el monto' }).click()
  await expect(panel.getByRole('alert')).toContainText('Escribí el monto nuevo')
  await panel.getByRole('textbox', { name: 'El monto nuevo' }).fill('130000')
  await panel.getByRole('button', { name: 'Éste y los 3 que siguen' }).click()
  await foto(page, 'antes')
  await panel.getByRole('button', { name: 'Cambiar a $130.000' }).click()
  await expect(panel).toBeHidden()
  // Lo pagado no se toca.
  expect(montos()).toBe('100000:liquidado 130000:pendiente 130000:pendiente 130000:pendiente 130000:pendiente')
  // Y el pago abierto de nuevo no muestra más el monto viejo.
  await foto(page, 'despues')
  await page.getByRole('button', { name: 'Deshacer' }).click()
  await expect.poll(montos).toBe('100000:liquidado 100000:pendiente 100000:pendiente 100000:pendiente 100000:pendiente')
})

test('pagar: «Otra» pide escribir cuál, y se lee con esas palabras', async ({ page }) => {
  const panel = await abrir(page)
  await panel.getByRole('group', { name: 'Cuándo' }).getByRole('button', { name: 'Hoy' }).click()
  await panel.getByRole('group', { name: 'Cómo' }).getByRole('button', { name: 'Otra' }).click()
  await panel.getByRole('button', { name: /^Marcar pagado/ }).click()
  await expect(panel.getByRole('alert')).toContainText('Escribí cómo lo pagaste')
  await panel.getByRole('textbox', { name: '¿Cuál?' }).fill('Canje por terneros')
  await foto(page, 'otra')
  await panel.getByRole('button', { name: /^Marcar pagado/ }).click()
  await expect(panel).toBeHidden()
  expect(sql(`select medio_pago || ':' || cheque_banco from movimiento_financiero where serie_id = '${SERIE}' and medio_pago is not null`)).toBe('otro:Canje por terneros')
  await page.goto('/analitica/movimientos?q=Alquiler%20E2E%20se%20actualiza&rango=anio')
  await page.getByText('Alquiler E2E se actualiza').first().click()
  await expect(page.getByRole('dialog')).toContainText('Canje por terneros')
})

test('alquiler ya cargado: se agrega cuándo empezó el contrato, en todos los pagos, y se deshace', async ({ page }) => {
  const textos = () => sql(`select count(*) filter (where descripcion like '%$ 100.000 · desde 15/03/2025 · hasta 31/12/2030 (cuota %') || '/' || count(*) from movimiento_financiero where serie_id = '${SERIE}'`)
  const antes = montos()
  const panel = await abrir(page)
  await foto(page, 'inicio-dato')
  await panel.getByRole('button', { name: 'Agregar la fecha' }).click()
  await panel.getByRole('button', { name: 'Guardar la fecha' }).click()
  await expect(panel.getByRole('alert')).toContainText('Elegí cuándo empezó')
  await panel.getByRole('button', { name: 'Cuándo empezó el contrato' }).click()
  const cal = page.getByRole('dialog', { name: 'Calendario' })
  await cal.getByRole('button', { name: 'Elegir mes y año' }).click()
  await cal.getByRole('button', { name: '2025', exact: true }).click()
  await cal.getByRole('button', { name: 'marzo de 2025' }).click()
  await cal.getByRole('button', { name: '15', exact: true }).click()
  await expect(cal).toBeHidden()
  await expect(panel.getByRole('button', { name: 'Fue otro monto' })).toBeHidden()
  await foto(page, 'inicio-poner')
  await panel.getByRole('button', { name: 'Guardar la fecha' }).click()
  await expect(panel).toBeHidden()
  expect(textos()).toBe('5/5')
  expect(montos()).toBe(antes)
  await page.getByRole('button', { name: 'Deshacer' }).click()
  await expect.poll(textos).toBe('0/5')
  expect(montos()).toBe(antes)
})

test('alquiler nuevo: con el inicio puesto, «5 años» cuenta desde ahí', async ({ page }) => {
  // Como en Chrome nuevo, donde los scroll devuelven una promesa (a Lau se le rompió la pantalla, 22/12).
  await page.addInitScript(() => {
    for (const k of ['scrollTo', 'scrollBy', 'scrollIntoView'] as const) {
      const original = Element.prototype[k] as (...a: unknown[]) => void
      Object.defineProperty(Element.prototype, k, { configurable: true, writable: true, value(this: Element, ...a: unknown[]) { original.apply(this, a); return Promise.resolve() } })
    }
  })
  await entrar(page)
  await page.getByRole('radiogroup', { name: 'Qué campo estás viendo' }).getByRole('radio', { name: /^Todos tus campos/ }).click()
  await page.getByRole('link', { name: 'Plata', exact: true }).click()
  await page.getByRole('button', { name: 'Anotar un movimiento' }).click()
  await page.getByRole('dialog', { name: 'Anotar plata' }).getByRole('button', { name: /¿Es el alquiler de un campo\?/ }).click()
  await page.getByRole('dialog', { name: '¿De qué campo?' }).getByRole('button', { name: /E2E Campo base/ }).click()
  await page.getByRole('dialog', { name: '¿En qué está pactado?' }).getByRole('button', { name: /En pesos/ }).click()
  const cuanto = page.getByRole('dialog', { name: '¿Cuánto?' })
  await cuanto.getByRole('textbox').fill('77777')
  const vence = cuanto.getByRole('button', { name: 'Cuándo vence el contrato' })
  // Elegido antes de poner el inicio: al ponerlo, sigue siendo de 5 años.
  await cuanto.getByRole('button', { name: '5 años', exact: true }).click()
  const anio = new Date().getFullYear() - 2
  await cuanto.getByRole('button', { name: 'Cuándo empezó el contrato' }).click()
  const cal = page.getByRole('dialog', { name: 'Calendario' })
  await cal.getByRole('button', { name: 'Elegir mes y año' }).click()
  await cal.getByRole('button', { name: String(anio), exact: true }).click()
  await cal.getByRole('button', { name: `marzo de ${anio}` }).click()
  await cal.getByRole('button', { name: '15', exact: true }).click()
  await expect(vence).toContainText(`14 de marzo de ${anio + 5}`)
  await expect(cuanto.getByRole('button', { name: '1 año', exact: true })).toHaveCount(0)
  await expect(cuanto).toContainText('Tocá cuánto dura o elegí la fecha.')
  await expect(cuanto).toContainText(/Es sólo un dato informativo\. No cargamos los pagos anteriores al .+\./)
  await expect(cal).toBeHidden()
  await vence.scrollIntoViewIfNeeded()
  await foto(page, 'inicio-nuevo')
  await cuanto.getByRole('button', { name: 'Seguir' }).click()
  const resumen = page.getByRole('dialog', { name: 'Así queda' })
  await expect(resumen).toContainText(`El contrato empezó el 15 de marzo de ${anio}`)
  await expect(resumen).toContainText('los anteriores no')
  await expect(resumen.getByText('El contrato empezó')).toBeInViewport()
  await foto(page, 'inicio-resumen')
  await resumen.getByRole('button', { name: 'Guardar el alquiler' }).click()
  await expect(page.getByText(/Listo: anotamos el alquiler/)).toBeVisible()
  const de = "from movimiento_financiero where monto = 77777 and estado = 'pendiente'"
  expect(sql(`select count(*) = count(*) filter (where descripcion like '%$ 77.777 · desde 15/03/${anio} · hasta 14/03/${anio + 5} (cuota %') and count(*) > 0 ${de}`)).toBe('t')
  // El inicio no carga ni un pago de antes: ni en la Agenda ni en los gastos.
  expect(sql(`select count(*) from movimiento_financiero where monto = 77777 and fecha_vencimiento < current_date - 1`)).toBe('0')
  sql(`delete ${de}`)
})

test('alquiler nuevo: un «próximo pago» en el pasado avisa que quedan vencidos', async ({ page }) => {
  await entrar(page)
  await page.getByRole('radiogroup', { name: 'Qué campo estás viendo' }).getByRole('radio', { name: /^Todos tus campos/ }).click()
  await page.getByRole('link', { name: 'Plata', exact: true }).click()
  await page.getByRole('button', { name: 'Anotar un movimiento' }).click()
  await page.getByRole('dialog', { name: 'Anotar plata' }).getByRole('button', { name: /¿Es el alquiler de un campo\?/ }).click()
  await page.getByRole('dialog', { name: '¿De qué campo?' }).getByRole('button', { name: /E2E Campo base/ }).click()
  await page.getByRole('dialog', { name: '¿En qué está pactado?' }).getByRole('button', { name: /En pesos/ }).click()
  const cuanto = page.getByRole('dialog', { name: '¿Cuánto?' })
  await cuanto.getByRole('textbox').fill('77777')
  await cuanto.getByRole('button', { name: 'El próximo pago' }).click()
  const cal = page.getByRole('dialog', { name: 'Calendario' })
  await cal.getByRole('button', { name: 'Mes anterior' }).click()
  await cal.getByRole('button', { name: 'Mes anterior' }).click()
  await cal.getByRole('button', { name: '15', exact: true }).click()
  await cuanto.getByRole('button', { name: '1 año', exact: true }).click()
  await cuanto.getByRole('button', { name: 'Seguir' }).click()
  const resumen = page.getByRole('dialog', { name: 'Así queda' })
  await expect(resumen.getByText(/pagos con fecha anterior a hoy/)).toBeVisible()
  await foto(page, 'atrasados')
})
