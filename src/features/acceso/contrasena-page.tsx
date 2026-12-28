import { useState } from 'react'
import { Navigate, useLocation, useNavigate } from 'react-router-dom'
import { toast } from 'sonner'
import { BotonChico, BotonPrincipal } from '@/components/tropero/boton'
import { useAuth } from '@/features/auth/auth-context'
import { formatearCelularAR } from '@/lib/telefono'
import { AccesoLayout, Preguntas, TarjetaWhatsApp } from './acceso-layout'
import { CampoContrasena } from './campo-contrasena'
import { borrarEnvio, esMiContrasena, guardarContrasena, tengoContrasena } from './envio'
import { AYUDA_CONTRASENA, faltaEnContrasena } from './reglas'

/**
 * Por qué llega acá: recién confirmó el celular (alta, invitación o una cuenta de antes que
 * nunca tuvo contraseña), se olvidó la contraseña, la crea estando adentro (cuentas de antes:
 * se les pide sí o sí, contrasena-obligatoria.tsx) o la cambia desde Configuración.
 */
export type MotivoContrasena = 'primera' | 'nueva' | 'crear' | 'cambiar'

const TEXTOS: Record<MotivoContrasena, { titulo: string; bajada: string; boton: string }> = {
  primera: {
    titulo: 'Elegí tu contraseña',
    bajada: 'Con tu celular y esta contraseña entrás desde cualquier celular o compu.',
    boton: 'Guardar y entrar',
  },
  nueva: {
    titulo: 'Elegí una contraseña nueva',
    bajada: 'Ya confirmaste tu celular. La próxima vez entrás con esta.',
    boton: 'Guardar y entrar',
  },
  crear: {
    titulo: 'Elegí tu propia contraseña',
    bajada: 'Cambió la forma de entrar a Troppero.',
    boton: 'Guardar y seguir',
  },
  cambiar: {
    titulo: 'Cambiá tu contraseña',
    bajada: 'La próxima vez entrás con la nueva.',
    boton: 'Guardar',
  },
}

