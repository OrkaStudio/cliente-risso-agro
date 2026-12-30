import { execSync } from 'node:child_process'
import { expect, type Locator, type Page } from '@playwright/test'

/**
 * Cuenta de prueba de la base local (supabase/seed.sql): empresa «E2E Pruebas».
 * Entra con el celular y su contraseña; el código fijo de [auth.sms.test_otp]
 * (sólo local) sirve para recuperar la contraseña.
 * Nunca con la de un productor: los tests escriben datos.
 */
export const CELULAR_E2E = '2240000001'
export const CODIGO_E2E = '123456'
export const CONTRASENA_E2E = 'campo-e2e'

/** Entra como lo hace la gente: celular y contraseña → «Entrar». */
export async function entrar(page: Page) {
  await despejarGuia(page)
  await llenarEntrar(page)
  // En la compu está «Salir»; en el celular, la barra del Modo Campo.
  await expect(page.getByRole('button', { name: 'Salir' }).or(page.getByRole('navigation', { name: 'Modo Campo' })).first()).toBeVisible()
}

/** Completa «Entrar» con la cuenta E2E, sin esperar nada (en el celular no hay «Salir» en la barra). */
export async function llenarEntrar(page: Page, celular = CELULAR_E2E, contrasena = CONTRASENA_E2E) {
  await page.goto('/login')
  await page.getByLabel('Tu celular, el que tiene WhatsApp').fill(celular)
  await page.getByLabel('Tu contraseña').fill(contrasena)
  await page.getByRole('button', { name: 'Entrar', exact: true }).click()
}

/** Después del código de una cuenta sin contraseña (alta, invitación, recuperar): la elige y entra (A6). */
export async function elegirContrasena(page: Page, contrasena = 'Campo-nuevo-1') {
  await page.waitForURL('**/login/contrasena')
  await page.getByLabel(/^(Tu contraseña|La contraseña nueva)$/).fill(contrasena)
  await page.getByLabel('Repetila').fill(contrasena)
  await page.getByRole('button', { name: 'Guardar y entrar' }).click()
}

/** Supabase local (supabase start) y su clave pública por defecto. */
const SUPABASE_LOCAL = 'http://127.0.0.1:54321'
const CLAVE_PUBLICA_LOCAL = 'sb_publishable_ACJWlzQHlZjBrEguHvfOxg_3BJgxAaH'
/** Clave con la que supabase-js guarda la sesión: sale del host (127.0.0.1). */
export const AUTH_KEY_LOCAL = 'sb-127-auth-token'

/**
 * Una sesión REAL de la cuenta de prueba, pedida directo a Supabase local con
 * el código fijo. Para los tests que arrancan ya adentro (manga, sin señal) y
 * no necesitan pasar por la pantalla de entrar.
 */
export async function sesionDePrueba(): Promise<Record<string, unknown>> {
  const celular = `+549${CELULAR_E2E}`
  const pedir = (ruta: string, cuerpo: unknown) =>
    fetch(`${SUPABASE_LOCAL}/auth/v1/${ruta}`, {
      method: 'POST',
      headers: { apikey: CLAVE_PUBLICA_LOCAL, 'Content-Type': 'application/json' },
      body: JSON.stringify(cuerpo),
    })
  await pedir('otp', { phone: celular, create_user: false })
  const r = await pedir('verify', { type: 'sms', phone: celular, token: CODIGO_E2E })
  const sesion = (await r.json()) as Record<string, unknown>
  if (!sesion.access_token) throw new Error(`no hubo sesión de prueba: ${JSON.stringify(sesion)}`)
  return sesion
}

