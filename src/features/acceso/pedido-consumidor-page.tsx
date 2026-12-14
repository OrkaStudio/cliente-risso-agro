import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { BotonChico, BotonPrincipal } from '@/components/tropero/boton'
import { CampoTexto } from '@/components/tropero/campo-texto'
import { normalizarCelularAR, queFaltaCelular } from '@/lib/telefono'
import { AccesoLayout, Legales, Preguntas } from './acceso-layout'
import { CampoCelular } from './campo-celular'
import { mandarPedidoConsumidor, TEXTOS_PEDIDO, type TipoPedido } from './pedido-consumidor'

/**
 * Botón de arrepentimiento y botón de baja (COB-12, TRO-105; Disposición 954/2025):
 * se usan sin registrarse ni entrar. Con el celular de la cuenta alcanza. El número de
 * trámite sale en el momento, en pantalla; el equipo confirma por WhatsApp que el pedido
 * es del dueño y lo procesa.
 */
export function PedidoConsumidorPage({ tipo }: { tipo: TipoPedido }) {
  const navigate = useNavigate()
  const t = TEXTOS_PEDIDO[tipo]
  const [celular, setCelular] = useState('')
  const [nombre, setNombre] = useState('')
  const [detalle, setDetalle] = useState('')
  const [mandando, setMandando] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [tramite, setTramite] = useState<number | null>(null)
  const e164 = normalizarCelularAR(celular)

  async function mandar() {
    if (!e164 || mandando) return
    setMandando(true)
    setError(null)
    const r = await mandarPedidoConsumidor({ tipo, celular: e164, nombre, detalle })
    setMandando(false)
    if ('tramite' in r) setTramite(r.tramite)
    else setError(r.error)
  }

  const otro: TipoPedido = tipo === 'baja' ? 'arrepentimiento' : 'baja'

  if (tramite !== null) {
    return (
      <AccesoLayout tituloCelu={t.listo} encabezado={{ titulo: t.listo, bajada: `Tu número de trámite es ${tramite}.` }} pie={<Legales />}>
        <div role="status" className="flex flex-col gap-2 rounded-[18px] bg-superficie px-[18px] py-4 text-[15px] text-texto">
          <p className="text-[13px] font-semibold text-texto-suave">Número de trámite</p>
          <p className="text-[32px] font-bold tracking-tight">{tramite}</p>
          <p>
            Guardalo. Te escribimos por WhatsApp al celular que pusiste para confirmar que sos el dueño de la cuenta y
            hacerlo. Si no te llega nada en un día hábil, escribinos a francisco@troppero.com con este número.
          </p>
        </div>
        <Preguntas filas={[{ texto: '¿Querés volver?', boton: <BotonChico type="button" onClick={() => navigate('/login')}>Entrar</BotonChico> }]} />
      </AccesoLayout>
    )
  }

  return (
    <AccesoLayout tituloCelu={t.titulo} encabezado={{ titulo: t.titulo, bajada: t.bajada }} pie={<Legales />}>
      <form
        className="contents"
        onSubmit={(ev) => {
          ev.preventDefault()
          void mandar()
        }}
      >
        <CampoCelular
          etiqueta="El celular de tu cuenta"
          valor={celular}
          onCambio={(v) => {
            setCelular(v)
            setError(null)
          }}
          autoFocus
          falta={celular && !e164 ? (queFaltaCelular(celular) ?? undefined) : undefined}
          ayuda="Te escribimos a este número para confirmar el pedido."
        />
        <CampoTexto etiqueta="Tu nombre (si querés)" value={nombre} maxLength={80} autoComplete="name" onChange={(e) => setNombre(e.target.value)} />
        <CampoTexto
          etiqueta="Algo que quieras contarnos (si querés)"
          value={detalle}
          maxLength={500}
          onChange={(e) => setDetalle(e.target.value)}
        />
        {error && (
          <p role="alert" className="text-[14px] text-estado-problema-texto">
            {error}
          </p>
        )}
        <BotonPrincipal type="submit" icono="Siguiente" cargando={mandando} disabled={!e164 || mandando}>
          {mandando ? 'Mandando…' : t.boton}
        </BotonPrincipal>
      </form>
      <Preguntas
        filas={[
          {
            texto: otro === 'baja' ? '¿Querés dar de baja?' : '¿Contrataste hace poco?',
            boton: (
              <BotonChico type="button" onClick={() => navigate(otro === 'baja' ? '/baja-de-servicio' : '/arrepentimiento')}>
                {otro === 'baja' ? 'Pedir la baja' : 'Arrepentirme'}
              </BotonChico>
            ),
          },
        ]}
      />
    </AccesoLayout>
  )
}
