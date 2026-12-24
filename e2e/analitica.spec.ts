import { execSync } from 'node:child_process'
import { test, expect, type Locator } from '@playwright/test'
import { entrar } from './helpers'

/** Toca una categoría: si no está entre las más usadas, abre «Otra». */
async function enQue(panel: Locator, nombre: string) {
  const chip = panel.getByRole('group', { name: 'En qué' }).getByRole('button', { name: nombre, exact: true })
  if (!(await chip.count())) await panel.getByRole('group', { name: 'En qué' }).getByRole('button', { name: /^Ver las \d+$/ }).click()
  await chip.click()
}

test('plata: anotar un gasto, verlo en los movimientos y buscarlo', async ({ page }) => {
  const desc = `E2E gasto ${Date.now()}`
  // Distinto en cada corrida: con el mismo monto el mismo día, la app avisa que ya hay uno igual.
  const monto = 10_000 + (Date.now() % 80_000)
  const enPesos = `$${monto.toLocaleString('es-AR')}`
  await entrar(page)

  await page.getByRole('link', { name: 'Plata', exact: true }).click()
  await expect(page.getByRole('heading', { name: 'Lo que viene' })).toBeVisible()
  await expect(page.getByRole('heading', { name: 'En qué se va' })).toBeVisible()
  await expect(page.getByRole('heading', { name: 'Qué rinde' })).toBeVisible()

  // «Anotar un movimiento» (24/11): no dice si salió o entró, se toca.
  await page.getByRole('button', { name: 'Anotar un movimiento' }).click()
  const panel = page.getByRole('dialog', { name: 'Anotar plata' })
  await panel.getByRole('radio', { name: 'Salió' }).click()
  await panel.getByRole('textbox', { name: 'Cuánto' }).fill(String(monto))
  // En pasos: sin decir en qué, no sigue: lo dice.
  await panel.getByRole('button', { name: 'Seguir' }).click()
  await expect(panel.getByText('Tocá en qué se fue.')).toBeVisible()

  await enQue(panel, 'Combustible')
  await panel.getByRole('button', { name: 'Seguir' }).click()
  await panel.getByRole('group', { name: 'De qué campo' }).getByRole('button', { name: 'E2E Campo base' }).click()
  await panel.getByRole('group', { name: 'Cómo' }).getByRole('button', { name: 'Efectivo' }).click()
  // El día viene en hoy, a la vista en el calendario.
  await panel.getByRole('button', { name: 'Seguir' }).click()
  await panel.getByRole('textbox', { name: 'Qué fue' }).fill(desc)
  await panel.getByRole('button', { name: `Anotar ${enPesos}` }).click()
  await expect(panel).toBeHidden()

  // En los movimientos del mes, y se encuentra buscándolo.
  await page.getByRole('link', { name: 'Ver los movimientos' }).click()
  await page.getByRole('textbox', { name: 'Buscar un movimiento' }).fill(desc)
  const fila = page.getByRole('listitem').filter({ hasText: desc })
  await expect(fila).toHaveCount(1)
  await expect(fila).toContainText(`−${enPesos}`)
  await expect(fila).toContainText('Combustible')
})

