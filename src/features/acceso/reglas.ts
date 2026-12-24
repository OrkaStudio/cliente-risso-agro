// Reglas de Acceso (spec «Troppero para código», sección 1). Sin React ni red:
// se prueban solas en reglas.test.ts.

/** El código vence a los 10 minutos de mandado. */
export const VENCE_MS = 10 * 60 * 1000
/** Se puede pedir otro a los 60 segundos. */
export const REENVIO_MS = 60 * 1000
/** Con 3 intentos fallidos el código se invalida. */
export const INTENTOS = 3

/** El número de Troppero en WhatsApp (el del bot), para «Abrir WhatsApp». */
export const WHATSAPP_TROPERO = '5492244472369'

export type EstadoCodigo =
  | { tipo: 'esperando'; quedan: number }
  | { tipo: 'incorrecto'; quedan: number }
  | { tipo: 'vencido'; motivo: 'tiempo' | 'intentos' }

/** Estado del código según cuándo se mandó y cuántas veces se erró. */
export function estadoDelCodigo(
  enviadoMs: number,
  fallidos: number,
  ahoraMs: number,
): EstadoCodigo {
  if (ahoraMs - enviadoMs >= VENCE_MS) return { tipo: 'vencido', motivo: 'tiempo' }
  if (fallidos >= INTENTOS) return { tipo: 'vencido', motivo: 'intentos' }
  const quedan = INTENTOS - fallidos
  return fallidos > 0 ? { tipo: 'incorrecto', quedan } : { tipo: 'esperando', quedan }
}

/** Segundos que faltan para poder pedir otro código (0 = ya se puede). */
export function segundosParaReenviar(enviadoMs: number, ahoraMs: number): number {
  return Math.max(0, Math.ceil((enviadoMs + REENVIO_MS - ahoraMs) / 1000))
}

/** 42 → «0:42». */
export function relojMinutos(segundos: number): string {
  const m = Math.floor(segundos / 60)
  const s = segundos % 60
  return `${m}:${String(s).padStart(2, '0')}`
}

/**
 * Busca los 6 números del código en lo que el usuario pegó: el código solo
 * («482913», «482 913») o el mensaje entero de WhatsApp («482 913 es tu código
 * para entrar a Troppero…»). Si no hay exactamente un código, null.
 */
export function codigoDeLoPegado(texto: string): string | null {
  const juntos = texto.replace(/(\d)[\s-](?=\d)/g, '$1')
  const encontrados = juntos.match(/(?<!\d)\d{6}(?!\d)/g)
  if (!encontrados || encontrados.length !== 1) return null
  return encontrados[0]
}

/** Lo que se tipea en el campo del código: sólo números, hasta 6. */
export function limpiarCodigo(texto: string): string {
  return texto.replace(/\D/g, '').slice(0, 6)
}

/** «482913» → «482 913», como se ve en el Figma. */
export function mostrarCodigo(codigo: string): string {
  return codigo.length > 3 ? `${codigo.slice(0, 3)} ${codigo.slice(3)}` : codigo
}

export type ErrorAlPedir =
  | { tipo: 'sin-cuenta' }
  | { tipo: 'sin-senal' }
  | { tipo: 'esperar'; segundos: number }
  | { tipo: 'otro'; mensaje: string }

/** Traduce el error de Supabase Auth al pedir el código a un estado del Figma. */
export function errorAlPedir(error: {
  code?: string
  status?: number
  message?: string
  name?: string
}): ErrorAlPedir {
  const msg = (error.message ?? '').toLowerCase()
  if (error.code === 'otp_disabled' || msg.includes('signups not allowed'))
    return { tipo: 'sin-cuenta' }
  if (error.code === 'over_sms_send_rate_limit' || error.status === 429) {
    const seg = Number(/after (\d+) seconds/.exec(error.message ?? '')?.[1] ?? 60)
    return { tipo: 'esperar', segundos: seg }
  }
  if (
    error.name === 'AuthRetryableFetchError' ||
    error.status === 0 ||
    msg.includes('failed to fetch') ||
    msg.includes('network')
  )
    return { tipo: 'sin-senal' }
  return {
    tipo: 'otro',
    mensaje: 'No pudimos mandar el código. Probá de nuevo en un rato.',
  }
}

/** El largo mínimo de la contraseña. Tiene que coincidir con Supabase (Auth → Passwords). */
export const MINIMO_CONTRASENA = 6

/** Qué le falta a la contraseña que eligió, o null si ya sirve. */
export function faltaEnContrasena(contrasena: string): string | null {
  if (contrasena.length === 0) return 'Elegí una contraseña.'
  if (contrasena.trim().length === 0) return 'La contraseña no puede ser sólo espacios.'
  if (contrasena.length < MINIMO_CONTRASENA)
    return `Tiene que tener al menos ${MINIMO_CONTRASENA} letras o números.`
  return null
}

/**
 * Dónde queda anotado que eligió su contraseña (user_metadata). Las cuentas creadas con
 * código traen una contraseña al azar que nadie conoce: auth.users no sirve para saberlo.
 */
