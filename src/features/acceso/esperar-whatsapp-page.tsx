import { useEffect, useState } from 'react'
import { Navigate, useNavigate } from 'react-router-dom'
import { LogoWhatsapp } from '@/components/tropero/audio-whatsapp'
import { BotonChico, BotonPrincipal } from '@/components/tropero/boton'
import { useAuth } from '@/features/auth/auth-context'
import { cn } from '@/lib/utils'
import { AccesoLayout, TarjetaWhatsApp } from './acceso-layout'
import { ConTuCelular } from './con-tu-celular'
import { estadoDelPedido, pedirConfirmacion, type EstadoPedido } from './confirmar'
import { borrarEnvio, guardarEnvio, leerEnvio, type Envio } from './envio'
import { relojMinutos, segundosParaReenviar, WHATSAPP_TROPERO } from './reglas'

/**
 * A2 con botón · Esperando el toque en WhatsApp. Esta pantalla sólo mira: aunque la persona toque el botón, acá no
 * se entra solo. La contraseña se elige con el botón que llega al mismo WhatsApp; si no, quien escribió el número de
 * otro entraría con el toque del dueño.
 */
export function EsperarWhatsappPage() {
  const { session, loading } = useAuth()
  const [envio, setEnvio] = useState<Envio | null>(leerEnvio)
  // Eligió la contraseña en este mismo celular: ya está adentro.
  if (!loading && session) return <Navigate to="/" replace />
  if (!envio?.pedido) return <Navigate to="/login" replace />
  return <Esperar key={envio.pedido} envio={envio} onEnvio={(e) => (guardarEnvio(e), setEnvio(e))} />
}

const CADA_MS = 3000