test('plata: un gasto en cuotas va a la Agenda', async ({ page }) => {
  await entrar(page)
  await page.getByRole('link', { name: 'Plata', exact: true }).click()
  await page.getByRole('button', { name: 'Anotar un movimiento' }).click()
  const panel = page.getByRole('dialog', { name: 'Anotar plata' })
  await panel.getByRole('radio', { name: 'Salió' }).click()
  await panel.getByRole('textbox', { name: 'Cuánto' }).fill('90000')
  await enQue(panel, 'Combustible')
  await panel.getByRole('button', { name: 'Seguir' }).click()
  await panel.getByRole('group', { name: 'De qué campo' }).getByRole('button', { name: 'E2E Campo base' }).click()
  await panel.getByRole('group', { name: 'Cuándo' }).getByRole('button', { name: 'En varios pagos' }).click()

  // A plazos: se tocan los días (30, 60, 90) y el total se divide.
  const varios = page.getByRole('dialog', { name: 'Lo pagás en varios pagos' })
  await varios.getByRole('radio', { name: /^A plazos/ }).click()
  for (const d of ['30 días', '60 días', '90 días']) await varios.getByRole('group', { name: 'A cuántos días' }).getByRole('button', { name: d }).click()
  await expect(varios.getByRole('region', { name: 'Cómo queda' })).toContainText('3 pagos')
  await expect(varios.getByRole('region', { name: 'Cómo queda' })).toContainText('$90.000 en total')
  // Se puede volver atrás al paso de antes.
  await varios.getByRole('button', { name: 'Volver' }).click()
  await expect(page.getByRole('dialog', { name: 'Anotar plata' })).toBeVisible()
  await page.getByRole('dialog', { name: 'Anotar plata' }).getByRole('group', { name: 'Cuándo' }).getByRole('button', { name: 'En varios pagos' }).click()
  await varios.getByRole('button', { name: 'Anotar 3 pagos de $30k' }).click()
  await expect(varios).toBeHidden()
  await expect(page.getByText('Listo: 3 pagos de $30.000 en la Agenda')).toBeVisible()
})

test('plata: el alquiler de un campo, paso a paso, queda en la Agenda', async ({ page }) => {
  await entrar(page)
  await page.getByRole('radiogroup', { name: 'Qué campo estás viendo' }).getByRole('radio', { name: /^Todos tus campos/ }).click()
  await page.getByRole('link', { name: 'Plata', exact: true }).click()
  // El alquiler entra por «Anotar un movimiento» (24/11).
  await page.getByRole('button', { name: 'Anotar un movimiento' }).click()
  await page.getByRole('dialog', { name: 'Anotar plata' }).getByRole('button', { name: /¿Es el alquiler de un campo\?/ }).click()
  // Sin campo elegido en la barra, pregunta cuál (aunque ninguno esté marcado como alquilado).
  await page.getByRole('dialog', { name: '¿De qué campo?' }).getByRole('button', { name: /E2E Campo base/ }).click()
  await page.getByRole('dialog', { name: '¿En qué está pactado?' }).getByRole('button', { name: /En pesos/ }).click()
  const cuanto = page.getByRole('dialog', { name: '¿Cuánto?' })
  await cuanto.getByRole('button', { name: 'Seguir' }).click()
  await expect(cuanto.getByRole('alert')).toBeVisible()
  await cuanto.getByRole('textbox').fill('100000')
  // Sin fecha de fin no sigue: los pagos van hasta que vence el contrato (21/12).
  await cuanto.getByRole('button', { name: 'Seguir' }).click()
  await expect(cuanto.getByRole('alert')).toContainText('cuándo vence')
  await cuanto.getByRole('button', { name: '1 año', exact: true }).click()
  await cuanto.getByRole('button', { name: 'Seguir' }).click()
  const resumen = page.getByRole('dialog', { name: 'Así queda' })
  // $100.000 por mes durante un año: 12 pagos, sin tener que decir de nuevo cada cuánto.
  await expect(resumen).toContainText('$ 100.000')
  await expect(resumen).toContainText('Son 12 pagos')
  await resumen.getByRole('button', { name: 'Guardar el alquiler' }).click()
  await expect(resumen).toBeHidden()
  await expect(page.getByText(/Listo: anotamos el alquiler de E2E Campo base/)).toBeVisible()
})

