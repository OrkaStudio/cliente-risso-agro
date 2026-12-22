import { test, expect } from '@playwright/test'
import { codigoDelLog, despejarGuia, entrar, invitarComoDueno, elegirContrasena } from './helpers'

// Un solo ingreso (Lau, 25/11): el dueño decide todo en la tabla de Personas y
// cómo entra cada uno sale de sus niveles. Dos navegadores a la vez: el dueño
// cambia una celda y la persona, con la app abierta, lo recibe sin recargar.
test.setTimeout(180_000)

test('cada cambio del dueño le llega en vivo a la persona: mira, pierde una sección, pasa a WhatsApp, vuelve a la app y se le saca el acceso', async ({ page, browser }) => {
  const numero = `22419${String(Date.now()).slice(-5)}`
  const nombre = `Encargado ${numero.slice(-4)}`
  const token = await invitarComoDueno(numero, nombre, 'encargado', { hacienda: 'carga', campos: 've', plata: 'no' })

  // La persona entra por el link y queda en la Hacienda: mira, no carga (Lau, 15/12: carga por WhatsApp).
  const otro = await browser.newContext()
  const yo = await otro.newPage()
  await despejarGuia(yo)
  await yo.goto(`/invitacion/${token}`)
  await yo.getByRole('button', { name: 'Entrar con mi celular' }).click()
  await yo.waitForURL('**/login/codigo')
  await yo.waitForTimeout(800)
  await yo.locator('#codigo').fill(codigoDelLog(`549${numero}`))
  await elegirContrasena(yo)
  await yo.waitForURL((u) => !u.pathname.startsWith('/login'))
  await yo.goto('/hacienda')
  await expect(yo.getByRole('note').filter({ hasText: 'Acá mirás.' })).toBeVisible()
  await expect(yo.getByRole('button', { name: /^Entraron/ })).toHaveCount(0)

  // El dueño, en su lista: tocar a la persona abre su ficha con la tabla.
  await entrar(page)
  await page.goto('/configuracion?tab=personas')
  const fila = page.getByRole('region', { name: 'Quién ve qué' }).getByRole('listitem').filter({ hasText: nombre })
  const primero = nombre.split(' ')[0]
  const cambiar = async (marcas: string[], dice: RegExp) => {
    await fila.getByRole('button', { name: `Cambiar lo que puede hacer ${nombre}` }).click()
    const ficha = page.getByRole('dialog', { name: `Qué puede hacer ${primero}` })
    for (const m of marcas) await ficha.getByRole('checkbox', { name: m }).click()
    await expect(ficha).toContainText(dice)
    await ficha.getByRole('button', { name: /^Guardar/ }).click()
    await expect(ficha).toHaveCount(0)
  }
  await expect(fila).toContainText('En la app')

  // 1) Deja de mandar la Hacienda: sigue mirándola, y se le dice.
  await cambiar(['Hacienda: manda por WhatsApp'], /Ya no te manda la Hacienda/)
  await expect(yo.getByText('Cambió lo que podés ver')).toBeVisible()
  await expect(yo.getByText(/Ya no mandás la Hacienda por WhatsApp/)).toBeVisible()

  // 2) Pierde la sección donde está parada: vuelve al Inicio y se le dice.
  await cambiar(['Hacienda: ve en la app'], /Ya no ve la Hacienda/)
  await expect(yo).toHaveURL(/\/$/)
  await expect(yo.getByText(/Ya no ves la Hacienda/)).toBeVisible()
  await expect(yo.getByRole('navigation', { name: 'Oficina' }).getByRole('link', { name: 'Hacienda' })).toHaveCount(0)

  // 3) Si no ve ni manda nada, no se guarda: para eso se le saca el acceso.
  await fila.getByRole('button', { name: `Cambiar lo que puede hacer ${nombre}` }).click()
  const ficha = page.getByRole('dialog', { name: `Qué puede hacer ${primero}` })
  await ficha.getByRole('checkbox', { name: 'Campos: ve en la app' }).click()
  await ficha.getByRole('button', { name: /^Guardar/ }).click()
  await expect(ficha.getByRole('alert')).toContainText('sacale el acceso')
  await page.keyboard.press('Escape')
  await expect(ficha).toHaveCount(0)

  // 4) Pierde la app: los Campos sólo los manda por WhatsApp. A ella le cambia la pantalla.
  await cambiar(['Campos: ve en la app', 'Campos: manda por WhatsApp'], /Ya no ve los Campos/)
  await expect(fila).toContainText('Por WhatsApp')
  await expect(yo.getByText('Tu acceso es por WhatsApp').filter({ visible: true })).toBeVisible()

  // 5) Vuelve a la app: con la Hacienda para mirar, la pantalla de WhatsApp se va sola.
  await cambiar(['Hacienda: ve en la app'], /Ahora ve la Hacienda/)
  await expect(fila).toContainText('En la app')
  await expect(yo.getByText('Tu acceso es por WhatsApp').filter({ visible: true })).toHaveCount(0)
  await expect(yo.getByRole('navigation', { name: 'Oficina' }).getByRole('link', { name: 'Hacienda' })).toBeVisible()

  // 6) Sacarle el acceso: sale de la cuenta y ya no está en la lista.
  await fila.getByRole('button', { name: `Cambiar lo que puede hacer ${nombre}` }).click()
  await page.getByRole('button', { name: 'Sacarle el acceso' }).click()
  await page.getByRole('button', { name: 'Sí, sacarle el acceso' }).click()
  await expect(fila).toHaveCount(0)
  // A ella se le dice qué pasó (25/11), no se la manda a armar un campo como productora nueva.
  const sinAcceso = yo.getByRole('heading', { name: /Ya no tenés acceso a / }).filter({ visible: true })
  await expect(sinAcceso).toBeVisible()
  await expect(yo).not.toHaveURL(/onboarding/)
  await expect(yo.getByRole('navigation', { name: 'Oficina' })).toHaveCount(0)
  // Y se le sigue diciendo si vuelve a entrar más tarde.
  await yo.reload()
  await expect(sinAcceso).toBeVisible()
  // Si también tiene campo propio, lo arma desde ahí; después ya no se le repite.
  await yo.getByRole('button', { name: 'Armar mi propio campo' }).filter({ visible: true }).click()
  await expect(yo).toHaveURL(/onboarding/)
  await yo.goto('/')
  await expect(sinAcceso).toHaveCount(0)
  await otro.close()
})

