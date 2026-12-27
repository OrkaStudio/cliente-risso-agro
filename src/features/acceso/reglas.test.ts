import { describe, expect, it } from 'vitest'
import {
  codigoDeLoPegado,
  errorAlPedir,
  estadoDelCodigo,
  limpiarCodigo,
  mailValido,
  mostrarCodigo,
  relojMinutos,
  segundosParaReenviar,
  separarNombre,
  textosDelCanal,
  VENCE_MS,
} from './reglas'

const T0 = 1_000_000

describe('estadoDelCodigo', () => {
  it('recién mandado: esperando, con 3 intentos', () => {
    expect(estadoDelCodigo(T0, 0, T0 + 1000)).toEqual({ tipo: 'esperando', quedan: 3 })
  })
  it('un error: incorrecto, quedan 2', () => {
    expect(estadoDelCodigo(T0, 1, T0 + 1000)).toEqual({ tipo: 'incorrecto', quedan: 2 })
  })
  it('tres errores: vencido por intentos', () => {
    expect(estadoDelCodigo(T0, 3, T0 + 1000)).toEqual({ tipo: 'vencido', motivo: 'intentos' })
  })
  it('a los 10 minutos: vencido por tiempo, aunque no haya errores', () => {
    expect(estadoDelCodigo(T0, 0, T0 + VENCE_MS)).toEqual({ tipo: 'vencido', motivo: 'tiempo' })
    expect(estadoDelCodigo(T0, 0, T0 + VENCE_MS - 1).tipo).toBe('esperando')
  })
})

describe('reenvío', () => {
  it('cuenta 60 segundos y después habilita', () => {
    expect(segundosParaReenviar(T0, T0)).toBe(60)
    expect(segundosParaReenviar(T0, T0 + 18_000)).toBe(42)
    expect(segundosParaReenviar(T0, T0 + 60_000)).toBe(0)
    expect(segundosParaReenviar(T0, T0 + 90_000)).toBe(0)
  })
  it('se muestra como reloj', () => {
    expect(relojMinutos(42)).toBe('0:42')
    expect(relojMinutos(60)).toBe('1:00')
    expect(relojMinutos(5)).toBe('0:05')
  })
})

describe('pegar el código', () => {
  it('toma el código solo, con o sin espacio', () => {
    expect(codigoDeLoPegado('482913')).toBe('482913')
    expect(codigoDeLoPegado(' 482 913 ')).toBe('482913')
    expect(codigoDeLoPegado('482-913')).toBe('482913')
  })
  it('toma el código del mensaje entero de WhatsApp', () => {
    expect(
      codigoDeLoPegado('482 913 es tu código para entrar a Troppero. Vence en 10 minutos.'),
    ).toBe('482913')
  })
  it('toma el código del mensaje real de la plantilla de Meta', () => {
    expect(
      codigoDeLoPegado(
        'Tu código de verificación es 482913. Por tu seguridad, no lo compartas. Este código caduca en 10 minutos.',
      ),
    ).toBe('482913')
  })
  it('no pega si no hay un código claro', () => {
    expect(codigoDeLoPegado('hola')).toBeNull()
    expect(codigoDeLoPegado('12345')).toBeNull()
    expect(codigoDeLoPegado('1234567')).toBeNull()
    expect(codigoDeLoPegado('111111 y 222222')).toBeNull()
  })
  it('el campo deja sólo 6 números', () => {
    expect(limpiarCodigo('48a2 9137')).toBe('482913')
    expect(mostrarCodigo('482913')).toBe('482 913')
    expect(mostrarCodigo('48')).toBe('48')
  })
})

