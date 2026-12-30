import { execSync } from 'node:child_process'
import { createHmac } from 'node:crypto'
import { type Browser, expect, type Page, test } from '@playwright/test'
import { despejarGuia, invitarComoDueno } from './helpers'

// Confirmar el celular con el botón de WhatsApp. Corre con playwright.boton.config.ts, contra el Supabase local.
const TELEFONO = 'http://localhost:5190'
const FUNCION = 'http://127.0.0.1:54321/functions/v1/confirmar-celular'
const CLAVE = 'La vaca overa'

const sql = (q: string) => execSync('docker exec -i supabase_db_cliente-risso-agro psql -U postgres -d postgres -tAq -v ON_ERROR_STOP=1', { input: q }).toString().trim()
const nuevo = () => `22418${String(Date.now()).slice(-5)}`
const cuentas = (n: string) => Number(sql(`select count(*) from auth.users where phone = '549${n}'`))

type Msj = { id: string; mio?: boolean; texto: string; botones: { texto: string; url?: string }[] }
const chat = async (n: string) => (await (await fetch(`${TELEFONO}/mensajes?tel=549${n}`)).json()) as Msj[]
async function llega(n: string, boton: string): Promise<Msj> {
  await expect.poll(async () => (await chat(n)).filter((m) => !m.mio).at(-1)?.botones.map((b) => b.texto) ?? [], { timeout: 15_000 }).toContain(boton)
  return (await chat(n)).filter((m) => !m.mio).at(-1)!
}
async function tocar(n: string, boton: string, desde?: string) {
  const m = await llega(n, boton)
  const r = await fetch(`${TELEFONO}/tocar`, { method: 'POST', body: JSON.stringify({ id: m.id, i: m.botones.findIndex((b) => b.texto === boton), desde: desde && `549${desde}` }) })
  expect((await r.json()).bot).toBe(200)
}
/** Toca «Abrir WhatsApp» y manda el mensaje que la app dejó escrito. */
async function abrirYMandar(p: Page, n: string) {
  await p.context().route('https://wa.me/**', (r) => r.fulfill({ body: 'WhatsApp' }))
  const [wa] = await Promise.all([p.context().waitForEvent('page'), p.getByRole('button', { name: /^(Cambiar|Elegir) contraseña$/ }).click()])
  await wa.waitForURL('https://wa.me/**')
  const texto = new URL(wa.url()).searchParams.get('text')!
  await wa.close()
  await escribir(n, texto)
}
async function escribir(n: string, texto: string) {
  const contestados = async () => (await chat(n)).filter((m) => !m.mio).length
  const antes = await contestados()
  const r = await fetch(`${TELEFONO}/escribir`, { method: 'POST', body: JSON.stringify({ tel: `549${n}`, texto }) })
  expect((await r.json()).bot).toBe(200)
  // Hasta que conteste: si no, se leería el botón del mensaje anterior.
  await expect.poll(contestados).toBeGreaterThan(antes)
}
/** El link que llegó al WhatsApp, como ruta de la app que se está probando. */
const link = async (n: string, boton = 'Elegir mi contraseña') => new URL((await llega(n, boton)).botones[0]!.url!).pathname
const pedir = async (cuerpo: unknown) => (await (await fetch(FUNCION, { method: 'POST', body: JSON.stringify(cuerpo) })).json()) as { estado: string; id?: string }

async function enElCelular(browser: Browser, ruta: string) {
  const celu = await (await browser.newContext({ viewport: { width: 390, height: 844 } })).newPage()
  await despejarGuia(celu)
  await celu.goto(ruta)
  return celu
}
async function elegir(p: Page, clave = CLAVE) {
  await p.getByLabel(/^(Tu contraseña|La contraseña nueva)$/).fill(clave)
  await p.getByLabel('Repetila').fill(clave)
  await p.getByRole('button', { name: 'Guardar y entrar' }).click()
}
async function registrarse(p: Page, n: string) {
  await p.goto('/registro')
  await p.getByLabel('Nombre').fill('Paula')
  await p.getByLabel('Apellido').fill('Prueba')
  await p.getByLabel('Tu celular, el que tiene WhatsApp').fill(n)
  await p.getByRole('button', { name: 'Confirmar por WhatsApp' }).click()
  await p.waitForURL('**/login/whatsapp')
}
async function entrar(p: Page, n: string, clave: string) {
  await p.goto('/login')
  await p.getByLabel('Tu celular, el que tiene WhatsApp').fill(n)
  await p.getByLabel('Tu contraseña').fill(clave)
  await p.getByRole('button', { name: 'Entrar', exact: true }).click()
}
const titulo = (p: Page, t: string) => p.getByRole('heading', { name: t }).filter({ visible: true }).first()

