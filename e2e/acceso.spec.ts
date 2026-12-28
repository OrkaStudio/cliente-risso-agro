import { test, expect } from '@playwright/test'
import { VERSION_LEGALES } from '../src/features/legales/textos'
import { AUTH_KEY_LOCAL, CELULAR_E2E, CODIGO_E2E, CONTRASENA_E2E, aceptacionesDe, codigoDelLog, entrar, invitarComoDueno, sesionDePrueba } from './helpers'

// Acceso (spec «Troppero para código», 1 · Acceso; contraseña desde el 22/12): se entra con
// celular y contraseña. El código confirma el celular al crear la cuenta, al aceptar una
// invitación y al recuperar la contraseña. La cuenta E2E usa el código fijo de la base local.

test('A1: celular y contraseña entran', async ({ page }) => {
  await entrar(page)
  await expect(page).not.toHaveURL(/\/login/)
})

test('A1: con la contraseña equivocada no dice si el número tiene cuenta', async ({ page }) => {
  await page.goto('/login')
  await page.getByLabel('Tu celular, el que tiene WhatsApp').fill(CELULAR_E2E)
  await page.getByLabel('Tu contraseña').fill('no-es-esta')
  await page.getByRole('button', { name: 'Entrar', exact: true }).click()
  await expect(page.getByText('El celular o la contraseña no coinciden.')).toBeVisible()
  // Lo mismo con un número que no tiene cuenta.
  await page.getByLabel('Tu celular, el que tiene WhatsApp').fill('2999111222')
  await page.getByRole('button', { name: 'Entrar', exact: true }).click()
  await expect(page.getByText('El celular o la contraseña no coinciden.')).toBeVisible()
})

test('A1 → recuperar: un número sin cuenta no recibe código y ofrece crearla', async ({ page }) => {
  await page.goto('/login/recuperar')
  await page.getByLabel('Tu celular, el que tiene WhatsApp').fill('2999111222')
  await page.getByRole('button', { name: 'Recibir el código' }).click()
  await expect(page.getByText('Ese número no tiene cuenta')).toBeVisible()
  await page.getByRole('button', { name: 'Crear la cuenta con este número' }).click()
  await expect(page).toHaveURL(/\/registro$/)
  // El número viaja ya escrito.
  await expect(page.locator('input[type=tel]')).toHaveValue('299 911-1222')
})

test('A2: tres códigos mal y el código se anula', async ({ page }) => {
  await page.goto('/login/recuperar')
  await page.getByLabel('Tu celular, el que tiene WhatsApp').fill(CELULAR_E2E)
  await page.getByRole('button', { name: 'Recibir el código' }).click()
  await page.waitForURL('**/login/codigo')
  const campo = page.locator('#codigo')
  await campo.fill('000001')
  await expect(page.getByText('te quedan 2 intentos')).toBeVisible()
  await campo.fill('000002')
  await expect(page.getByText('te queda 1 intento')).toBeVisible()
  await campo.fill('000003')
  await expect(page.getByText('Probaste 3 veces y el código se anuló')).toBeVisible()
  await expect(page.getByRole('button', { name: 'Mandame uno nuevo' })).toBeVisible()
  await expect(campo).toBeDisabled()
})

test('A2: pegar el mensaje entero de WhatsApp completa el código y pide la contraseña nueva', async ({ page, context }) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write'])
  await page.goto('/login/recuperar')
  await page.getByLabel('Tu celular, el que tiene WhatsApp').fill(CELULAR_E2E)
  await page.getByRole('button', { name: 'Recibir el código' }).click()
  await page.waitForURL('**/login/codigo')
  await page.evaluate(
    (c) =>
      navigator.clipboard.writeText(
        `Tu código de verificación es ${c}. Por tu seguridad, no lo compartas. Este código caduca en 10 minutos.`,
      ),
    CODIGO_E2E,
  )
  await page.getByRole('button', { name: 'Pegar el código' }).click()
  // Viene de «Me olvidé»: elige una nueva (acá no se guarda, para no cambiar la de la cuenta E2E).
  await page.waitForURL('**/login/contrasena')
  await expect(page.getByRole('heading', { name: 'Elegí una contraseña nueva' })).toBeVisible()
})