test('plata: a un campo alquilado sin su alquiler se le ofrece cargarlo a la vista, y al guardarlo el aviso se va (22/12)', async ({ page }) => {
  const sql = (q: string) => execSync('docker exec -i supabase_db_cliente-risso-agro psql -U postgres -v ON_ERROR_STOP=1', { input: q })
  const CAMPO = "(select c.id from campo c join empresa e on e.id = c.empresa_id where c.nombre = 'E2E Campo base' and e.nombre = 'E2E Pruebas')"
  // Los alquileres que cargaron las otras pruebas dejan de contar: se anulan, como haría la persona.
  sql(`update movimiento_financiero set estado = 'anulado' where campo_id = ${CAMPO} and categoria_id in (select id from categoria_movimiento where nombre = 'Alquiler de campo'); update campo set tipo = 'alquilado' where id = ${CAMPO};`)
  try {
    await entrar(page)
    await page.getByRole('radiogroup', { name: 'Qué campo estás viendo' }).getByRole('radio', { name: /^Todos tus campos/ }).click()
    await page.getByRole('link', { name: 'Plata', exact: true }).click()
    const falta = page.getByRole('region', { name: 'Falta cargar el alquiler de E2E Campo base' })
    await expect(falta).toBeVisible()
    if (process.env.CAPTURA) await page.screenshot({ path: `${process.env.CAPTURA}/plata.png` })
    await falta.getByRole('button', { name: 'Cargar el alquiler' }).click()
    // Directo al alquiler, con ese campo; no a «Anotar plata».
    await page.getByRole('dialog', { name: '¿De qué campo?' }).getByRole('button', { name: /E2E Campo base/ }).click()
    await page.getByRole('dialog', { name: '¿En qué está pactado?' }).getByRole('button', { name: /En pesos/ }).click()
    const cuanto = page.getByRole('dialog', { name: '¿Cuánto?' })
    await cuanto.getByRole('textbox').fill('100000')
    await cuanto.getByRole('button', { name: '1 año', exact: true }).click()
    await cuanto.getByRole('button', { name: 'Seguir' }).click()
    // El aviso de «ya tiene un alquiler» no salta por el que se está guardando (Lau, 22/12): se mira cada cambio hasta que se cierra.
    await page.evaluate(() => {
      const w = window as unknown as { salto?: boolean }
      new MutationObserver(() => { if (document.body.textContent?.includes('ya tiene un alquiler cargado')) w.salto = true }).observe(document.body, { childList: true, subtree: true, characterData: true })
    })
    await page.getByRole('dialog', { name: 'Así queda' }).getByRole('button', { name: 'Guardar el alquiler' }).click()
    await expect(page.getByText(/Listo: anotamos el alquiler de E2E Campo base/)).toBeVisible()
    await expect(falta).toBeHidden()
    await expect(page.getByRole('dialog', { name: 'Así queda' })).toBeHidden()
    expect(await page.evaluate(() => (window as unknown as { salto?: boolean }).salto ?? false)).toBe(false)
  } finally {
    sql(`update campo set tipo = 'propio' where id = ${CAMPO};`)
  }
})

test('plata: el alquiler se puede pactar por bimestre, trimestre o semestre, y por hectárea', async ({ page }) => {
  await entrar(page)
  await page.getByRole('radiogroup', { name: 'Qué campo estás viendo' }).getByRole('radio', { name: /^Todos tus campos/ }).click()
  await page.getByRole('link', { name: 'Plata', exact: true }).click()
  await page.getByRole('button', { name: 'Anotar un movimiento' }).click()
  await page.getByRole('dialog', { name: 'Anotar plata' }).getByRole('button', { name: /¿Es el alquiler de un campo\?/ }).click()
  await page.getByRole('dialog', { name: '¿De qué campo?' }).getByRole('button', { name: /E2E Campo base/ }).click()
  await page.getByRole('dialog', { name: '¿En qué está pactado?' }).getByRole('button', { name: /En pesos/ }).click()
  const cuanto = page.getByRole('dialog', { name: '¿Cuánto?' })
  await cuanto.getByRole('textbox').fill('600000')
  await cuanto.getByRole('button', { name: '2 años', exact: true }).click()
  const resumen = page.getByRole('dialog', { name: 'Así queda' })
  // Lo que se pacta por período se paga con ese período.
  for (const [por, pagos] of [['Bimestre', 12], ['Trimestre', 8], ['Semestre', 4]] as const) {
    await cuanto.getByRole('button', { name: por, exact: true }).click()
    await cuanto.getByRole('button', { name: 'Seguir' }).click()
    await expect(resumen).toContainText(`Son ${pagos} pagos`)
    await expect(resumen).toContainText('$ 600.000')
    await resumen.getByRole('button', { name: 'Volver' }).click()
  }
  // Por año no se adivina en cuántas veces: se pregunta ahí mismo.
  await cuanto.getByRole('button', { name: 'Año', exact: true }).click()
  await cuanto.getByRole('button', { name: 'Seguir' }).click()
  await expect(cuanto.getByRole('alert')).toContainText('en cuántos pagos')
  await cuanto.getByRole('group', { name: 'En cuántos pagos por año' }).getByRole('button', { name: '6', exact: true }).click()
  await cuanto.getByRole('button', { name: 'Seguir' }).click()
  await expect(resumen).toContainText('Son 12 pagos')
  await expect(resumen).toContainText('$ 100.000')
})