/** El dueño de prueba invita a alguien (lo que hará Configuración → Personas). */
export async function invitarComoDueno(celular: string, nombre: string, rol: 'vet' | 'encargado' | 'peon', niveles?: Record<string, string>) {
  const sesion = await sesionDePrueba()
  const r = await fetch(`${SUPABASE_LOCAL}/rest/v1/rpc/crear_invitacion`, {
    method: 'POST',
    headers: {
      apikey: CLAVE_PUBLICA_LOCAL,
      Authorization: `Bearer ${sesion.access_token as string}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ p_celular: celular, p_nombre: nombre, p_rol: rol, p_niveles: niveles ?? (rol === 'vet' ? { hacienda: 'carga', campos: 'no', plata: 'no' } : { hacienda: 'carga', campos: 'carga', plata: 'no' }) }),
  })
  if (!r.ok) throw new Error(`no se pudo invitar: ${await r.text()}`)
  return (await r.json()) as string
}

/** El código que mandó enviar-codigo (en local sale al log, no por WhatsApp). */
export function codigoDelLog(celularSinMas: string): string {
  const log = execSync('docker logs --tail 80 supabase_edge_runtime_cliente-risso-agro 2>&1').toString()
  const m = [...log.matchAll(new RegExp(`${celularSinMas} → (\\d{6})`, 'g'))]
  const codigo = m.at(-1)?.[1]
  if (!codigo) throw new Error(`no hay código en el log para ${celularSinMas}`)
  return codigo
}

/** La bienvenida del asistente aparece una vez por usuario y puede llegar
 *  segundos después del login: se cierra sola cuando se interponga. */
export async function despejarGuia(page: Page) {
  await page.addLocatorHandler(page.getByRole('dialog', { name: 'Asistente' }), async (d) => {
    await d.getByRole('button', { name: 'Después' }).click()
  })
  // "Tu campo, en marcha" desplegado tapa el botón principal de la página
  // (p. ej. "+ Nuevo animal") mientras la puesta a punto no está completa.
  // Plegado en pastilla no tapa nada.
  await page.addLocatorHandler(page.getByTitle('Achicar'), async (b) => {
    await b.click()
  })
  // Si la cuenta de prueba todavía no aceptó la versión vigente de los legales, se aceptan.
  await page.addLocatorHandler(page.getByRole('dialog', { name: 'Actualizamos los términos' }), async (d) => {
    await d.getByRole('button', { name: /Acepto, sigamos/ }).click()
  })
}

/** Elige una opción en un Dropdown propio (botón con aria-label + listbox). */
export async function elegir(page: Page, desplegable: string, opcion: string | RegExp) {
  await page.getByRole('button', { name: desplegable, exact: true }).click()
  await page.getByRole('listbox').getByRole('button', { name: opcion }).first().click()
  await expect(page.getByRole('listbox')).toBeHidden()
}

/** Por dónde aceptó los términos cada versión una cuenta (tabla aceptacion_legal de la base local). */
export function aceptacionesDe(celularSinMas: string): string[] {
  const sql = `select a.version || ':' || a.via from public.aceptacion_legal a join auth.users u on u.id = a.user_id where u.phone = '${celularSinMas.replace(/\D/g, '')}'`
  return execSync(`docker exec supabase_db_cliente-risso-agro psql -U postgres -d postgres -tAc "${sql}"`).toString().trim().split('\n').filter(Boolean)
}

/** Las listas del Inicio van de a páginas (13/12): el texto de todas, pasando con «Página siguiente». */
export async function textoDePaginas(scope: Locator): Promise<string> {
  const partes: string[] = []
  await scope.getByRole('button', { name: 'Página 1' }).click().catch(() => {})
  for (let i = 0; i < 40; i++) {
    partes.push((await scope.innerText()).replace(/\s+/g, ' '))
    const sig = scope.getByRole('button', { name: 'Página siguiente' })
    if (!(await sig.count()) || (await sig.isDisabled())) break
    await sig.click()
  }
  return partes.join(' ')
}

/** Busca una fila pasando las páginas de la lista; la deja a la vista. */
export async function filaEnPaginas(scope: Locator, fila: Locator): Promise<Locator> {
  await scope.getByRole('button', { name: 'Página 1' }).click().catch(() => {})
  for (let i = 0; i < 40; i++) {
    if (await fila.count()) return fila.first()
    const sig = scope.getByRole('button', { name: 'Página siguiente' })
    if (!(await sig.count()) || (await sig.isDisabled())) break
    await sig.click()
  }
  return fila.first()
}