// El tope por conexión (10 por hora) es de verdad: cada test arranca sin pedidos.
test.beforeEach(() => void sql('delete from interno.confirmacion_celular'))

test('cuenta nueva desde la compu: el botón del WhatsApp, la contraseña en el celular, y la compu nunca entra sola', async ({ page, browser }) => {
  const n = nuevo()
  await registrarse(page, n)
  await expect(titulo(page, 'Tocá «Activar mi cuenta»')).toBeVisible()
  expect(cuentas(n)).toBe(0)
  expect((await llega(n, 'Activar mi cuenta')).texto).toMatch(/👤 Paula Prueba\n📅 \d\d\/\d\d a las \d\d:\d\d/)

  await tocar(n, 'Activar mi cuenta')
  await expect(titulo(page, 'Ahora, tu contraseña')).toBeVisible()

  const celu = await enElCelular(browser, await link(n))
  await elegir(celu, 'Troppero1')
  await expect(celu.getByText(/muy fácil de adivinar/)).toBeVisible()
  await elegir(celu)
  await expect(celu).toHaveURL(/\/onboarding/)

  // La compu se entera, pero para entrar hay que saber la contraseña.
  await expect(titulo(page, 'Tu contraseña está lista')).toBeVisible()
  await page.getByRole('button', { name: 'Entrar', exact: true }).click()
  await page.waitForURL('**/login')
  await page.getByLabel('Tu contraseña').fill(CLAVE)
  await page.getByRole('button', { name: 'Entrar', exact: true }).click()
  await expect(page).toHaveURL(/\/onboarding/)
  expect(sql(`select raw_user_meta_data->>'nombre' || ' ' || (raw_user_meta_data->>'apellido') || ' ' || (raw_user_meta_data ? 'acepto_legales') from auth.users where phone = '549${n}'`)).toBe('Paula Prueba true')
  // El link no quedó escrito en el registro de mensajes.
  expect(sql(`select count(*) from wa_mensaje where telefono = '549${n}' and cuerpo::text ~ '/login/elegir/[0-9a-f]'`)).toBe('0')
})

test('«No fui yo»: no se crea nada y ese número no recibe otro por una hora', async ({ page }) => {
  const n = nuevo()
  await registrarse(page, n)
  // Las plantillas de hoy tienen un solo botón: el «No» se manda firmado, como lo haría Meta si hubiera dos.
  const id = sql(`select id from interno.confirmacion_celular where celular = '549${n}'`)
  const cuerpo = JSON.stringify({ entry: [{ changes: [{ value: { messages: [{ id: `wamid.no.${n}`, from: `549${n}`, type: 'button', button: { payload: `confcel|no|${id}`, text: 'No fui yo' } }] } }] }] })
  expect((await fetch('http://127.0.0.1:54321/functions/v1/wa-webhook', { method: 'POST', headers: { 'x-hub-signature-256': `sha256=${createHmac('sha256', 'local').update(cuerpo).digest('hex')}` }, body: cuerpo })).status).toBe(200)
  await expect(titulo(page, 'Tocaste «No fui yo»')).toBeVisible()
  expect(cuentas(n)).toBe(0)
  expect((await pedir({ accion: 'pedir', motivo: 'alta', celular: `549${n}`, nombre: 'Ana' })).estado).toBe('limite')
})

test('me olvidé la contraseña: la nueva entra, la vieja no, y lo que estaba abierto se cierra', async ({ page, browser }) => {
  const n = nuevo()
  await registrarse(page, n)
  await tocar(n, 'Activar mi cuenta')
  const celu = await enElCelular(browser, await link(n))
  await elegir(celu)
  await expect(celu).toHaveURL(/\/onboarding/)
  sql('delete from interno.confirmacion_celular')

  await page.goto('/login/recuperar')
  await abrirYMandar(page, n)
  const otro = await enElCelular(browser, await link(n, 'Cambiar contraseña'))
  await expect(titulo(otro, 'Elegí una contraseña nueva')).toBeVisible()
  await elegir(otro, 'Tranquera azul')
  await expect(otro).toHaveURL(/\/onboarding/)
  expect(Number(sql(`select count(*) from auth.sessions s join auth.users u on u.id = s.user_id where u.phone = '549${n}'`))).toBe(1)

  await entrar(page, n, CLAVE)
  await expect(page.getByText('El celular o la contraseña no coinciden.')).toBeVisible()
  await entrar(page, n, 'Tranquera azul')
  await expect(page).toHaveURL(/\/onboarding/)
})