test('A3 → A6: la cuenta nueva confirma el celular, elige la contraseña y entra con ella', async ({ page }) => {
  const numero = `22417${String(Date.now()).slice(-5)}`
  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto('/registro')
  await page.getByLabel('Nombre').fill('Alta')
  await page.getByLabel('Apellido').fill('Contraseña')
  await page.getByLabel('Tu celular, el que tiene WhatsApp').fill(numero)
  await page.getByRole('button', { name: 'Recibir el código' }).click()
  await page.waitForURL('**/login/codigo')
  await page.waitForTimeout(800)
  await page.locator('#codigo').fill(codigoDelLog(`549${numero}`))
  await page.waitForURL('**/login/contrasena')
  await expect(page.getByRole('heading', { name: 'Elegí tu contraseña' })).toBeVisible()
  await page.getByLabel('Tu contraseña').fill('123')
  await page.getByLabel('Repetila').fill('123')
  await page.getByRole('button', { name: 'Guardar y entrar' }).click()
  await expect(page.getByText('Te faltan 5 letras o números')).toBeVisible()
  await page.getByLabel('Tu contraseña').fill('Mi-campo-2026')
  // Repetida con un error de tipeo: no se guarda.
  await page.getByLabel('Repetila').fill('Mi-campo-2062')
  await page.getByRole('button', { name: 'Guardar y entrar' }).click()
  await expect(page.getByText('No es igual a la de arriba')).toBeVisible()
  await page.getByLabel('Repetila').fill('Mi-campo-2026')
  await page.getByRole('button', { name: 'Guardar y entrar' }).click()
  await page.waitForURL('**/onboarding**')
  // Sale y vuelve a entrar con la contraseña.
  await page.evaluate(() => localStorage.clear())
  await page.goto('/login')
  await page.getByLabel('Tu celular, el que tiene WhatsApp').fill(numero)
  await page.getByLabel('Tu contraseña').fill('Mi-campo-2026')
  await page.getByRole('button', { name: 'Entrar', exact: true }).click()
  await page.waitForURL((u) => !u.pathname.startsWith('/login'))
})

test('A3: con un número que ya tiene cuenta, avisa y ofrece entrar', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 })
  await page.goto('/registro')
  await page.getByLabel('Nombre').fill('Otra')
  await page.getByLabel('Apellido').fill('Persona')
  await page.getByLabel('Tu celular, el que tiene WhatsApp').fill(CELULAR_E2E)
  await page.getByRole('button', { name: 'Recibir el código' }).click()
  await expect(page.getByText('Ese número ya tiene cuenta.')).toBeVisible()
  await page.getByRole('button', { name: 'Entrar con este número' }).click()
  await expect(page).toHaveURL(/\/login$/)
})

test('A3: el mail es opcional, pero si se escribe tiene que estar completo', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto('/registro')
  await page.getByLabel('Nombre').fill('Daniel')
  await page.getByLabel('Apellido').fill('Risso')
  await page.getByLabel('Tu celular, el que tiene WhatsApp').fill('2241600999')
  await page.getByLabel('Tu mail, si querés').fill('daniel@')
  // Mientras escribe no se reclama nada; al dejar el campo, el botón sigue apagado y dice qué falta.
  await page.getByLabel('Tu mail, si querés').blur()
  await expect(page.getByRole('button', { name: 'Recibir el código' })).toBeDisabled()
  await expect(page.getByText('Ese mail no parece completo').first()).toBeVisible()
  await expect(page).toHaveURL(/\/registro$/)
})

