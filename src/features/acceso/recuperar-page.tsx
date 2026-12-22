import { useState } from 'react'
import { Navigate, useLocation, useNavigate } from 'react-router-dom'
import { BotonChico, BotonPrincipal } from '@/components/tropero/boton'
import { useAuth } from '@/features/auth/auth-context'
import { formatearCelularAR, formatearMientrasEscribe, normalizarCelularAR, queFaltaCelular } from '@/lib/telefono'
import { AccesoLayout, Preguntas, TarjetaWhatsApp } from './acceso-layout'
import { CampoCelular } from './campo-celular'
import { marcarEnviado, pedirCodigo } from './envio'

type Estado = 'base' | 'mandando' | 'sin-cuenta' | 'sin-senal' | 'error'

/**
 * Me olvidé la contraseña (o la cuenta es de antes y nunca tuvo una): un código
 * confirma que el celular es suyo y después elige la contraseña nueva.
 */
export function RecuperarPage() {
  const { session, loading } = useAuth()
  const navigate = useNavigate()
  const location = useLocation()
  const inicial = (location.state as { celular?: string } | null)?.celular ?? ''
  const [celular, setCelular] = useState(() => (inicial ? formatearMientrasEscribe(inicial) : ''))
  const [estado, setEstado] = useState<Estado>('base')
  const [fallo, setFallo] = useState<string | null>(null)

  if (!loading && session) return <Navigate to="/" replace />

  const e164 = normalizarCelularAR(celular)

  async function mandar() {
    if (!e164) return
    setEstado('mandando')
    const r = await pedirCodigo(e164)
    if (r.ok || r.error.tipo === 'esperar') {
      marcarEnviado(e164, {
        alta: false,
        recuperar: true,
        esperaSegundos: r.ok ? undefined : r.error.tipo === 'esperar' ? r.error.segundos : undefined,
      })
      navigate('/login/codigo')
      return
    }
    setFallo(r.error.tipo === 'otro' ? r.error.mensaje : null)
    setEstado(r.error.tipo === 'otro' ? 'error' : r.error.tipo)
  }

  const principal = {
    base: { texto: 'Recibir el código', icono: 'Celular' as const, accion: mandar },
    mandando: { texto: 'Enviando el código…', icono: 'Celular' as const, accion: () => {} },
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
          <TarjetaWhatsApp tipo="error" pie={fallo ?? 'No pudimos mandar el código. Probá de nuevo en un rato.'} />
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