function Esperar({ envio, onEnvio }: { envio: Envio; onEnvio: (e: Envio) => void }) {
  const navigate = useNavigate()
  const [estado, setEstado] = useState<EstadoPedido>('esperando')
  const [ahora, setAhora] = useState(() => Date.now())
  const [reenviando, setReenviando] = useState(false)
  const [fallo, setFallo] = useState<string | null>(null)
  const pedido = envio.pedido!
  const boton = envio.boton ?? 'Sí, soy yo'
  const terminado = estado === 'listo' || estado === 'rechazado' || estado === 'vencido'

  useEffect(() => {
    const t = window.setInterval(() => setAhora(Date.now()), 1000)
    return () => window.clearInterval(t)
  }, [])

  // Pregunta cada 3 segundos mientras se ve; al volver de WhatsApp, enseguida.
  useEffect(() => {
    if (terminado) return
    let vivo = true
    const preguntar = () => {
      if (document.visibilityState !== 'visible') return
      void estadoDelPedido(pedido).then((e) => {
        if (vivo && e) setEstado(e)
      })
    }
    preguntar()
    const t = window.setInterval(preguntar, CADA_MS)
    document.addEventListener('visibilitychange', preguntar)
    return () => {
      vivo = false
      window.clearInterval(t)
      document.removeEventListener('visibilitychange', preguntar)
    }
  }, [pedido, terminado])

  const faltan = segundosParaReenviar(envio.enviadoMs, ahora)

  async function mandarOtro() {
    if (!envio.datos) return navigate('/login')
    setReenviando(true)
    setFallo(null)
    const r = await pedirConfirmacion(envio.datos)
    setReenviando(false)
    if (r.ok) return onEnvio({ ...envio, pedido: r.id, boton: r.boton, enviadoMs: Date.now() })
    setFallo(
      r.error.tipo === 'sin-senal'
        ? 'Sin señal. Probá de nuevo cuando tengas conexión.'
        : r.error.tipo === 'esperar'
          ? `Recién te mandamos uno. Podés pedir otro en ${relojMinutos(r.error.segundos)}.`
          : r.error.tipo === 'otro'
            ? r.error.mensaje
            : 'No pudimos mandar el WhatsApp. Probá de nuevo en un rato.',
    )
  }

  function entrar() {
    borrarEnvio()
    navigate('/login', { replace: true, state: { celular: envio.celular } })
  }

  const textos: Record<EstadoPedido, { titulo: string; bajada: string }> = {
    esperando: { titulo: `Tocá «${boton}»`, bajada: 'Te acabamos de mandar un WhatsApp a este número.' },
    tocado: { titulo: 'Ahora, tu contraseña', bajada: 'En el mismo chat tocá «Elegir mi contraseña».' },
    listo: { titulo: 'Tu contraseña está lista', bajada: 'Entrá con este número y la contraseña que elegiste.' },
    rechazado: { titulo: 'Tocaste «No fui yo»', bajada: 'No hicimos nada. Si eras vos, pedilo de nuevo en una hora.' },
    vencido: { titulo: 'El mensaje venció', bajada: 'Valía 15 minutos. Te mandamos uno nuevo con un toque.' },
  }
  const t = textos[estado]

  return (
    <AccesoLayout tituloCelu={`${t.titulo}.`} encabezado={t}>
      <p className="sr-only" role="status">
        {t.titulo}. {t.bajada}
      </p>
      {(estado === 'esperando' || estado === 'listo') && <ConTuCelular celular={envio.celular} />}
      {(estado === 'esperando' || estado === 'tocado') && (
        <>
          <ol className="flex flex-col gap-3 rounded-[20px] border border-[#33261a]/10 bg-white/75 p-5">
            <Paso n={1} hecho={estado === 'tocado'} texto={`Abrí el mensaje de Troppero y tocá «${boton}».`} />
            <Paso n={2} texto="Te contestamos con un botón: tocá «Elegir mi contraseña»." />
          </ol>
          <BotonPrincipal type="button" icono="Celular" logo={<LogoWhatsapp className="size-6" />} onClick={() => window.open(`https://wa.me/${WHATSAPP_TROPERO}`, '_blank', 'noopener')}>
            Abrir WhatsApp
          </BotonPrincipal>
        </>
      )}
      {estado === 'listo' && (
        <BotonPrincipal type="button" icono="Siguiente" onClick={entrar}>
          Entrar
        </BotonPrincipal>
      )}
      {estado === 'rechazado' && (
        <BotonChico type="button" className="self-center" onClick={entrar}>
          Volver a Entrar
        </BotonChico>
      )}
      {fallo && <TarjetaWhatsApp tipo="error" pie={fallo} />}
      {estado === 'vencido' && (
        <BotonPrincipal type="button" icono="Reintentar" cargando={reenviando} disabled={reenviando} onClick={() => void mandarOtro()}>
          Mandame uno nuevo
        </BotonPrincipal>
      )}
      {(estado === 'esperando' || estado === 'tocado') && (
        <div className="flex flex-col items-center gap-2.5 border-t border-borde pt-[18px] text-[14.5px] text-texto-suave md:text-[15px]">
          <span>{estado === 'tocado' ? '¿No te llegó el botón?' : '¿No llegó? Fijate que el número esté bien.'}</span>
          <BotonChico type="button" className="w-full justify-center" disabled={faltan > 0 || reenviando} onClick={() => void mandarOtro()}>
            {faltan > 0 ? `Mandarlo de nuevo en ${relojMinutos(faltan)}` : 'Mandarlo de nuevo'}
          </BotonChico>
        </div>
      )}
    </AccesoLayout>
  )
}

function Paso({ n, texto, hecho = false }: { n: number; texto: string; hecho?: boolean }) {
  return (
    <li className="flex items-center gap-3">
      <span aria-hidden className={cn('grid size-8 shrink-0 place-items-center rounded-full text-[14px] font-bold', hecho ? 'bg-principal text-principal-texto' : 'bg-principal-suave text-principal')}>
        {hecho ? '✓' : n}
      </span>
      <span className={cn('text-[15.5px] leading-snug', hecho ? 'text-texto-suave' : 'font-semibold text-texto')}>{texto}</span>
    </li>
  )
}