test('plata: un contrato a 5 años se carga con un toque o eligiendo año y mes (Grancar, 22/12)', async ({ page }) => {
  await entrar(page)
  await page.getByRole('radiogroup', { name: 'Qué campo estás viendo' }).getByRole('radio', { name: /^Todos tus campos/ }).click()
  await page.getByRole('link', { name: 'Plata', exact: true }).click()
  await page.getByRole('button', { name: 'Anotar un movimiento' }).click()
  await page.getByRole('dialog', { name: 'Anotar plata' }).getByRole('button', { name: /¿Es el alquiler de un campo\?/ }).click()
  await page.getByRole('dialog', { name: '¿De qué campo?' }).getByRole('button', { name: /E2E Campo base/ }).click()
  await page.getByRole('dialog', { name: '¿En qué está pactado?' }).getByRole('button', { name: /En pesos/ }).click()
  const cuanto = page.getByRole('dialog', { name: '¿Cuánto?' })
  await cuanto.getByRole('textbox').fill('123456')
  const vence = cuanto.getByRole('button', { name: 'Cuándo vence el contrato' })
  const anio = new Date().getFullYear() + 5
  // Sin nada elegido: el mes abre los años, y con año, mes y día alcanza.
  await vence.click()
  const cal = page.getByRole('dialog', { name: 'Calendario' })
  await cal.getByRole('button', { name: 'Elegir mes y año' }).click()
  if (process.env.CAPTURA) await page.screenshot({ path: `${process.env.CAPTURA}/anios.png` })
  await cal.getByRole('group', { name: 'Año', exact: true }).getByRole('button', { name: String(anio), exact: true }).click()
  await cal.getByRole('button', { name: `marzo de ${anio}` }).click()
  await cal.getByRole('button', { name: '15', exact: true }).click()
  await expect(vence).toContainText(`15 de marzo de ${anio}`)
  // Y el atajo.
  await cuanto.getByRole('button', { name: '5 años', exact: true }).click()
  await expect(vence).toContainText(String(anio))
  if (process.env.CAPTURA) await page.screenshot({ path: `${process.env.CAPTURA}/cinco.png` })
  await cuanto.getByRole('button', { name: 'Seguir' }).click()
  const resumen = page.getByRole('dialog', { name: 'Así queda' })
  await expect(resumen).toContainText('Son 60 pagos')
  await resumen.getByRole('button', { name: 'Guardar el alquiler' }).click()
  await expect(page.getByText(/60 pagos en la Agenda/)).toBeVisible()
  // Los 60 quedaron en la base, no sólo en el cartel.
  const n = execSync(`docker exec -i supabase_db_cliente-risso-agro psql -U postgres -At`, { input: 'select count(*) from movimiento_financiero where monto = 123456 and serie_id = (select serie_id from movimiento_financiero where monto = 123456 order by created_at desc limit 1);' })
  expect(n.toString().trim()).toBe('60')
})

