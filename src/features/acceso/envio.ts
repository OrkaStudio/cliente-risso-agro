import { createClient } from '@supabase/supabase-js'
import type { Niveles } from '@/features/empresa/secciones'
import { VERSION_LEGALES } from '@/features/legales/textos'
import { guardarCuentaElegida } from '@/features/empresa/cuenta-activa'
import { env } from '@/lib/env'
import { avisarError } from '@/lib/errores'
import { supabase } from '@/lib/supabase/client'
import { CANAL } from './canal'
import { pedirConfirmacion, type DatosPedido } from './confirmar'
import {
  CONTRASENA_ELEGIDA,
  eligioContrasena,
  errorAlEntrar,
  errorAlGuardarContrasena,
  errorAlPedir,
  REENVIO_MS,
  type ErrorAlEntrar,
  type ErrorAlPedir,
} from './reglas'

// El recorrido A1 → A2 (o A3 → A2) en curso: a qué número se mandó el código,
// cuándo y cuántas veces se erró. Vive en sessionStorage para que recargar la
// pantalla del código no lo pierda; se borra al entrar.

const CLAVE = 'tropero:acceso'

export type Envio = {
  /** E.164: +5492241558820 */
  celular: string
  enviadoMs: number
  fallidos: number
  /** Viene de «Crear cuenta»: al entrar va al onboarding. */
  alta: boolean
  /** Token de la invitación (A4): al entrar se acepta y queda en la empresa. */
  invitacion?: string
  /** Viene de «Me olvidé la contraseña»: confirmado el celular, elige una nueva. */
  recuperar?: boolean
  /** La invitación es para usar Troppero sólo por WhatsApp: no entra a la app, no elige contraseña. */
  soloWhatsapp?: boolean
  /** Canal «boton»: el pedido que se mira mientras espera el toque, y sus datos por si hay que mandarlo de nuevo. */
  pedido?: string
  /** Lo que dice el botón que tiene que tocar. */
  boton?: string
  datos?: DatosPedido
}

export function leerEnvio(): Envio | null {
  try {
    const crudo = sessionStorage.getItem(CLAVE)
    return crudo ? (JSON.parse(crudo) as Envio) : null
  } catch {
    return null
  }
}

export function guardarEnvio(envio: Envio) {
  try {
    sessionStorage.setItem(CLAVE, JSON.stringify(envio))
  } catch {
    // Sin storage (modo privado estricto): el recorrido sigue en memoria.
  }
}

export function borrarEnvio() {
  try {
    sessionStorage.removeItem(CLAVE)
  } catch {
    // nada
  }
}

/**
 * Anota que salió un código. Si Supabase dijo «esperá N segundos» es porque ya
 * se mandó uno hace menos de un minuto: el reloj arranca de ese envío. Si el
 * número es el mismo del recorrido en curso, se conservan sus intentos.
 */
export function marcarEnviado(
  celular: string,
  {
    alta,
    esperaSegundos,
    invitacion,
    recuperar,
    soloWhatsapp,
  }: { alta: boolean; esperaSegundos?: number; invitacion?: string; recuperar?: boolean; soloWhatsapp?: boolean },
): Envio {
  const ahora = Date.now()
  const previo = leerEnvio()
  const mismo = previo?.celular === celular
  const envio: Envio =
    esperaSegundos === undefined
      ? { celular, enviadoMs: ahora, fallidos: 0, alta, invitacion, recuperar, soloWhatsapp }
      : {
          celular,
          enviadoMs: mismo ? previo.enviadoMs : ahora - (REENVIO_MS - esperaSegundos * 1000),
          fallidos: mismo ? previo.fallidos : 0,
          alta: mismo ? previo.alta || alta : alta,
          invitacion: invitacion ?? (mismo ? previo.invitacion : undefined),
          recuperar: recuperar ?? (mismo ? previo.recuperar : undefined),
          soloWhatsapp: soloWhatsapp ?? (mismo ? previo.soloWhatsapp : undefined),
        }
  guardarEnvio(envio)
  return envio
}

/** «Otro» es lo que la persona no puede resolver (contraseña mal o sin señal tienen su propio aviso): es nuestro. */
function avisandoSiEsRaro<E extends { tipo: string }>(traducido: E, original: unknown): E {
  if (traducido.tipo === 'otro') avisarError('acceso', original)
  return traducido
}

type DatosAlta = { nombre: string; apellido: string; mail: string }