test('invitación: la primera vez confirma y elige; la próxima entra con celular y contraseña', async ({ page, browser }) => {
  const n = nuevo()
  const token = await invitarComoDueno(`549${n}`, 'Marcos Invitado', 'encargado')
  await page.goto(`/invitacion/${token}`)
  await page.getByRole('button', { name: 'Entrar con mi celular' }).click()
  await page.waitForURL('**/login/whatsapp')
  await tocar(n, 'Activar mi cuenta')
  const celu = await enElCelular(browser, await link(n))
  await elegir(celu)
  await celu.waitForURL((u) => u.pathname === '/' || u.pathname.startsWith('/campo'))
  await expect(celu).not.toHaveURL(/onboarding/)
  expect(sql(`select m.rol from miembro_empresa m join auth.users u on u.id = m.user_id where u.phone = '549${n}'`)).toBe('encargado')

  const otra = await (await browser.newContext()).newPage()
  await despejarGuia(otra)
  await entrar(otra, n, CLAVE)
  await expect(otra.getByRole('button', { name: 'Salir' })).toBeVisible()
  await expect(otra).not.toHaveURL(/onboarding|login/)
})

test('invitación a quien ya tiene contraseña: entra con ella y queda sumado, sin otro WhatsApp', async ({ page, browser }) => {
  const n = nuevo()
  await registrarse(page, n)
  await tocar(n, 'Activar mi cuenta')
  const celu = await enElCelular(browser, await link(n))
  await elegir(celu)
  await expect(celu).toHaveURL(/\/onboarding/)
  const antes = (await chat(n)).length

  const token = await invitarComoDueno(`549${n}`, 'Paula Prueba', 'vet')
  await page.goto(`/invitacion/${token}`)
  await page.getByRole('button', { name: 'Entrá con ella' }).click()
  await page.getByLabel('Tu contraseña').fill(CLAVE)
  await page.getByRole('button', { name: 'Entrar', exact: true }).click()
  await page.waitForURL((u) => u.pathname === '/')
  expect(sql(`select m.rol from miembro_empresa m join auth.users u on u.id = m.user_id where u.phone = '549${n}'`)).toBe('vet')
  expect((await chat(n)).length).toBe(antes)
})

test('invitación a una cuenta de antes, sin contraseña: nos escribe, la elige y queda sumada', async ({ page, browser }) => {
  const n = nuevo()
  await registrarse(page, n)
  await tocar(n, 'Activar mi cuenta')
  await elegir(await enElCelular(browser, await link(n)))
  await expect.poll(() => cuentas(n)).toBe(1)
  const token = await invitarComoDueno(`549${n}`, 'Paula Prueba', 'vet')
  await page.goto(`/invitacion/${token}`)
  await page.getByRole('button', { name: 'Entrar con mi celular' }).click()
  await page.waitForURL('**/login/recuperar')
  await abrirYMandar(page, n)
  const celu = await enElCelular(browser, await link(n))
  await elegir(celu, 'Tranquera azul')
  await celu.waitForURL((u) => u.pathname === '/' || u.pathname.startsWith('/campo'))
  expect(sql(`select m.rol from miembro_empresa m join auth.users u on u.id = m.user_id where u.phone = '549${n}'`)).toBe('vet')
})

test('nos escribe un número sin cuenta: le ofrece crearla; y no manda links sin fin', async () => {
  const n = nuevo()
  await escribir(n, 'Quiero volver a entrar a Troppero')
  expect((await llega(n, 'Crear mi cuenta')).botones[0]!.url).toContain('/registro')
  expect(cuentas(n)).toBe(0)
  await escribir('2240000001', 'Me olvidé la contraseña')
  await llega('2240000001', 'Cambiar contraseña')
  sql(`insert into interno.confirmacion_celular (celular, motivo, por_mensaje) select '5492240000001', 'recuperar', true from generate_series(1, 5)`)
  await escribir('2240000001', 'Me olvidé la contraseña')
  await expect.poll(async () => (await chat('2240000001')).at(-1)?.texto ?? '').toContain('varios botones')
})

