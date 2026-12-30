import { useState } from 'react'
import { Navigate, useLocation, useNavigate } from 'react-router-dom'
import { BotonChico, BotonPrincipal } from '@/components/tropero/boton'
import { useAuth } from '@/features/auth/auth-context'
import { formatearCelularAR, formatearMientrasEscribe, normalizarCelularAR, queFaltaCelular } from '@/lib/telefono'
import { AccesoLayout, Preguntas, TarjetaWhatsApp } from './acceso-layout'
import { CampoCelular } from './campo-celular'
import { CANAL, TEXTOS_CANAL } from './canal'
import { empezarConfirmacion } from './envio'
import { RecuperarPorWhatsapp } from './recuperar-whatsapp'

type Estado = 'base' | 'mandando' | 'sin-cuenta' | 'sin-senal' | 'error'

/**
 * Me olvidé la contraseña (o la cuenta es de antes y nunca tuvo una): se confirma
 * que el celular es suyo y después elige la contraseña nueva.
 */
export function RecuperarPage() {
  const { session, loading } = useAuth()
  const adentro = !!(useLocation().state as { desdeAdentro?: boolean } | null)?.desdeAdentro
  // Con la sesión abierta sólo se llega desde «Cambiá tu contraseña».
  if (!loading && session && !adentro) return <Navigate to="/" replace />
  return CANAL === 'boton' ? <RecuperarPorWhatsapp /> : <RecuperarConCodigo />
}

function RecuperarConCodigo() {
  const navigate = useNavigate()
  const location = useLocation()
  const inicial = (location.state as { celular?: string } | null)?.celular ?? ''
  const [celular, setCelular] = useState(() => (inicial ? formatearMientrasEscribe(inicial) : ''))
  const [estado, setEstado] = useState<Estado>('base')
  const [fallo, setFallo] = useState<string | null>(null)

  const e164 = normalizarCelularAR(celular)

  async function mandar() {
    if (!e164) return
    setEstado('mandando')
    const r = await empezarConfirmacion({ motivo: 'recuperar', celular: e164 })
    if (r.ok) {
      navigate(TEXTOS_CANAL.ruta)
      return
    }
    setFallo(r.error.tipo === 'otro' ? r.error.mensaje : null)
    setEstado(r.error.tipo === 'sin-cuenta' || r.error.tipo === 'sin-senal' ? r.error.tipo : 'error')
  }

  const principal = {
    base: { texto: TEXTOS_CANAL.pedir, icono: 'Celular' as const, accion: mandar },
    mandando: { texto: TEXTOS_CANAL.pidiendo, icono: 'Celular' as const, accion: () => {} },
    'sin-cuenta': {
      texto: 'Crear la cuenta con este número',
      icono: 'Celular' as const,
      accion: () => navigate('/registro', { state: { celular: e164 } }),
    },
    'sin-senal': { texto: 'Probar de nuevo', icono: 'Reintentar' as const, accion: mandar },
    error: { texto: 'Probar de nuevo', icono: 'Reintentar' as const, accion: mandar },
  }[estado]

  return (
    <AccesoLayout
      tituloCelu="Tu contraseña."
      encabezado={{
        titulo: 'Elegí tu contraseña',
        bajada: 'Te mandamos un código para confirmar que el celular es tuyo, y elegís una contraseña nueva.',
      }}
    >
      <form
        className="contents"
        onSubmit={(ev) => {
          ev.preventDefault()
          void principal.accion()
        }}
      >
        <CampoCelular
          etiqueta="Tu celular, el que tiene WhatsApp"
          valor={celular}
          onCambio={(v) => {
            setCelular(v)
            if (estado !== 'mandando') setEstado('base')
          }}
          invalido={estado === 'sin-cuenta'}
          autoFocus={!celular}
          falta={estado === 'base' && celular && !e164 ? (queFaltaCelular(celular) ?? undefined) : undefined}
        />
        {estado === 'sin-cuenta' || estado === 'sin-senal' ? (
          <TarjetaWhatsApp tipo={estado} />
        ) : estado === 'error' ? (
          <TarjetaWhatsApp tipo="error" pie={fallo ?? TEXTOS_CANAL.noSalio} />
        ) : (
          <TarjetaWhatsApp />
        )}
        <BotonPrincipal type="submit" icono={principal.icono} cargando={estado === 'mandando'} disabled={!e164 || estado === 'mandando'}>
          {principal.texto}
        </BotonPrincipal>
      </form>
      <Preguntas
        filas={[
          {
            texto: '¿Te acordaste?',
            boton: (
              <BotonChico type="button" onClick={() => navigate('/login', { state: { celular: e164 ?? undefined } })}>
                Entrá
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
      {estado === 'sin-cuenta' && e164 && (
        <p className="sr-only" role="status">
          {formatearCelularAR(e164)} no tiene cuenta.
        </p>
      )}
    </AccesoLayout>
  )
}