describe('errores al pedir el código', () => {
  it('número sin cuenta', () => {
    expect(errorAlPedir({ code: 'otp_disabled', message: 'Signups not allowed for otp' })).toEqual({
      tipo: 'sin-cuenta',
    })
  })
  it('pidió otro antes de tiempo: dice cuánto esperar', () => {
    expect(
      errorAlPedir({
        code: 'over_sms_send_rate_limit',
        status: 429,
        message: 'For security purposes, you can only request this after 48 seconds.',
      }),
    ).toEqual({ tipo: 'esperar', segundos: 48 })
  })
  it('sin señal', () => {
    expect(errorAlPedir({ name: 'AuthRetryableFetchError', status: 0, message: 'Failed to fetch' })).toEqual({
      tipo: 'sin-senal',
    })
  })
  it('cualquier otro error: mensaje en castellano', () => {
    expect(errorAlPedir({ status: 500, message: 'boom' }).tipo).toBe('otro')
  })
  // Así llegan los errores de Twilio Verify: Supabase responde 422 «sms_send_failed».
  const deTwilio = (detalle: string) =>
    errorAlPedir({ code: 'sms_send_failed', status: 422, message: `Error sending sms OTP to provider: ${detalle}` })
  it('Twilio: pidió el código demasiadas veces', () => {
    expect(deTwilio('Max send attempts reached (60203)')).toEqual({
      tipo: 'otro',
      mensaje: 'Pediste el código muchas veces seguidas. Esperá 10 minutos y probá de nuevo.',
    })
  })
  it('Twilio: la protección contra fraude o el país frenaron el envío', () => {
    expect(deTwilio('Verification delivery attempt blocked (60410)')).toMatchObject({ mensaje: expect.stringContaining('Escribinos por WhatsApp') })
    expect(deTwilio('Permission to send to this country is not enabled (60605)')).toMatchObject({ mensaje: expect.stringContaining('Escribinos por WhatsApp') })
  })
  it('Twilio: número que no recibe SMS', () => {
    expect(deTwilio('Invalid parameter: To (60200)')).toMatchObject({ mensaje: expect.stringContaining('Revisá que esté bien escrito') })
  })
  it('Twilio: cualquier otro error nombra el SMS', () => {
    expect(deTwilio('Service unavailable')).toEqual({ tipo: 'otro', mensaje: 'No pudimos mandar el SMS. Probá de nuevo en un rato.' })
  })
  it('un 429 de Supabase sigue siendo «esperá», no un error de Twilio', () => {
    expect(errorAlPedir({ code: 'over_sms_send_rate_limit', status: 429, message: 'SMS rate limit exceeded' })).toEqual({
      tipo: 'esperar',
      segundos: 60,
    })
  })
})

describe('por dónde llega el código', () => {
  it('por SMS', () => {
    const t = textosDelCanal('sms')
    expect(t.asiLlega).toBe('Te llega un código por SMS.')
    expect(t.llego).toBe('Llegó por SMS')
    expect(t.bajada('2244 47-2369')).toBe('Copiá los 6 números del SMS que te mandamos al 2244 47-2369.')
  })
  it('por WhatsApp quedan los textos de antes', () => {
    const t = textosDelCanal('whatsapp')
    expect(t.asiLlega).toBe('Te llega un código por WhatsApp.')
    expect(t.bajada('2244 47-2369')).toBe('Copiá los 6 números del mensaje que te mandamos al 2244 47-2369.')
    expect(t.copialo).toBe('Copialo del mensaje de WhatsApp.')
  })
})

describe('crear cuenta', () => {
  it('el mail es opcional, pero si se escribe tiene que ser válido', () => {
    expect(mailValido('')).toBe(true)
    expect(mailValido('  ')).toBe(true)
    expect(mailValido('daniel@rissoagro.com.ar')).toBe(true)
    expect(mailValido('daniel@')).toBe(false)
    expect(mailValido('daniel rissoagro.com')).toBe(false)
  })
  it('separa nombre y apellido del campo único del celular', () => {
    expect(separarNombre('Daniel Risso')).toEqual({ nombre: 'Daniel', apellido: 'Risso' })
    expect(separarNombre('María José Pérez')).toEqual({ nombre: 'María José', apellido: 'Pérez' })
    expect(separarNombre('Marianela Di Salvo')).toEqual({ nombre: 'Marianela', apellido: 'Di Salvo' })
    expect(separarNombre('Juan De la Torre')).toEqual({ nombre: 'Juan', apellido: 'De la Torre' })
    expect(separarNombre('María de los Ángeles Pérez')).toEqual({ nombre: 'María de los Ángeles', apellido: 'Pérez' })
    expect(separarNombre('De Luca')).toEqual({ nombre: 'De', apellido: 'Luca' })
    expect(separarNombre('Daniel')).toEqual({ nombre: 'Daniel', apellido: '' })
  })
})
