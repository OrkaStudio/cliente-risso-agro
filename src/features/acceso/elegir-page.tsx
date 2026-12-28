import { useEffect, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { toast } from 'sonner'
import { BotonPrincipal } from '@/components/tropero/boton'
import { recordarQueAcepto } from '@/features/legales/aceptacion'
import { formatearCelularAR } from '@/lib/telefono'
import { AccesoLayout, TarjetaWhatsApp } from './acceso-layout'
import { CampoContrasena } from './campo-contrasena'
import { elegirConLink, verLink, type Link } from './confirmar'
import { aceptarInvitacion, borrarEnvio, entrarConContrasena } from './envio'
import { AYUDA_CONTRASENA, faltaEnContrasena } from './reglas'

/** El link que el bot manda al WhatsApp que tocó el botón: elige la contraseña y entra. */
export function ElegirPage() {
  const { token = '' } = useParams()
  const navigate = useNavigate()
  const [link, setLink] = useState<Link | null>(null)
  const [contrasena, setContrasena] = useState('')
  const [repetida, setRepetida] = useState('')
  const [intento, setIntento] = useState(false)
  const [guardando, setGuardando] = useState(false)
  const [fallo, setFallo] = useState<string | null>(null)

  useEffect(() => {
    let vivo = true
    void verLink(token).then((l) => {
      if (vivo) setLink(l)
    })
    return () => {
      vivo = false
    }
  }, [token])

  if (!link)
    return (
      <AccesoLayout tituloCelu="Tu contraseña.">
        <p className="text-center text-[14.5px] text-texto-suave" role="status">
          Un segundo…
        </p>
      </AccesoLayout>
    )

  if (link.tipo !== 'vale') {
    const caso = {
      usado: { titulo: 'Ya elegiste tu contraseña', bajada: 'Entrá con tu celular y esa contraseña.' },
      vencido: { titulo: 'Este botón ya venció', bajada: 'Valía 15 minutos. Pedí otro y te llega enseguida.' },
      'sin-senal': { titulo: 'No pudimos abrirlo', bajada: 'Hace falta señal. Probá de nuevo cuando tengas.' },
    }[link.tipo]
    return (
      <AccesoLayout tituloCelu={`${caso.titulo}.`} encabezado={caso}>
        {link.tipo === 'sin-senal' ? (
          <BotonPrincipal icono="Reintentar" onClick={() => window.location.reload()}>
            Probar de nuevo
          </BotonPrincipal>
        ) : link.tipo === 'usado' ? (
          <BotonPrincipal icono="Siguiente" onClick={() => navigate('/login', { state: { celular: link.celular } })}>
            Entrar
          </BotonPrincipal>
        ) : (
          <BotonPrincipal icono="Celular" onClick={() => navigate('/login')}>
            Volver a Troppero
          </BotonPrincipal>
        )}
      </AccesoLayout>
    )
  }

  const { celular, motivo } = link
  const falta = faltaEnContrasena(contrasena, celular)
  const distinta = contrasena !== repetida

  async function guardar() {
    setIntento(true)
    setFallo(null)
    if (falta || distinta || guardando) return
    setGuardando(true)
    const r = await elegirConLink(token, contrasena)
    if (r.tipo !== 'listo') {
      setGuardando(false)
      if (r.tipo === 'vencido') setLink({ tipo: 'vencido' })
      else setFallo(r.mensaje)
      return
    }
    borrarEnvio()
    // Aceptó los términos al pedir la confirmación, quizá en otro equipo: se registra acá, al entrar.
    if (r.motivo !== 'recuperar') recordarQueAcepto(r.motivo === 'alta' ? 'registro' : 'invitacion')
    const e = await entrarConContrasena(r.celular, contrasena)
    if (!e.ok) {
      // La contraseña quedó guardada: que entre con ella.
      navigate('/login', { replace: true, state: { celular: r.celular, invitacion: r.invitacion ?? undefined } })
      return
    }
    if (r.invitacion) {
      const a = await aceptarInvitacion(r.invitacion)
      if (!a.ok) toast.error('Entraste, pero no pudimos sumarte a la cuenta', { description: a.mensaje })
    }
    // La regla de destino la aplican los guardas: sin empresa → onboarding.
    navigate('/', { replace: true })
  }

  const nueva = motivo === 'recuperar'
  return (
    <AccesoLayout
      tituloCelu="Elegí tu contraseña."
      encabezado={{ titulo: nueva ? 'Elegí una contraseña nueva' : 'Elegí tu contraseña', bajada: `Con el ${formatearCelularAR(celular)} y esta contraseña entrás desde cualquier celular o compu.` }}
    >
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
        <CampoContrasena
          etiqueta={nueva ? 'La contraseña nueva' : 'Tu contraseña'}
          autoComplete="new-password"
          valor={contrasena}
          onCambio={(v) => {
            setContrasena(v)
            setFallo(null)
          }}
          ayuda={AYUDA_CONTRASENA}
          error={intento && falta ? falta : undefined}
          autoFocus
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
        <BotonPrincipal type="submit" icono="Candado" cargando={guardando} disabled={guardando || !contrasena || !repetida}>
          {guardando ? 'Guardando…' : 'Guardar y entrar'}
        </BotonPrincipal>
      </form>
    </AccesoLayout>
  )
}