test('plata: el alquiler en kilos se ve en kilos, sin pesos calculados, hasta la Agenda', async ({ page }) => {
  await entrar(page)
  await page.getByRole('radiogroup', { name: 'Qué campo estás viendo' }).getByRole('radio', { name: /^Todos tus campos/ }).click()
  await page.getByRole('link', { name: 'Plata', exact: true }).click()
  await page.getByRole('button', { name: 'Anotar un movimiento' }).click()
  await page.getByRole('dialog', { name: 'Anotar plata' }).getByRole('button', { name: /¿Es el alquiler de un campo\?/ }).click()
  await page.getByRole('dialog', { name: '¿De qué campo?' }).getByRole('button', { name: /E2E Campo base/ }).click()
  await page.getByRole('dialog', { name: '¿En qué está pactado?' }).getByRole('button', { name: /novillo/ }).click()
  const cuanto = page.getByRole('dialog', { name: '¿Cuántos kg?' })
  await cuanto.getByRole('textbox').fill('70')
  await cuanto.getByRole('button', { name: 'Trimestre', exact: true }).click()
  await cuanto.getByRole('button', { name: 'Por todo el campo' }).click()
  await cuanto.getByRole('button', { name: '1 año', exact: true }).click()
  await expect(cuanto).not.toContainText('$')
  await cuanto.getByRole('button', { name: 'Seguir' }).click()
  const resumen = page.getByRole('dialog', { name: 'Así queda' })
  await expect(resumen).toContainText('Son 4 pagos')
  await expect(resumen).toContainText('70 kg de novillo')
  await expect(resumen).not.toContainText('$')
  await resumen.getByRole('button', { name: 'Guardar el alquiler' }).click()
  await expect(page.getByText(/Listo: anotamos el alquiler de E2E Campo base/)).toBeVisible()
  await expect(resumen).toBeHidden()

  // En la Agenda se ven los kilos, y al pagar los pesos los pone él.
  await page.getByRole('link', { name: 'Agenda', exact: true }).click()
  await page.getByRole('radio', { name: 'Lista por semana' }).click()
  await page.getByRole('button', { name: /Alquiler E2E Campo base.*−70 kg/s }).first().click()
  const pagar = page.getByRole('dialog', { name: 'Alquiler E2E Campo base' })
  await expect(pagar).toContainText('Contrato hasta')
  await expect(pagar).toContainText('Lo pactado: 70 kg.')
  const pesos = pagar.getByRole('textbox', { name: 'Cuántos pesos fueron' })
  await expect(pesos).toHaveValue('')
  await pagar.getByRole('button', { name: 'Marcar pagado' }).click()
  await expect(pagar.getByRole('alert')).toContainText('Escribí cuánto fue')
  await pesos.fill('280000')
  await pagar.getByRole('button', { name: 'Hoy', exact: true }).click()
  await pagar.getByRole('button', { name: /Marcar pagado/ }).click()
  await expect(page.getByText(/Listo: pagaste alquiler E2E Campo base/)).toBeVisible()
  // Al deshacerlo vuelve a quedar en kilos, no con los pesos de recién.
  await page.getByRole('button', { name: 'Deshacer' }).click()
  await expect(page.getByRole('button', { name: /Alquiler E2E Campo base.*70 kg.*Ya lo pagué/s }).first()).toBeVisible()
})

test('plata: un sueldo que se repite queda con el mismo monto cada mes', async ({ page }) => {
  await entrar(page)
  await page.getByRole('link', { name: 'Agenda', exact: true }).click()
  await page.getByRole('button', { name: 'Anotar un pago o un cobro' }).click()
  const panel = page.getByRole('dialog', { name: 'Algo que vence' })
  // Nada viene elegido: «Anotar un pago o un cobro» no dice cuál (16/11).
  await expect(panel.getByRole('radio', { checked: true })).toHaveCount(0)
  await panel.getByRole('radio', { name: 'A pagar' }).click()
  await panel.getByRole('textbox', { name: 'Cuánto' }).fill('2900000')
  await enQue(panel, 'Combustible')
  await panel.getByRole('button', { name: 'Seguir' }).click()
  await panel.getByRole('group', { name: 'De qué campo' }).getByRole('button', { name: 'E2E Campo base' }).click()
  await panel.getByRole('group', { name: 'Cuándo vence' }).getByRole('button', { name: 'En varios pagos' }).click()
  const repite = page.getByRole('dialog', { name: 'Lo pagás en varios pagos' })
  // Se repite cada mes (viene elegido); lo escrito es lo de cada pago.
  await repite.getByRole('radio', { name: /^Se repite/ }).click()
  await expect(repite.getByRole('group', { name: 'Cada cuánto' }).getByRole('button', { name: 'Cada mes' })).toHaveAttribute('aria-pressed', 'true')
  await repite.getByRole('group', { name: 'Cuántos pagos' }).getByRole('button', { name: '6', exact: true }).click()
  await expect(repite.getByRole('radio', { name: 'Lo de cada pago' })).toBeChecked()
  await repite.getByRole('button', { name: /^Anotar 6 pagos de/ }).click()
  await expect(repite).toBeHidden()
  await expect(page.getByText(/Listo: 6 pagos de \$2\.900\.000/)).toBeVisible()
})

