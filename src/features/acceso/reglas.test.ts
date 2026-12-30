import { describe, expect, it } from 'vitest'
import {
  CONTRASENA_ELEGIDA,
  eligioContrasena,
  debePedirContrasena,
  codigoDeLoPegado,
  errorAlPedir,
  estadoDelCodigo,
  limpiarCodigo,
  mailValido,
  mostrarCodigo,
  relojMinutos,
  segundosParaReenviar,
  separarNombre,
  VENCE_MS,
  errorAlEntrar,
  errorAlGuardarContrasena,
  faltaEnContrasena,
  MINIMO_CONTRASENA,
  requisitosContrasena,
  vaIgual,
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

describe('la contraseña', () => {
  it('pide al menos el mínimo de Supabase', () => {
    expect(MINIMO_CONTRASENA).toBe(8)
    expect(faltaEnContrasena('')).toBe('Elegí una contraseña.')
    expect(faltaEnContrasena('      ')).toBe('La contraseña no puede ser sólo espacios.')
    expect(faltaEnContrasena('campo-1')).toBe('Tiene que tener al menos 8 letras o números.')
    expect(faltaEnContrasena('la vaca overa')).toBe('Le falta una mayúscula.')
    expect(faltaEnContrasena('La vaca overa')).toBeNull()
  })
})

describe('errores al entrar con contraseña', () => {
  it('contraseña mal, número sin cuenta o cuenta sin contraseña: el mismo aviso', () => {
    expect(errorAlEntrar({ code: 'invalid_credentials', status: 400, message: 'Invalid login credentials' })).toEqual({ tipo: 'no-coincide' })
  })
  it('celular sin confirmar', () => {
    expect(errorAlEntrar({ code: 'phone_not_confirmed', status: 400, message: 'Phone not confirmed' })).toEqual({ tipo: 'sin-confirmar' })
  })
  it('muchos intentos: esperar', () => {
    expect(errorAlEntrar({ status: 429, message: 'Request rate limit reached' })).toEqual({ tipo: 'esperar', segundos: 60 })
  })
  it('sin señal', () => {
    expect(errorAlEntrar({ name: 'AuthRetryableFetchError', status: 0, message: 'Failed to fetch' })).toEqual({ tipo: 'sin-senal' })
  })
  it('cualquier otro', () => {
    expect(errorAlEntrar({ status: 500, message: 'boom' })).toEqual({ tipo: 'otro' })
  })
})

describe('errores al guardar la contraseña', () => {
  it('corta, repetida, pide confirmar de nuevo, sin señal y otro', () => {
    expect(errorAlGuardarContrasena({ code: 'weak_password', message: 'Password should be at least 8 characters.' })).toContain('al menos 8')
    expect(errorAlGuardarContrasena({ code: 'same_password', message: 'New password should be different from the old password.' })).toBe('Es la misma que tenías. Elegí otra.')
    expect(errorAlGuardarContrasena({ code: 'reauthentication_needed', message: 'Password update requires reauthentication' })).toContain('Me olvidé la contraseña')
    expect(errorAlGuardarContrasena({ name: 'AuthRetryableFetchError', status: 0, message: 'Failed to fetch' })).toContain('Sin señal')
    expect(errorAlGuardarContrasena({ status: 500, message: 'boom' })).toBe('No pudimos guardar la contraseña. Probá de nuevo en un rato.')
  })
})

describe('quién ya eligió su contraseña', () => {
  it('sólo cuenta la marca que deja guardarla, no la contraseña al azar de las cuentas con código', () => {
    expect(eligioContrasena({ [CONTRASENA_ELEGIDA]: '2026-12-22T10:00:00Z' })).toBe(true)
    expect(eligioContrasena({ nombre: 'Daniel' })).toBe(false)
    expect(eligioContrasena(undefined)).toBe(false)
    expect(eligioContrasena(null)).toBe(false)
  })
})

describe('la contraseña es obligatoria', () => {
  const base = { celular: '5492240000001', metadata: { nombre: 'Daniel' }, soloWhatsapp: false }

  it('se le pide a una cuenta de antes, sin contraseña', () => {
    expect(debePedirContrasena(base)).toBe(true)
  })
  it('no a quien ya la eligió, a quien sólo usa WhatsApp ni a una cuenta sin celular', () => {
    expect(debePedirContrasena({ ...base, metadata: { [CONTRASENA_ELEGIDA]: '2026-12-22T10:00:00Z' } })).toBe(false)
    expect(debePedirContrasena({ ...base, soloWhatsapp: true })).toBe(false)
    expect(debePedirContrasena({ ...base, celular: '' })).toBe(false)
  })
})

describe('requisitosContrasena', () => {
  const de = (c: string) => Object.fromEntries(requisitosContrasena(c).map((r) => [r.id, r.cumple ? 'cumple' : r.falta]))
  it('dice cuánto falta y tilda lo que se cumple', () => {
    expect(de('')).toEqual({ largo: 'Al menos 8 letras o números', mayuscula: 'Te falta una mayúscula' })
    expect(de('Campo')).toEqual({ largo: 'Te faltan 3 letras o números', mayuscula: 'cumple' })
    expect(de('tranque')).toEqual({ largo: 'Te falta 1 letra o número', mayuscula: 'Te falta una mayúscula' })
    expect(de('Tranquera azul')).toEqual({ largo: 'cumple', mayuscula: 'cumple' })
  })
  it('no avisa que es distinta mientras viene igual', () => {
    expect(vaIgual('Tranquera azul', 'Tranq')).toBe(true)
    expect(vaIgual('Tranquera azul', 'Tranw')).toBe(false)
  })
})