test('A4: el invitado entra por el link con su código y queda en la empresa, sin onboarding', async ({ page }) => {
  const numero = `22416${String(Date.now()).slice(-5)}`
  const token = await invitarComoDueno(numero, 'Dra. Paula Ríos', 'vet')
  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto(`/invitacion/${token}`)
  await expect(page.getByRole('heading', { name: 'Prueba te sumó a E2E Pruebas.' })).toBeVisible()
  // Lo que le habilitó el dueño, en palabras (invitación del 05/12), no lo que se supone del rol.
  await expect(page.getByRole('region', { name: 'Lo que vas a poder hacer' }).getByText('Ver la hacienda y mandar lo nuevo por WhatsApp', { exact: true })).toBeVisible()
  await page.getByRole('button', { name: 'Entrar con mi celular' }).click()
  await page.waitForURL('**/login/codigo')
  await page.waitForTimeout(800)
  await page.locator('#codigo').fill(codigoDelLog(`549${numero}`))
  // Es su primera vez: elige la contraseña y entra.
  await page.waitForURL('**/login/contrasena')
  await page.getByLabel('Tu contraseña').fill('La-de-paula-1')
  await page.getByLabel('Repetila').fill('La-de-paula-1')
  await page.getByRole('button', { name: 'Guardar y entrar' }).click()
  await page.waitForURL((u) => !u.pathname.startsWith('/login'))
  await expect(page).not.toHaveURL(/\/onboarding/)
  // Al entrar queda registrado que aceptó los términos, y por dónde.
  await expect.poll(() => aceptacionesDe(`549${numero}`)).toEqual([`${VERSION_LEGALES}:invitacion`])

  // El link ya no sirve otra vez.
  await page.goto(`/invitacion/${token}`)
  await expect(page.getByRole('heading', { name: 'Esta invitación ya se usó' }).filter({ visible: true }).first()).toBeVisible()
})

test('A4: si pide el código de nuevo, la invitación no se pierde', async ({ page }) => {
  const numero = `22419${String(Date.now()).slice(-5)}`
  const token = await invitarComoDueno(`549${numero}`, 'Reenvío Prueba', 'encargado')
  await page.clock.install()
  await page.goto(`/invitacion/${token}`)
  await page.getByRole('button', { name: 'Entrar con mi celular' }).click()
  await page.waitForURL('**/login/codigo')
  const primero = codigoDelLog(`549${numero}`)
  // Supabase local no manda otro antes de 5 segundos; el reloj de la pantalla pide un minuto.
  await new Promise((r) => setTimeout(r, 5500))
  await page.clock.fastForward(61_000)
  await page.getByRole('button', { name: 'Mandarlo de nuevo', exact: true }).click()
  await expect(page.getByRole('button', { name: /^Mandarlo de nuevo en/ })).toBeVisible()
  await expect.poll(() => codigoDelLog(`549${numero}`)).not.toBe(primero)
  await page.locator('#codigo').fill(codigoDelLog(`549${numero}`))
  // La invitación se acepta al confirmar el código, antes de elegir la contraseña.
  await page.waitForURL('**/login/contrasena')
  // Quedó adentro de la cuenta: la invitación figura usada.
  await page.goto(`/invitacion/${token}`)
  await expect(page.getByRole('heading', { name: 'Esta invitación ya se usó' }).filter({ visible: true }).first()).toBeVisible()
})

test('A4: un link que no es de una invitación avisa', async ({ page }) => {
  await page.goto('/invitacion/no-existe')
  await expect(page.getByRole('heading', { name: 'Esta invitación ya no sirve' }).filter({ visible: true }).first()).toBeVisible()
})

test('A5 afuera: un solo camino, escribirnos desde el número nuevo, sin pedir el CUIT', async ({ page }) => {
  await page.goto('/login')
  // En la entrada quedan sólo entrar, olvidé y crear cuenta (Lau, 28/12): el cambio de número está en «Me olvidé».
  await page.getByRole('button', { name: 'Me olvidé la contraseña' }).click()
  await page.getByRole('button', { name: 'Te ayudamos' }).click()
  await expect(page).toHaveURL(/\/cambie-de-numero$/)
  await expect(page.getByText(/Contanos el número nuevo y lo cambiamos/).filter({ visible: true }).first()).toBeVisible()
  // Ya no se cambia solo (Lau, 25/11): ni «lo cambiás vos» ni «lo cambia el dueño».
  await expect(page.getByText('Todavía tengo Troppero abierto')).toHaveCount(0)
  await expect(page.getByText('Me invitó el dueño')).toHaveCount(0)
  await expect(page.getByText(/CUIT/)).toHaveCount(0)
})

