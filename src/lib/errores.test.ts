import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const rpc = vi.fn()
vi.mock('@/lib/supabase/client', () => ({ supabase: { rpc } }))
vi.mock('@/lib/use-is-mobile', () => ({ esViewportMovil: () => true }))
let senal = true
vi.mock('@/lib/senal', () => ({ haySenal: () => senal }))
vi.mock('@/lib/telemetria', () => ({ sesionId: () => '11111111-1111-4111-8111-111111111111' }))

const { avisarError, esFalla, limpiar, pantallaDe, _olvidarErrores } = await import('@/lib/errores')

beforeEach(() => {
  senal = true
  rpc.mockReset().mockResolvedValue({ error: null })
  _olvidarErrores()
  vi.stubGlobal('window', { location: { pathname: '/campo/hacienda/123' } })
  vi.stubGlobal('document', { documentElement: { dataset: { build: 'abc123' } } })
})
afterEach(() => vi.unstubAllGlobals())
const mandado = () => rpc.mock.calls.map((c) => (c[1] as { p_error: Record<string, string> }).p_error)

describe('qué es una falla nuestra', () => {
  it.each([
    ['un error del código', new TypeError("Cannot read properties of undefined (reading 'nombre')")],
    ['un permiso de la base', { message: 'permission denied for table campo', code: '42501' }],
    ['una función que contesta mal', Object.assign(new Error('Edge Function returned a non-2xx status code'), { name: 'FunctionsHttpError' })],
    ['el ingreso apagado (30/12)', { message: 'Unsupported phone provider', code: 'phone_provider_disabled', status: 400 }],
  ])('sí: %s', (_n, e) => expect(esFalla(e)).toBe(true))
  it.each([
    ['sin señal', new TypeError('Failed to fetch')],
    ['sin señal en iPhone', new TypeError('Load failed')],
    ['una regla que se le explica', { message: 'Ya hay un potrero 4', code: 'P0001' }],
    ['la sesión vencida', { message: 'JWT expired', code: 'PGRST301' }],
    ['una versión vieja abierta', new Error('Failed to fetch dynamically imported module: x.js')],
    ['un aviso del navegador', 'ResizeObserver loop completed with undelivered notifications.'],
    ['una extensión', Object.assign(new Error('x'), { stack: 'at chrome-extension://abc/a.js:1' })],
    ['nada', undefined],
  ])('no: %s', (_n, e) => expect(esFalla(e)).toBe(false))
})

describe('avisar', () => {
  it('manda lo justo para encontrarlo, y la pantalla sin ids', () => {
    avisarError('accion', { message: 'permission denied for table campo', code: '42501' })
    expect(mandado()).toEqual([expect.objectContaining({ tipo: 'accion', pantalla: '/campo/hacienda/…', codigo: '42501', detalle: 'permission denied for table campo', version: 'abc123', dispositivo: 'movil' })])
  })
  it('el mismo error por dos caminos cuenta una vez', () => {
    avisarError('carga', new Error('boom')); avisarError('accion', new Error('boom'))
    expect(rpc).toHaveBeenCalledTimes(1)
  })
  it('un bucle de errores tiene tope', () => {
    for (let i = 0; i < 50; i++) avisarError('suelto', { message: `error ${'x'.repeat(i + 1)}` })
    expect(rpc).toHaveBeenCalledTimes(10)
  })
  it('sin señal no manda', () => { senal = false; avisarError('suelto', new Error('boom')); expect(rpc).not.toHaveBeenCalled() })
  it('si avisar falla, no rompe nada', async () => {
    rpc.mockRejectedValue(new Error('caído'))
    expect(() => avisarError('suelto', new Error('uno'))).not.toThrow()
    rpc.mockImplementation(() => { throw new Error('peor') })
    expect(() => avisarError('suelto', new Error('dos'))).not.toThrow()
    await Promise.resolve()
  })
})

describe('nada que identifique a alguien', () => {
  it('teléfonos, mails, ids y claves', () => {
    const t = limpiar('user +54 9 2241 55-8820 ana@campo.com 0a5e6f35-a969-45f1-ba40-015d4e653168 eyJhbGci.eyJzdWIi.abc')
    expect(t).toBe('user (número) (mail) (id) (clave)')
  })
  it.each([['/invitacion/abcdef', '/invitacion/…'], ['/login/elegir/zzz', '/login/elegir/…'], ['/campos/0a5e6f35-a969-45f1-ba40-015d4e653168', '/campos/…'], ['/registro', '/registro']])('%s → %s', (de, a) => expect(pantallaDe(de)).toBe(a))
})