test('invitar: el rol propone, la tabla ajusta y cómo entra sale de lo marcado', async ({ page }) => {
  await entrar(page)
  await page.goto('/configuracion?tab=personas')
  await page.getByRole('button', { name: 'Invitar a alguien' }).click()
  const panel = page.getByRole('dialog', { name: 'Invitar a alguien' })
  const marca = (n: string) => panel.getByRole('checkbox', { name: n })
  // Peón: mira hacienda y campos, y manda todo.
  await panel.getByRole('radio', { name: 'Peón' }).click()
  await expect(marca('Hacienda: ve en la app')).toBeChecked()
  await expect(marca('Plata y Agenda: ve en la app')).not.toBeChecked()
  await expect(marca('Plata y Agenda: manda por WhatsApp')).toBeChecked()
  await expect(panel).toContainText('Entra a la app')
  // Sin mirar nada, va sólo por WhatsApp, y se dice que cambió lo propuesto.
  await marca('Hacienda: ve en la app').click()
  await marca('Campos: ve en la app').click()
  await expect(panel).toContainText('Sólo WhatsApp')
  await expect(panel).toContainText('Cambiaste lo de peón')
  // Volver a tocar el rol vuelve a lo propuesto.
  await panel.getByRole('radio', { name: 'Peón' }).click()
  await expect(panel).not.toContainText('Cambiaste lo de peón')
  await expect(panel).toContainText('Entra a la app')
})

test('un invitado mira en la app y carga sólo por WhatsApp: aunque mande todo, no tiene botones de cargar (Lau, 15/12)', async ({ browser }) => {
  const numero = `22418${String(Date.now()).slice(-5)}`
  const token = await invitarComoDueno(numero, `Encargado ${numero.slice(-4)}`, 'encargado', { hacienda: 'carga', campos: 'carga', plata: 'carga' })
  const ctx = await browser.newContext()
  const yo = await ctx.newPage()
  await despejarGuia(yo)
  await yo.goto(`/invitacion/${token}`)
  await yo.getByRole('button', { name: 'Entrar con mi celular' }).click()
  await yo.waitForURL('**/login/codigo')
  await yo.waitForTimeout(800)
  await yo.locator('#codigo').fill(codigoDelLog(`549${numero}`))
  await elegirContrasena(yo)
  await yo.waitForURL((u) => !u.pathname.startsWith('/login'))
  const aviso = yo.getByRole('note').filter({ hasText: 'Acá mirás.' })

  await yo.goto('/hacienda')
  await expect(aviso).toBeVisible()
  await expect(yo.getByRole('button', { name: /^Entraron/ })).toHaveCount(0)
  await expect(yo.getByRole('button', { name: /Nuevo animal|Sumar animales/ })).toHaveCount(0)

  await yo.goto('/campos')
  await expect(aviso).toBeVisible()
  await yo.getByRole('button', { name: /E2E Campo base/ }).last().click()
  await expect(yo.getByRole('button', { name: 'Corregir el campo' })).toHaveCount(0)
  await expect(yo.getByRole('button', { name: 'Corregir', exact: true })).toHaveCount(0)

  await yo.goto('/agenda')
  await expect(aviso).toBeVisible()
  await expect(yo.getByRole('button', { name: 'Anotar un pago o un cobro' })).toHaveCount(0)
  await expect(yo.getByRole('button', { name: /Revisarlas/ })).toHaveCount(0)

  await yo.goto('/analitica')
  await expect(aviso).toBeVisible()
  await expect(yo.getByRole('button', { name: /^Anotar/ })).toHaveCount(0)
  await ctx.close()
})