/**
 * Pide el código que confirma el celular: al crear la cuenta, al aceptar una
 * invitación y al recuperar la contraseña. Supabase lo genera y lo manda (hook
 * enviar-codigo). Sin `alta`, un número sin cuenta no recibe nada y vuelve
 * «sin-cuenta»; con `alta`, se crea el usuario con su nombre y mail.
 *
 * La contraseña NO se manda acá: se elige después de confirmar el celular
 * (guardarContrasena). Si se mandara en el alta, quien ocupa primero el número
 * de otro deja puesta su contraseña y entra cuando el dueño real lo confirma
 * (probado el 22/12: Supabase no la reemplaza en un segundo alta).
 */
export async function pedirCodigo(
  celular: string,
  alta?: DatosAlta,
): Promise<{ ok: true } | { ok: false; error: ErrorAlPedir }> {
  try {
    const { error } = await supabase.auth.signInWithOtp({
      phone: celular,
      options: alta
        ? {
            shouldCreateUser: true,
            // user_metadata: el onboarding sugiere «<Apellido> Agro» como empresa.
            data: {
              nombre: alta.nombre.trim(),
              apellido: alta.apellido.trim(),
              celular,
              ...(alta.mail.trim() ? { mail: alta.mail.trim() } : {}),
              // Qué versión de los términos aceptó al crear la cuenta (se registra al entrar).
              acepto_legales: VERSION_LEGALES,
            },
          }
        : { shouldCreateUser: false },
    })
    if (error) return { ok: false, error: avisandoSiEsRaro(errorAlPedir(error), error) }
    return { ok: true }
  } catch (e) {
    return { ok: false, error: avisandoSiEsRaro(errorAlPedir(e as Error), e) }
  }
}

/**
 * Empieza a confirmar un celular por el canal que esté prendido y deja anotado el recorrido. Con `ok`, la pantalla que
 * sigue es TEXTOS_CANAL.ruta. Lo usan Crear cuenta, Te invitaron y Me olvidé la contraseña.
 */
export async function empezarConfirmacion(p: DatosPedido): Promise<{ ok: true } | { ok: false; error: ErrorAlPedir }> {
  const marcas = { alta: p.motivo === 'alta', invitacion: p.invitacion, recuperar: p.motivo === 'recuperar' }
  if (CANAL === 'boton') {
    const r = await pedirConfirmacion(p)
    if (r.ok) {
      guardarEnvio({ celular: p.celular, enviadoMs: Date.now(), fallidos: 0, ...marcas, pedido: r.id, boton: r.boton, datos: p })
      return { ok: true }
    }
    if (r.error.tipo !== 'esperar') return r
    // Recién salió uno a ese número: si lo pidió desde acá, sigue esperando ése.
    const previo = leerEnvio()
    if (previo?.pedido && previo.celular === p.celular && previo.datos?.motivo === p.motivo) return { ok: true }
    return { ok: false, error: { tipo: 'otro', mensaje: `Recién salió un WhatsApp a ese número. Miralo, o pedí otro en ${r.error.segundos} segundos.` } }
  }
  const r = await pedirCodigo(p.celular, p.motivo === 'recuperar' ? undefined : { nombre: p.nombre ?? '', apellido: p.apellido ?? '', mail: p.mail ?? '' })
  if (!r.ok && r.error.tipo !== 'esperar') return r
  marcarEnviado(p.celular, { ...marcas, esperaSegundos: r.ok ? undefined : r.error.tipo === 'esperar' ? r.error.segundos : undefined })
  return { ok: true }
}

/** Valida el código. Si es bueno, Supabase deja la sesión abierta. */
export async function verificarCodigo(
  celular: string,
  codigo: string,
): Promise<'ok' | 'incorrecto' | 'sin-senal'> {
  try {
    const { data, error } = await supabase.auth.verifyOtp({
      phone: celular,
      token: codigo,
      type: 'sms',
    })
    if (error || !data.session) {
      return errorAlPedir(error ?? {}).tipo === 'sin-senal' ? 'sin-senal' : 'incorrecto'
    }
    return 'ok'
  } catch {
    return 'sin-senal'
  }
}

// Acá no se mira `navigator.onLine`: a veces dice que no hay señal aunque haya, y no dejaba entrar ni guardar
// (Lau, 28/12). Se manda siempre; si de verdad no hay, el pedido falla solo y se avisa.