test('plata: anular está a la vista y, después de corregir, el movimiento vuelve a abrir en el detalle (PLA-06, PLA-07)', async ({ page }) => {
  const desc = `E2E corregir ${Date.now()}`
  const monto = 10_000 + (Date.now() % 80_000)
  await entrar(page)
  await page.getByRole('link', { name: 'Plata', exact: true }).click()
  await page.getByRole('button', { name: 'Anotar un movimiento' }).click()
  const anotar = page.getByRole('dialog', { name: 'Anotar plata' })
  await anotar.getByRole('radio', { name: 'Salió' }).click()
  await anotar.getByRole('textbox', { name: 'Cuánto' }).fill(String(monto))
  await enQue(anotar, 'Combustible')
  await anotar.getByRole('button', { name: 'Seguir' }).click()
  await anotar.getByRole('group', { name: 'De qué campo' }).getByRole('button', { name: 'E2E Campo base' }).click()
  // «Otra» se escribe (Lau, 22/12): vacía no sigue.
  await anotar.getByRole('group', { name: 'Cómo' }).getByRole('button', { name: 'Otra' }).click()
  await anotar.getByRole('button', { name: 'Seguir' }).click()
  await expect(anotar.getByText('Escribí cómo lo pagaste.')).toBeVisible()
  await anotar.getByRole('textbox', { name: '¿Cuál?' }).fill('Tarjeta')
  if (process.env.CAPTURA) await page.screenshot({ path: `${process.env.CAPTURA}/anotar.png` })
  await anotar.getByRole('button', { name: 'Seguir' }).click()
  await anotar.getByRole('textbox', { name: 'Qué fue' }).fill(desc)
  await anotar.getByRole('button', { name: `Anotar $${monto.toLocaleString('es-AR')}` }).click()
  await expect(anotar).toBeHidden()

  await page.getByRole('link', { name: 'Ver los movimientos' }).click()
  await page.getByRole('textbox', { name: 'Buscar un movimiento' }).fill(desc)
  const fila = page.getByRole('listitem').filter({ hasText: desc })
  await fila.getByRole('button').first().click()

  // PLA-06: en el detalle, «Anular» es un botón a la vista; al corregir, también está.
  const detalle = page.getByRole('dialog', { name: desc })
  await expect(detalle).toContainText('Tarjeta')
  await expect(detalle.getByRole('button', { name: 'Anular este movimiento' })).toBeVisible()
  await detalle.getByRole('button', { name: 'Corregir', exact: true }).click()
  const corregir = page.getByRole('dialog', { name: 'Corregir el movimiento' })
  await expect(corregir.getByRole('button', { name: 'Anular este movimiento' })).toBeVisible()
  await corregir.getByLabel('Monto').fill('5000')
  await corregir.getByRole('button', { name: 'Guardar' }).click()
  await expect(page.getByText('Listo: el movimiento quedó corregido')).toBeVisible()
  await expect(corregir).toBeHidden()

  // PLA-07: abrirlo de nuevo, sin recargar, muestra el detalle y no «Corregir».
  await fila.getByRole('button').first().click()
  await expect(page.getByRole('dialog', { name: desc })).toBeVisible()
  await expect(page.getByRole('dialog', { name: 'Corregir el movimiento' })).toHaveCount(0)
  await expect(page.getByRole('dialog', { name: desc }).getByRole('button', { name: 'Anular este movimiento' })).toBeVisible()
})
