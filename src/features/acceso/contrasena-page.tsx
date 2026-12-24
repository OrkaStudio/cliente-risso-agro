import { useState } from 'react'
import { Navigate, useLocation, useNavigate } from 'react-router-dom'
import { toast } from 'sonner'
import { BotonPrincipal } from '@/components/tropero/boton'
import { useAuth } from '@/features/auth/auth-context'
import { AccesoLayout, TarjetaWhatsApp } from './acceso-layout'
import { CampoContrasena } from './campo-contrasena'
import { borrarEnvio, guardarContrasena } from './envio'
import { faltaEnContrasena, MINIMO_CONTRASENA } from './reglas'

/**
 * Por qué llega acá: recién confirmó el celular (alta, invitación o una cuenta de antes que
 * nunca tuvo contraseña), se olvidó la contraseña, la crea estando adentro (cuentas de antes,
 * desde el aviso o Configuración) o la cambia desde Configuración.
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
    titulo: 'Creá tu contraseña',
    bajada: 'Así, cuando salgas, entrás con tu celular y esta contraseña, sin esperar ningún mensaje.',
    boton: 'Guardar',
  },
  cambiar: {
    titulo: 'Cambiá tu contraseña',
    bajada: 'La próxima vez que entres, usá la nueva.',
    boton: 'Guardar',
  },
}

/** A6 · Elegir la contraseña, ya con la sesión abierta (el celular ya está confirmado). */
export function ContrasenaPage() {
  const { session, loading } = useAuth()
  const navigate = useNavigate()
  const location = useLocation()
  const motivo = (location.state as { motivo?: MotivoContrasena } | null)?.motivo ?? 'primera'
  const [contrasena, setContrasena] = useState('')
  const [intento, setIntento] = useState(false)
  const [guardando, setGuardando] = useState(false)
  const [fallo, setFallo] = useState<string | null>(null)

  if (!loading && !session) return <Navigate to="/login" replace />

  const textos = TEXTOS[motivo]
  const falta = faltaEnContrasena(contrasena, session?.user.phone)

  async function guardar() {
    setIntento(true)
    setFallo(null)
    if (falta || guardando) return
    setGuardando(true)
    const r = await guardarContrasena(contrasena)
    setGuardando(false)
    if (!r.ok) {
      setFallo(r.mensaje)
      return
    }
    borrarEnvio()
    if (motivo === 'crear' || motivo === 'cambiar') {
      toast.success('Listo: guardamos tu contraseña', { description: 'La próxima vez entrás con tu celular y esta.' })
      // Vuelve a donde estaba; si abrió esta pantalla directo, al Inicio.
      const idx = (window.history.state as { idx?: number } | null)?.idx ?? 0
      if (idx > 0) navigate(-1)
      else navigate('/', { replace: true })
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
        <input type="text" name="username" autoComplete="username" value={session?.user.phone ? `+${session.user.phone}` : ''} readOnly hidden />
        <CampoContrasena
          etiqueta={motivo === 'primera' || motivo === 'crear' ? 'Tu contraseña' : 'La contraseña nueva'}
          autoComplete="new-password"
          valor={contrasena}
          onCambio={(v) => {
            setContrasena(v)
            setFallo(null)
          }}
          ayuda={`Al menos ${MINIMO_CONTRASENA} letras o números. Dos o tres palabras juntas andan bien.`}
          error={intento && falta ? falta : undefined}
          autoFocus
        />
        {fallo && <TarjetaWhatsApp tipo="error" titulo="No se guardó" pie={fallo} />}
        <BotonPrincipal type="submit" icono="Candado" cargando={guardando} disabled={guardando || !contrasena}>
          {guardando ? 'Guardando…' : textos.boton}
        </BotonPrincipal>
      </form>
    </AccesoLayout>
  )
}