/** A6 · Elegir la contraseña, ya con la sesión abierta (el celular ya está confirmado). */
export function ContrasenaPage() {
  const { session, loading } = useAuth()
  const navigate = useNavigate()
  const location = useLocation()
  const llega = location.state as { motivo?: MotivoContrasena; volver?: string } | null
  const motivo = llega?.motivo ?? 'primera'
  // Se la pidió la app: a dónde vuelve.
  const volver = llega?.volver
  const [actual, setActual] = useState('')
  const [actualMal, setActualMal] = useState(false)
  const [contrasena, setContrasena] = useState('')
  const [repetida, setRepetida] = useState('')
  const [intento, setIntento] = useState(false)
  const [guardando, setGuardando] = useState(false)
  const [fallo, setFallo] = useState<string | null>(null)
  const [sinSenal, setSinSenal] = useState(false)

  if (!loading && !session) return <Navigate to="/login" replace />

  const textos = TEXTOS[motivo]
  const falta = faltaEnContrasena(contrasena, session?.user.phone)
  const distinta = contrasena !== repetida
  const celular = session?.user.phone ? `+${session.user.phone}` : ''
  // Vuelve a donde estaba; si abrió esta pantalla directo, al Inicio.
  const volverAtras = () => (((window.history.state as { idx?: number } | null)?.idx ?? 0) > 0 ? navigate(-1) : navigate('/', { replace: true }))

  async function guardar() {
    setIntento(true)
    setFallo(null)
    if (falta || distinta || guardando) return
    setGuardando(true)
    if (motivo === 'cambiar') {
      const c = await esMiContrasena(celular, actual)
      if (!c.ok) {
        setGuardando(false)
        if (c.error.tipo === 'no-coincide') setActualMal(true)
        else setFallo(c.error.tipo === 'sin-senal' ? 'Sin señal. Probá de nuevo cuando tengas conexión.' : c.error.tipo === 'esperar' ? 'Muchos intentos seguidos. Esperá un minuto y probá de nuevo.' : 'No pudimos comprobar tu contraseña. Probá de nuevo en un rato.')
        return
      }
    }
    const r = await guardarContrasena(contrasena)
    if (!r.ok) {
      // Si se quedó sin señal justo acá, no se lo deja afuera: se la pedimos cuando vuelva.
      if (volver) setSinSenal((await tengoContrasena()) === null)
      setGuardando(false)
      setFallo(r.mensaje)
      return
    }
    setGuardando(false)
    borrarEnvio()
    if (motivo === 'crear' || motivo === 'cambiar') {
      toast.success('Listo: guardamos tu contraseña', { description: 'La próxima vez entrás con tu celular y esta.' })
      if (volver) {
        navigate(volver, { replace: true })
        return
      }
      volverAtras()
      return
    }
    // La regla de destino la aplican los guardas: sin empresa → onboarding.
    navigate('/', { replace: true })
  }

  return (
    <AccesoLayout tituloCelu={`${textos.titulo}.`} encabezado={{ titulo: textos.titulo, bajada: textos.bajada }}>
      <form
        className="contents"
        noValidate
        onSubmit={(ev) => {
          ev.preventDefault()
          void guardar()
        }}
      >
        {/* Para que el celular la guarde junto al número (gestores de contraseñas). */}
        <input type="text" name="username" autoComplete="username" value={celular} readOnly hidden />
        {motivo === 'crear' && <QueCambio celular={celular} />}
        {motivo === 'cambiar' && (
          <div className="flex flex-col gap-1.5">
            <CampoContrasena
              etiqueta="La contraseña que tenés ahora"
              autoComplete="current-password"
              valor={actual}
              onCambio={(v) => {
                setActual(v)
                setActualMal(false)
                setFallo(null)
              }}
              error={actualMal ? 'No es la que tenés ahora.' : undefined}
              autoFocus
            />
            <BotonChico type="button" className="mt-1 self-end" onClick={() => navigate('/login/recuperar', { state: { celular, desdeAdentro: true } })}>
              Me olvidé la contraseña
            </BotonChico>
          </div>
        )}
        <CampoContrasena
          etiqueta={motivo === 'primera' || motivo === 'crear' ? 'Tu contraseña' : 'La contraseña nueva'}
          autoComplete="new-password"
          valor={contrasena}
          onCambio={(v) => {
            setContrasena(v)
            setFallo(null)
          }}
          ayuda={AYUDA_CONTRASENA}
          error={intento && falta ? falta : undefined}
          autoFocus={motivo !== 'cambiar' && motivo !== 'crear'}
        />
        <CampoContrasena
          etiqueta="Repetila"
          autoComplete="new-password"
          valor={repetida}
          onCambio={(v) => {
            setRepetida(v)
            setFallo(null)
          }}
          error={intento && !falta && distinta ? 'No es igual a la de arriba.' : undefined}
        />
        {fallo && <TarjetaWhatsApp tipo="error" titulo="No se guardó" pie={fallo} />}
        <BotonPrincipal type="submit" icono="Candado" cargando={guardando} disabled={guardando || !contrasena || !repetida || (motivo === 'cambiar' && !actual)}>
          {guardando ? 'Guardando…' : textos.boton}
        </BotonPrincipal>
        {volver && fallo && sinSenal && (
          <BotonChico type="button" className="self-center" onClick={() => navigate(volver, { replace: true })}>
            Seguir sin señal
          </BotonChico>
        )}
      </form>
      {motivo === 'cambiar' && (
        <Preguntas
          filas={[
            {
              texto: '¿La dejás como está?',
              boton: (
                <BotonChico type="button" onClick={volverAtras}>
                  Volver
                </BotonChico>
              ),
            },
          ]}
        />
      )}
    </AccesoLayout>
  )
}

/** Quien ya usaba Troppero: cómo entraba, cómo entra ahora y que no se toca nada de lo suyo (Lau, 28/12). */
function QueCambio({ celular }: { celular: string }) {
  return (
    <div className="flex flex-col gap-3">
      <dl className="grid grid-cols-[auto_1fr] items-baseline gap-x-4 gap-y-2.5 rounded-[18px] bg-white/70 px-[18px] py-4 text-[15px] leading-snug shadow-[inset_0_0_0_1px_rgb(51_38_26/.08)]">
        <dt className="text-texto-suave">Antes</dt>
        <dd className="text-texto-suave">Te pasábamos un código</dd>
        <dt className="font-bold text-principal">Ahora</dt>
        <dd className="font-semibold text-texto">
          Tu celular <span className="whitespace-nowrap">{formatearCelularAR(celular)}</span> y una contraseña que elegís vos
        </dd>
      </dl>
      <p className="text-center text-[14px] leading-snug text-balance text-texto-suave">Es sólo tuya: nosotros no la vemos. Todo lo que cargaste sigue igual.</p>
    </div>
  )
}