test('A5 adentro: el número no se cambia solo; el link viejo lleva a Tu cuenta', async ({ page }) => {
  await entrar(page)
  await page.goto('/mi-cuenta/numero')
  await expect(page).toHaveURL(/\/configuracion\?tab=cuenta$/)
  await expect(page.getByText(/Escribinos y lo cambiamos/).first()).toBeVisible()
  await expect(page.getByRole('button', { name: 'Cambiar mi número' })).toHaveCount(0)
})

test('si elige la contraseña que ya tenía, queda guardada y sigue', async ({ page, context }) => {
  const sesion = (await sesionDePrueba()) as { user: { user_metadata: Record<string, unknown> } }
  delete sesion.user.user_metadata.contrasena_elegida_at
  let elegida = false
  await context.route('**/auth/v1/user', async (r) => {
    if (r.request().method() === 'PUT') {
      const dato = r.request().postDataJSON() as { password?: string; data: Record<string, unknown> }
      // Así contesta Supabase cuando es la misma: no guarda nada, tampoco la marca.
      if (dato.password) return r.fulfill({ status: 422, json: { code: 422, error_code: 'same_password', msg: 'New password should be different from the old password.' } })
      expect(dato.data.contrasena_elegida_at).toBeTruthy()
      elegida = true
    }
    return r.fulfill({ json: elegida ? { ...sesion.user, user_metadata: { ...sesion.user.user_metadata, contrasena_elegida_at: 'x' } } : sesion.user })
  })
  await page.addInitScript(([k, v]) => { if (!localStorage.getItem(k!)) localStorage.setItem(k!, v!) }, [AUTH_KEY_LOCAL, JSON.stringify(sesion)])
  await page.goto('/hacienda')
  await page.waitForURL('**/login/contrasena')
  await page.getByLabel('Tu contraseña').fill('Tranquera azul')
  await page.getByLabel('Repetila').fill('Tranquera azul')
  await page.getByRole('button', { name: 'Guardar y seguir' }).click()
  await page.waitForURL('**/hacienda')
  expect(elegida).toBe(true)
})

test('con señal, aunque el navegador diga que no hay: entra igual', async ({ page }) => {
  await page.addInitScript(() => Object.defineProperty(Navigator.prototype, 'onLine', { get: () => false }))
  await entrar(page)
  await expect(page).not.toHaveURL(/\/login/)
})

