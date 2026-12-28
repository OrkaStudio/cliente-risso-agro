import { useState } from 'react'
import { Navigate, useLocation, useNavigate } from 'react-router-dom'
import { toast } from 'sonner'
import { BotonChico, BotonPrincipal } from '@/components/tropero/boton'
import { useAuth } from '@/features/auth/auth-context'
import { formatearMientrasEscribe, normalizarCelularAR, queFaltaCelular } from '@/lib/telefono'
import { AccesoLayout, Legales, Preguntas, TarjetaWhatsApp } from './acceso-layout'
import { CampoCelular } from './campo-celular'
import { CampoContrasena } from './campo-contrasena'
import { aceptarInvitacion, entrarConContrasena, leerEnvio } from './envio'

type Estado = 'base' | 'entrando' | 'no-coincide' | 'sin-confirmar' | 'sin-senal' | 'esperar' | 'error'

/** A1 · Entrar: el celular y la contraseña (22/12; antes era un código por WhatsApp). */
export function EntrarPage() {
  const { session, loading } = useAuth()
  const navigate = useNavigate()
  const location = useLocation()
  const llega = location.state as { celular?: string; invitacion?: string } | null
  const inicial = llega?.celular ?? leerEnvio()?.celular ?? ''
  const [celular, setCelular] = useState(() => (inicial ? formatearMientrasEscribe(inicial) : ''))
  const [contrasena, setContrasena] = useState('')
  const [estado, setEstado] = useState<Estado>('base')

  // Mientras entra no se redirige solo: si viene de una invitación, primero queda en esa cuenta.
  if (!loading && session && estado !== 'entrando') return <Navigate to="/" replace />

  const e164 = normalizarCelularAR(celular)

  async function entrar() {
    if (!e164 || !contrasena || estado === 'entrando') return
    setEstado('entrando')
    const r = await entrarConContrasena(e164, contrasena)
    if (r.ok) {
      if (llega?.invitacion) {
        const a = await aceptarInvitacion(llega.invitacion)
        if (!a.ok) toast.error('Entraste, pero no pudimos sumarte a la cuenta', { description: a.mensaje })
      }
      // La regla de destino la aplican los guardas: sin empresa → onboarding.
      navigate('/', { replace: true })
      return
    }
    setEstado(r.error.tipo === 'otro' ? 'error' : r.error.tipo)
  }

  function cambiar(set: (v: string) => void) {
    return (v: string) => {
      set(v)
      if (estado !== 'entrando') setEstado('base')
    }
  }

  // «Me olvidé» sirve también para las cuentas de antes, que entraban con un código y no tienen contraseña.
  const recuperar = () => navigate('/login/recuperar', { state: { celular: e164 ?? undefined, invitacion: llega?.invitacion } })

  return (
    <AccesoLayout
      tituloCompu="Tu campo, donde lo dejaste."
      tituloCelu="Entrá con tu celular."
      pie={<Legales sobreFoto />}
      encabezado={{ titulo: 'Volvé a tu campo', bajada: 'Entrá con tu celular y tu contraseña.' }}
    >
      <form
        className="contents"
        noValidate
        onSubmit={(ev) => {
          ev.preventDefault()
          void entrar()
        }}
      >
        <CampoCelular
          etiqueta="Tu celular, el que tiene WhatsApp"
          valor={celular}
          onCambio={cambiar(setCelular)}
          invalido={estado === 'no-coincide'}
          autoFocus={!celular}
          falta={estado === 'base' && celular && !e164 ? (queFaltaCelular(celular) ?? undefined) : undefined}
        />
        <div className="flex flex-col gap-1.5">
          <CampoContrasena
            etiqueta="Tu contraseña"
            autoComplete="current-password"
            valor={contrasena}
            onCambio={cambiar(setContrasena)}
            error={estado === 'no-coincide' ? 'El celular o la contraseña no coinciden.' : undefined}
            autoFocus={!!celular}
          />
          <BotonChico type="button" className="mt-1 self-end" onClick={recuperar}>
            Me olvidé la contraseña
          </BotonChico>
        </div>
        {estado === 'no-coincide' ? (
          <TarjetaWhatsApp
            tipo="error"
            titulo="No pudimos entrar"
            pie="Revisá el número y la contraseña. Si antes entrabas con un código y nunca elegiste una contraseña, tocá «Me olvidé la contraseña» y la creás."
          />
        ) : estado === 'sin-confirmar' ? (
          <TarjetaWhatsApp
            tipo="error"
            titulo="Falta confirmar tu celular"
            pie="Tocá «Me olvidé la contraseña»: confirmás el celular por WhatsApp y elegís la contraseña."
          />
        ) : estado === 'sin-senal' ? (
          <TarjetaWhatsApp tipo="sin-senal" />
        ) : estado === 'esperar' ? (
          <TarjetaWhatsApp tipo="error" titulo="Muchos intentos seguidos" pie="Esperá un minuto y probá de nuevo." />
        ) : estado === 'error' ? (
          <TarjetaWhatsApp tipo="error" titulo="No pudimos entrar" pie="Probá de nuevo en un rato." />
        ) : null}
        <BotonPrincipal
          type="submit"
          icono={estado === 'sin-senal' || estado === 'error' ? 'Reintentar' : 'Siguiente'}
          cargando={estado === 'entrando'}
          disabled={!e164 || !contrasena || estado === 'entrando'}
        >
          {estado === 'entrando' ? 'Entrando…' : estado === 'sin-senal' || estado === 'error' ? 'Probar de nuevo' : 'Entrar'}
        </BotonPrincipal>
      </form>
      <Preguntas
        filas={[
          {
            // Las cuentas de antes: dicho acá, sin esperar a que prueben y fallen.
            texto: '¿Entrabas con un código?',
            boton: (
              <BotonChico type="button" onClick={recuperar}>
                Creá tu contraseña
              </BotonChico>
            ),
          },
          {
            texto: '¿Primera vez?',
            boton: (
              <BotonChico type="button" onClick={() => navigate('/registro', { state: { celular: e164 ?? undefined } })}>
                Creá tu cuenta
              </BotonChico>
            ),
          },
          {
            texto: '¿Cambiaste de número?',
            boton: (
              <BotonChico type="button" onClick={() => navigate('/cambie-de-numero')}>
                Te ayudamos
              </BotonChico>
            ),
          },
        ]}
      />
    </AccesoLayout>
  )
}