test('invitación con la sesión abierta: se suma de un toque', async ({ page }) => {
  const n = nuevo()
  await registrarse(page, n)
  await tocar(n, 'Activar mi cuenta')
  await page.goto(await link(n))
  await elegir(page)
  await expect(page).toHaveURL(/\/onboarding/)
  const token = await invitarComoDueno(`549${n}`, 'Paula Prueba', 'vet')
  await page.goto(`/invitacion/${token}`)
  await page.getByRole('button', { name: /^Sumarme a / }).click()
  await page.waitForURL((u) => u.pathname === '/')
  expect(sql(`select m.rol from miembro_empresa m join auth.users u on u.id = m.user_id where u.phone = '549${n}'`)).toBe('vet')
})

test('abusos: link repetido o vencido, toque desde otro número, aviso sin firma, número ocupado antes por otro', async () => {
  const n = nuevo(), ajeno = `22417${n.slice(-5)}`
  // Un intruso dejó una cuenta sin confirmar con este número y su contraseña.
  await fetch('http://127.0.0.1:54321/auth/v1/signup', { method: 'POST', headers: { apikey: 'sb_publishable_ACJWlzQHlZjBrEguHvfOxg_3BJgxAaH', 'Content-Type': 'application/json' }, body: JSON.stringify({ phone: `+549${n}`, password: 'la del intruso', data: { nombre: 'Intruso' } }) })
  expect(cuentas(n)).toBe(1)

  const p = await pedir({ accion: 'pedir', motivo: 'alta', celular: `549${n}`, nombre: 'Ana' })
  expect(p.estado).toBe('enviado')
  // Dos seguidos no.
  expect((await pedir({ accion: 'pedir', motivo: 'alta', celular: `549${n}`, nombre: 'Ana' })).estado).toBe('esperar')

  // Sin la firma de Meta no confirma nada.
  const falso = { entry: [{ changes: [{ value: { messages: [{ id: 'wamid.falso', from: `549${n}`, type: 'button', button: { payload: `confcel|si|${p.id}`, text: 'Activar mi cuenta' } }] } }] }] }
  expect((await fetch('http://127.0.0.1:54321/functions/v1/wa-webhook', { method: 'POST', headers: { 'x-hub-signature-256': 'sha256=00' }, body: JSON.stringify(falso) })).status).toBe(401)
  // El mismo botón, firmado pero desde otro número: tampoco.
  await tocar(n, 'Activar mi cuenta', ajeno)
  await expect.poll(async () => (await chat(ajeno)).at(-1)?.texto ?? '').toContain('ya venció')
  expect((await pedir({ accion: 'estado', id: p.id })).estado).toBe('esperando')

  await tocar(n, 'Activar mi cuenta')
  const token = (await link(n)).split('/').at(-1)!
  expect((await pedir({ accion: 'elegir', token, contrasena: '12345678' })).estado).toBe('floja')
  const dos = await Promise.all([1, 2].map(() => pedir({ accion: 'elegir', token, contrasena: CLAVE })))
  expect(dos.map((r) => r.estado).sort()).toEqual(['listo', 'vencido'])
  expect((await pedir({ accion: 'elegir', token, contrasena: 'Otra distinta' })).estado).toBe('vencido')

  // Entra la dueña con la suya; el intruso, no, y la cuenta lleva el nombre de ella.
  const clave = async (password: string) => (await fetch('http://127.0.0.1:54321/auth/v1/token?grant_type=password', { method: 'POST', headers: { apikey: 'sb_publishable_ACJWlzQHlZjBrEguHvfOxg_3BJgxAaH', 'Content-Type': 'application/json' }, body: JSON.stringify({ phone: `+549${n}`, password }) })).status
  expect(await clave(CLAVE)).toBe(200)
  expect(await clave('la del intruso')).toBe(400)
  expect(sql(`select raw_user_meta_data->>'nombre' from auth.users where phone = '549${n}'`)).toBe('Ana')

  // Un link viejo.
  sql('delete from interno.confirmacion_celular')
  await escribir(n, 'Quiero volver a entrar a Troppero')
  await expect.poll(async () => (await link(n, 'Cambiar contraseña')).endsWith(token)).toBe(false)
  const viejo = (await link(n, 'Cambiar contraseña')).split('/').at(-1)!
  sql(`update interno.confirmacion_celular set clave_vence_at = now() - interval '1 second'`)
  expect((await pedir({ accion: 'ver', token: viejo })).estado).toBe('vencido')
  expect((await pedir({ accion: 'elegir', token: viejo, contrasena: 'Tranquera azul' })).estado).toBe('vencido')
  // Uno con cuenta no recibe un alta.
  expect((await pedir({ accion: 'pedir', motivo: 'alta', celular: `549${n}`, nombre: 'Ana' })).estado).toBe('ya-tiene-cuenta')
})