test('una cuenta de antes, sin contraseña: la crea sí o sí y sigue donde estaba; sin señal no queda afuera', async ({ page, context }) => {
  // La sesión de prueba sin la marca de «ya la eligió»: así se ven las cuentas que entraban con código.
  const sesion = (await sesionDePrueba()) as { user: { user_metadata: Record<string, unknown> } }
  delete sesion.user.user_metadata.contrasena_elegida_at
  const usuario = sesion.user
  let guardada = false
  let caida = true
  await context.route('**/auth/v1/user', async (r) => {
    if (caida) return r.abort()
    if (r.request().method() === 'PUT') {
      const dato = r.request().postDataJSON() as { password: string; data: Record<string, unknown> }
      expect(dato.password).toBe('Tranquera azul')
      guardada = true
      return r.fulfill({ json: { ...usuario, user_metadata: { ...usuario.user_metadata, ...dato.data } } })
    }
    return r.fulfill({ json: guardada ? { ...usuario, user_metadata: { ...usuario.user_metadata, contrasena_elegida_at: 'x' } } : usuario })
  })
  await page.addInitScript(([k, v]) => { if (!localStorage.getItem(k!)) localStorage.setItem(k!, v!) }, [AUTH_KEY_LOCAL, JSON.stringify(sesion)])
  // El navegador a veces dice que no hay señal aunque haya: se guarda igual (Lau, 28/12).
  await page.addInitScript(() => Object.defineProperty(Navigator.prototype, 'onLine', { get: () => false }))

  // Sin respuesta del servidor: la app abre igual.
  await page.goto('/campos')
  await expect(page.getByRole('button', { name: 'Salir' })).toBeVisible()
  await page.waitForTimeout(1500)
  await expect(page).toHaveURL(/\/campos/)

  // Con señal: se la pide, sin forma de saltearla, ni entrando por otra dirección.
  caida = false
  await page.reload()
  await page.waitForURL('**/login/contrasena')
  await expect(page.getByRole('heading', { name: 'Creá tu contraseña' })).toBeVisible()
  await expect(page.getByText('Tu celular para entrar')).toBeVisible()
  await expect(page.getByRole('link', { name: 'Ver cómo funciona' })).toHaveCount(0)
  await expect(page.getByRole('button', { name: /Ahora no|Seguir sin señal/ })).toHaveCount(0)
  await page.goto('/hacienda')
  await page.waitForURL('**/login/contrasena')
  await page.getByLabel('Tu contraseña').fill('tranquera azul')
  await page.getByLabel('Repetila').fill('tranquera azul')
  await page.getByRole('button', { name: 'Guardar y seguir' }).click()
  await expect(page.getByText('Te falta una mayúscula')).toBeVisible()

  // Se corta justo al guardar: puede seguir trabajando.
  await page.getByLabel('Tu contraseña').fill('Tranquera azul')
  await page.getByLabel('Repetila').fill('Tranquera azul')
  caida = true
  await page.getByRole('button', { name: 'Guardar y seguir' }).click()
  await page.getByRole('button', { name: 'Seguir sin señal' }).click()
  await page.waitForURL('**/hacienda')

  // Vuelve la señal: se la pide de nuevo, la guarda y queda donde estaba.
  caida = false
  await page.reload()
  await page.waitForURL('**/login/contrasena')
  await page.getByLabel('Tu contraseña').fill('Tranquera azul')
  await page.getByLabel('Repetila').fill('Tranquera azul')
  await page.getByRole('button', { name: 'Guardar y seguir' }).click()
  await page.waitForURL('**/hacienda')
  await page.waitForTimeout(1500)
  await expect(page).toHaveURL(/\/hacienda/)
  expect(guardada).toBe(true)
})

test('cambiar la contraseña: pide la actual, se puede volver y, si no se la acuerda, recuperarla', async ({ page, context }) => {
  // No se guarda de verdad, para no cambiar la de la cuenta E2E.
  let guardadas = 0
  await context.route('**/auth/v1/user', async (r) => {
    if (r.request().method() !== 'PUT') return r.fallback()
    guardadas++
    const real = await r.fetch({ method: 'GET', postData: '' })
    return r.fulfill({ response: real })
  })
  await entrar(page)
  await page.goto('/configuracion?tab=cuenta')
  await page.getByRole('button', { name: 'Cambiarla' }).click()
  await page.waitForURL('**/login/contrasena')
  await page.getByRole('button', { name: 'Volver' }).click()
  await page.waitForURL('**/configuracion?tab=cuenta')

  await page.getByRole('button', { name: 'Cambiarla' }).click()
  await page.getByLabel('La contraseña que tenés ahora').fill('no-es-esta')
  await page.getByLabel('La contraseña nueva').fill('Tranquera azul')
  await page.getByLabel('Repetila').fill('Tranquera azul')
  await page.getByRole('button', { name: 'Guardar', exact: true }).click()
  await expect(page.getByText('No es la que tenés ahora.')).toBeVisible()
  expect(guardadas).toBe(0)

  await page.getByLabel('La contraseña que tenés ahora').fill(CONTRASENA_E2E)
  await page.getByRole('button', { name: 'Guardar', exact: true }).click()
  await page.waitForURL('**/configuracion?tab=cuenta')
  expect(guardadas).toBe(1)
  // Comprobarla no cerró la sesión.
  await page.reload()
  await page.getByRole('button', { name: 'Cambiarla' }).click()
  await page.getByRole('button', { name: 'Me olvidé la contraseña' }).click()
  await page.waitForURL('**/login/recuperar')
  await expect(page.getByRole('heading', { name: 'Elegí tu contraseña' })).toBeVisible()
})