export const CONTRASENA_ELEGIDA = 'contrasena_elegida_at'

/** ¿Ya eligió su contraseña? Se lee de los datos de la sesión, sin ir a la red. */
export function eligioContrasena(metadata: Record<string, unknown> | null | undefined): boolean {
  return !!metadata?.[CONTRASENA_ELEGIDA]
}

/** «Ahora no» en el aviso «Creá tu contraseña» lo guarda una semana en este equipo. */
export const POSPONER_AVISO_MS = 7 * 24 * 60 * 60 * 1000

/**
 * El aviso «Creá tu contraseña», para quien entró con código antes de que hubiera
 * contraseñas y sigue con la sesión abierta: si la crea ahora, el día que salga no
 * depende del código. No va para quien sólo usa WhatsApp, ni si lo pospuso hace menos
 * de una semana.
 */
export function mostrarAvisoContrasena(p: { eligio: boolean; soloWhatsapp: boolean; pospuestoMs: number | null; ahoraMs: number }): boolean {
  if (p.eligio || p.soloWhatsapp) return false
  if (p.pospuestoMs !== null && p.ahoraMs - p.pospuestoMs < POSPONER_AVISO_MS) return false
  return true
}

export type ErrorAlEntrar =
  | { tipo: 'no-coincide' }
  | { tipo: 'sin-confirmar' }
  | { tipo: 'sin-senal' }
  | { tipo: 'esperar'; segundos: number }
  | { tipo: 'otro' }

/**
 * Traduce el error de Supabase Auth al entrar con contraseña. Un número sin cuenta,
 * una cuenta que todavía no tiene contraseña y una contraseña equivocada dan el mismo
 * «invalid_credentials»: la pantalla no dice cuál es (no se averigua quién tiene cuenta).
 */
export function errorAlEntrar(error: { code?: string; status?: number; message?: string; name?: string }): ErrorAlEntrar {
  const msg = (error.message ?? '').toLowerCase()
  if (error.code === 'invalid_credentials' || msg.includes('invalid login credentials')) return { tipo: 'no-coincide' }
  if (error.code === 'phone_not_confirmed' || msg.includes('phone not confirmed')) return { tipo: 'sin-confirmar' }
  if (error.status === 429 || error.code === 'over_request_rate_limit') {
    const seg = Number(/after (\d+) seconds/.exec(error.message ?? '')?.[1] ?? 60)
    return { tipo: 'esperar', segundos: seg }
  }
  if (error.name === 'AuthRetryableFetchError' || error.status === 0 || msg.includes('failed to fetch') || msg.includes('network'))
    return { tipo: 'sin-senal' }
  return { tipo: 'otro' }
}

/** Traduce el error de Supabase Auth al guardar la contraseña. */
export function errorAlGuardarContrasena(error: { code?: string; status?: number; message?: string; name?: string }): string {
  const msg = (error.message ?? '').toLowerCase()
  // Primero la repetida: su mensaje («New password should be different…») también dice «password should».
  if (error.code === 'same_password' || msg.includes('different from the old'))
    return 'Es la misma que tenías. Elegí otra.'
  if (error.code === 'weak_password' || msg.includes('should be at least'))
    return `Tiene que tener al menos ${MINIMO_CONTRASENA} letras o números.`
  if (error.code === 'reauthentication_needed' || msg.includes('reauthentication'))
    return 'Para cambiarla hace falta confirmar tu celular de nuevo. Salí y entrá con «Me olvidé la contraseña».'
  if (error.name === 'AuthRetryableFetchError' || error.status === 0 || msg.includes('failed to fetch') || msg.includes('network'))
    return 'Sin señal. Probá de nuevo cuando tengas conexión.'
  return 'No pudimos guardar la contraseña. Probá de nuevo en un rato.'
}

/** Un mail opcional: vacío vale; si se escribe, tiene que parecer un mail. */
export function mailValido(mail: string): boolean {
  const m = mail.trim()
  return m === '' || /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(m)
}

const PARTICULAS = new Set(['de', 'del', 'di', 'da', 'dos', 'das', 'la', 'las', 'los', 'van', 'von', 'y'])

/**
 * «Daniel Risso» → «Daniel» y «Risso» (el celular pide uno solo). El apellido se queda con las partículas que lo
 * preceden (Lau, 11/12: «Marianela Di Salvo» quedaba «Marianela Di» y «Salvo»): «Juan De la Torre» → «Juan» y «De la Torre».
 */
export function separarNombre(completo: string): { nombre: string; apellido: string } {
  const partes = completo.trim().split(/\s+/).filter(Boolean)
  if (partes.length <= 1) return { nombre: partes[0] ?? '', apellido: '' }
  let i = partes.length - 1
  while (i > 1 && PARTICULAS.has(partes[i - 1]!.toLowerCase())) i--
  return { nombre: partes.slice(0, i).join(' '), apellido: partes.slice(i).join(' ') }
}