/** Entrar con celular y contraseña. */
export async function entrarConContrasena(
  celular: string,
  contrasena: string,
): Promise<{ ok: true } | { ok: false; error: ErrorAlEntrar }> {
  try {
    const { data, error } = await supabase.auth.signInWithPassword({ phone: celular, password: contrasena })
    if (error || !data.session) return { ok: false, error: avisandoSiEsRaro(errorAlEntrar(error ?? {}), error) }
    return { ok: true }
  } catch (e) {
    return { ok: false, error: avisandoSiEsRaro(errorAlEntrar(e as Error), e) }
  }
}

/**
 * ¿Es la contraseña que tiene ahora? Se prueba con un cliente aparte, que no guarda nada: la
 * sesión abierta no se toca. Es para que nadie la cambie con un celular ajeno abierto.
 */
export async function esMiContrasena(celular: string, contrasena: string): Promise<{ ok: true } | { ok: false; error: ErrorAlEntrar }> {
  try {
    const aparte = createClient(env.supabaseUrl, env.supabasePublishableKey, {
      auth: { storageKey: 'troppero-comprobar', persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
    })
    const { error } = await aparte.auth.signInWithPassword({ phone: celular, password: contrasena })
    if (error) return { ok: false, error: avisandoSiEsRaro(errorAlEntrar(error), error) }
    await aparte.auth.signOut({ scope: 'local' }).catch(() => {})
    return { ok: true }
  } catch (e) {
    return { ok: false, error: avisandoSiEsRaro(errorAlEntrar(e as Error), e) }
  }
}

/** ¿La persona con la que entró ya eligió su contraseña? null si no se pudo saber. */
export async function tengoContrasena(): Promise<boolean | null> {
  const { data, error } = await supabase.auth.getUser()
  if (error || !data.user) return null
  return eligioContrasena(data.user.user_metadata)
}

/**
 * Guarda la contraseña de la cuenta con la que entró (la primera vez o una nueva). Con `valeLaMisma`, si ya era ésa
 * se la da por elegida: Supabase la rechaza por repetida y la persona quedaba trabada (Lau, 28/12).
 */
export async function guardarContrasena(contrasena: string, { valeLaMisma }: { valeLaMisma: boolean }): Promise<{ ok: true } | { ok: false; mensaje: string }> {
  try {
    const data = { [CONTRASENA_ELEGIDA]: new Date().toISOString() }
    let { error } = await supabase.auth.updateUser({ password: contrasena, data })
    if (valeLaMisma && error?.code === 'same_password') ({ error } = await supabase.auth.updateUser({ data }))
    if (error) {
      const mensaje = errorAlGuardarContrasena(error)
      if (mensaje === errorAlGuardarContrasena({})) avisarError('acceso', error)
      return { ok: false, mensaje }
    }
    return { ok: true }
  } catch (e) {
    return { ok: false, mensaje: errorAlGuardarContrasena(e as Error) }
  }
}

/** ¿Ese número ya tiene cuenta? (A3 avisa y ofrece entrar). */
export async function celularTieneCuenta(celular: string): Promise<boolean> {
  const { data } = await supabase.rpc('celular_tiene_cuenta', { p_celular: celular })
  return data === true
}

export type Invitacion = {
  empresa: string
  invita: string
  nombre: string
  /** encargado, peon, vet o lo que escribió el dueño. */
  rol: string
  /** E.164 */
  celular: string
  vencida: boolean
  usada: boolean
  /** Lo que le habilitó el dueño, sección por sección. */
  niveles: Niveles
  /** «whatsapp»: la invitación es para usar Troppero sólo por WhatsApp. */
  acceso: string
}

/** A4: lo que muestra el link de invitación (sin sesión). null si no existe. */
export async function leerInvitacion(token: string): Promise<Invitacion | null | 'sin-senal'> {
  const { data, error } = await supabase.rpc('invitacion_por_token', { p_token: token })
  if (error) return errorAlPedir(error).tipo === 'sin-senal' ? 'sin-senal' : null
  const fila = data?.[0]
  if (!fila) return null
  return { ...fila, niveles: fila.niveles as Niveles, celular: `+${fila.celular}` }
}

/**
 * Ya con la sesión del celular invitado: queda en la empresa con su rol. Si ya
 * estaba en otras cuentas (varias cuentas, 14/11), entra a la que acaba de
 * aceptar: es la que eligió al tocar el link.
 */
export async function aceptarInvitacion(token: string): Promise<{ ok: true } | { ok: false; mensaje: string }> {
  const { data, error } = await supabase.rpc('aceptar_invitacion', { p_token: token })
  if (error) return { ok: false, mensaje: error.message }
  const { data: sesion } = await supabase.auth.getSession()
  if (data && sesion.session) guardarCuentaElegida(sesion.session.user.id, data)
  return { ok: true }
}
