import { useEffect, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { useQueryClient } from '@tanstack/react-query'
import { Icono } from '@/components/tropero/icono'
import { Logo } from '@/components/tropero/logo'
import { PanelLateral } from '@/components/tropero/panel-lateral'
import { useAuth } from '@/features/auth/auth-context'
import { fechaLarga } from '@/features/configuracion/fecha-alta'
import { cn } from '@/lib/utils'
import { cancelarSuscripcion, suscribirme, useMiPlan, usePagos } from './api'
import { diasQueQuedan, estadoDelPago, finDeLaGracia, pesos } from './reglas'
import { PedirCopia } from './pedir-copia'

/**
 * La tarjeta de arriba del Plan, según el estado de la cuenta (COB-07, TRO-100; Lau, 14/12:
 * «mejorar la pantalla de plan para poner la pasarela de pago»). La misma en la compu y en el
 * celular (`celular`: más compacta). Sólo la ve el dueño: Configuración → Plan es suyo.
 *
 * Mientras no hay plan (cargando, sin red) o la cuenta es de antes del lanzamiento
 * (sin_fecha), dice lo de siempre: «Piloto, sin cargo».
 */
export function TarjetaPlan({ celular, desde, baja, whatsapp }: { celular: boolean; desde: string | null; baja: boolean; whatsapp: string | null }) {
  const { data: plan } = useMiPlan()
  const [verPagos, setVerPagos] = useState(false)
  const [cancelando, setCancelando] = useState(false)
  const confirmando = useConfirmandoPago(plan?.mp_estado ?? null)

  const estado = baja ? 'baja' : plan?.estado ?? 'sin_fecha'
  const precio = plan ? `${pesos(plan.precio)} por mes` : null
  const conDescuento = plan && plan.descuento_pct > 0 && plan.precio_lista ? pesos(plan.precio_lista) : null
  const suscripto = plan?.mp_estado === 'authorized'

  let etiqueta: { texto: string; tono: 'bien' | 'atencion' | 'problema' }
  let titulo: string
  let texto: React.ReactNode
  let pagar: string | null = null
  switch (estado) {
    case 'baja':
      etiqueta = { texto: 'Baja pedida', tono: 'problema' }
      titulo = 'Plan Troppero'
      texto = 'Pediste la baja: no se cobra nada más. Lo ves abajo, con la fecha.'
      break
    case 'prueba': {
      const dias = diasQueQuedan(plan?.prueba_hasta) ?? 0
      const fin = plan?.prueba_hasta ? fechaLarga(plan.prueba_hasta) : null
      etiqueta = { texto: 'Prueba gratis', tono: dias <= 7 ? 'atencion' : 'bien' }
      titulo = dias <= 0 ? 'Hoy termina tu prueba' : dias === 1 ? 'Te queda 1 día' : `Te quedan ${dias} días`
      texto = suscripto
        ? <>Ya te suscribiste. El primer cobro, de {precio}, es el {fin}.</>
        : <>Hasta el {fin} usás Troppero entero sin pagar. Después, {precio} por toda la cuenta, sin importar hectáreas ni personas.</>
      if (!suscripto) pagar = 'Suscribirme con Mercado Pago'
      break
    }
    case 'al_dia':
      etiqueta = { texto: 'Activo', tono: 'bien' }
      titulo = precio ?? 'Plan Troppero'
      texto = plan?.mp_estado === 'cancelled'
        ? <>Cancelaste la suscripción. Usás Troppero hasta el {plan.pagado_hasta ? fechaLarga(plan.pagado_hasta) : '—'}.</>
        : <>Próximo cobro: {plan?.pagado_hasta ? fechaLarga(plan.pagado_hasta) : '—'}, con Mercado Pago.</>
      if (plan?.mp_estado === 'cancelled') pagar = 'Volver a suscribirme'
      break
    case 'pago_pendiente': {
      const hasta = finDeLaGracia(plan?.pagado_hasta ?? plan?.prueba_hasta)
      etiqueta = { texto: 'No pudimos cobrar', tono: 'problema' }
      titulo = precio ?? 'Plan Troppero'
      texto = <>Mercado Pago lo vuelve a intentar. Si no se cobra antes del {hasta ? fechaLarga(hasta.toISOString()) : '—'}, la cuenta se pausa.</>
      pagar = 'Pagar con otra tarjeta'
      break
    }
    case 'pausada':
      etiqueta = { texto: 'Cuenta pausada', tono: 'problema' }
      titulo = 'La cuenta está pausada'
      texto = <>Tus datos están guardados. Para seguir cargando, suscribite: {precio} por toda la cuenta.</>
      pagar = 'Suscribirme con Mercado Pago'
      break
    case 'exenta':
      etiqueta = { texto: 'Activo', tono: 'bien' }
      titulo = 'Sin cargo'
      texto = desde ? `Usás Troppero desde el ${desde}.` : null
      break
    default:
      etiqueta = { texto: 'Activo', tono: 'bien' }
      titulo = 'Piloto, sin cargo'
      texto = desde ? `Usás Troppero desde el ${desde}.` : null
  }

  return (
    <section aria-label="Tu plan" className={cn('relative flex flex-wrap items-end justify-between overflow-hidden bg-principal text-principal-texto', celular ? 'gap-4 rounded-[20px] p-5' : 'gap-6 rounded-[24px] p-8')}>
      <Logo soloIsotipo tono="hueso" alto={celular ? 150 : 220} className="pointer-events-none absolute -top-6 -right-8 opacity-[0.12]" />
      <div className="relative min-w-0 max-w-[560px]">
        <Etiqueta {...etiqueta} />
        <p className={cn('text-principal-texto/80', celular ? 'mt-3 text-[13.5px]' : 'mt-4 text-[15px]')}>Tu plan</p>
        <p className={celular ? 't-seccion' : 't-pagina'}>{titulo}</p>
        {conDescuento && estado !== 'baja' && (
          <p className={cn('text-principal-texto/80', celular ? 'mt-1 text-[13px]' : 'mt-1.5 text-[14.5px]')}>
            Precio de fundador: <s>{conDescuento}</s> {pesos(plan?.precio)}
          </p>
        )}
        {texto && <p className={cn('text-principal-texto/90', celular ? 'mt-1.5 text-[13.5px]' : 'mt-3 text-[15.5px]')}>{texto}</p>}
        {confirmando && <p role="status" className={cn('font-bold', celular ? 'mt-2 text-[13.5px]' : 'mt-3 text-[15px]')}>Estamos confirmando tu pago con Mercado Pago…</p>}
      </div>
      <div className="relative flex flex-wrap items-center gap-2.5">
        {pagar && !confirmando && <Pagar texto={pagar} celular={celular} emailConocido={plan?.payer_email ?? null} />}
        {estado === 'pausada' && <PedirCopia seccion="Configuración, el plan" className={celular ? 'h-10 px-4 text-[14px]' : 'h-12 px-5 text-[15.5px]'} />}
        {(suscripto || plan?.mp_estado === 'cancelled') && (
          <button type="button" onClick={() => setVerPagos(true)} className={cn('inline-flex items-center rounded-full border-[1.5px] border-principal-texto/40 font-bold hover:border-principal-texto', celular ? 'h-10 px-4 text-[14px]' : 'h-12 px-5 text-[15.5px]')}>
            Ver mis pagos
          </button>
        )}
        {(suscripto || plan?.mp_estado === 'pending') && estado !== 'baja' && (
          <button type="button" onClick={() => setCancelando(true)} className={cn('inline-flex items-center px-2 font-semibold text-principal-texto/85 underline decoration-principal-texto/40 underline-offset-4 hover:text-principal-texto', celular ? 'h-10 text-[13.5px]' : 'h-12 text-[14.5px]')}>
            Cancelar la suscripción
          </button>
        )}
        {whatsapp && (
          <a href={whatsapp} target="_blank" rel="noreferrer" className={cn('inline-flex items-center gap-2 rounded-full bg-acento font-bold text-acento-texto hover:bg-trigo-300', celular ? 'h-10 px-4 text-[14px]' : 'h-12 px-5 text-[15.5px]')}>
            <Icono nombre="Celular" tamano={16} />
            Hablar con nosotros
          </a>
        )}
      </div>
      <TusPagos abierto={verPagos} onCerrar={() => setVerPagos(false)} />
      <CancelarSuscripcion abierto={cancelando} onCerrar={() => setCancelando(false)} hasta={plan?.pagado_hasta ?? plan?.prueba_hasta ?? null} enPrueba={estado === 'prueba'} />
    </section>
  )
}

function Etiqueta({ texto, tono }: { texto: string; tono: 'bien' | 'atencion' | 'problema' }) {
  const punto = { bien: 'bg-estado-bien', atencion: 'bg-estado-atencion', problema: 'bg-estado-problema' }[tono]
  const color = { bien: 'text-estado-bien-texto', atencion: 'text-estado-atencion-texto', problema: 'text-estado-problema-texto' }[tono]
  return (
    <span className={cn('inline-flex items-center gap-2 rounded-full bg-superficie px-3 py-1 text-[13.5px] font-bold', color)}>
      <span className={cn('size-2 rounded-full', punto)} />
      {texto}
    </span>
  )
}

/** Ir a Mercado Pago. Si no hay mail (se entra con el celular), se pide acá. */
function Pagar({ texto, celular, emailConocido }: { texto: string; celular: boolean; emailConocido: string | null }) {
  const { user } = useAuth()
  const [pidiendoMail, setPidiendoMail] = useState(false)
  const [email, setEmail] = useState(emailConocido ?? user?.email ?? '')
  const [yendo, setYendo] = useState(false)
  const [motivo, setMotivo] = useState<string | null>(null)

  const ir = async (conEmail?: string) => {
    setYendo(true)
    setMotivo(null)
    const r = await suscribirme(conEmail)
    if ('url' in r) {
      window.location.assign(r.url)
      return
    }
    setYendo(false)
    if (r.falta === 'email') setPidiendoMail(true)
    else setMotivo(r.error)
  }

  const clase = cn('inline-flex items-center rounded-full bg-superficie font-bold text-principal hover:bg-superficie/90 disabled:opacity-70', celular ? 'h-10 px-4 text-[14px]' : 'h-12 px-5 text-[15.5px]')
  if (pidiendoMail)
    return (
      <form
        className="flex w-full flex-col gap-2 sm:w-auto"
        onSubmit={(e) => {
          e.preventDefault()
          void ir(email.trim())
        }}
      >
        <label className="text-[13.5px] font-semibold text-principal-texto/90" htmlFor="mail-mp">Tu mail, para Mercado Pago</label>
        <div className="flex gap-2">
          <input id="mail-mp" type="email" required autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} className="h-11 min-w-0 flex-1 rounded-full bg-superficie px-4 text-[15px] text-texto outline-none" />
          <button type="submit" disabled={yendo} className={clase}>{yendo ? 'Abriendo…' : 'Seguir'}</button>
        </div>
        {motivo && <p role="alert" className="text-[13.5px] font-semibold">{motivo}</p>}
      </form>
    )
  return (
    <div className="flex flex-col items-start gap-1.5">
      <button type="button" disabled={yendo} onClick={() => void ir(emailConocido ?? user?.email ?? undefined)} className={clase}>
        {yendo ? 'Abriendo Mercado Pago…' : texto}
      </button>
      {motivo && <p role="alert" className="text-[13.5px] font-semibold">{motivo}</p>}
    </div>
  )
}

/**
 * Volvió de Mercado Pago (`?volvio=1`): el aviso de Mercado Pago puede tardar unos segundos.
 * Mientras tanto se dice y se vuelve a preguntar cada 5 s, hasta 2 minutos.
 */
function useConfirmandoPago(mpEstado: string | null): boolean {
  const [params, setParams] = useSearchParams()
  const qc = useQueryClient()
  const volvio = params.get('volvio') === '1'
  const [inicio] = useState(() => Date.now())
  const listo = mpEstado === 'authorized'
  useEffect(() => {
    if (!volvio) return
    if (listo || Date.now() - inicio > 120_000) {
      const p = new URLSearchParams(params)
      p.delete('volvio')
      setParams(p, { replace: true })
      return
    }
    const t = setTimeout(() => {
      void qc.invalidateQueries({ queryKey: ['mi-plan'] })
      void qc.invalidateQueries({ queryKey: ['estado-cuenta'] })
    }, 5000)
    return () => clearTimeout(t)
  }, [volvio, listo, inicio, params, setParams, qc, mpEstado])
  return volvio && !listo
}

function TusPagos({ abierto, onCerrar }: { abierto: boolean; onCerrar: () => void }) {
  const { data: pagos, isLoading } = usePagos(abierto)
  return (
    <PanelLateral abierto={abierto} onCerrar={onCerrar} titulo="Tus pagos" bajada="Cada cobro de la suscripción, con Mercado Pago.">
      {isLoading ? (
        <p className="text-[15px] text-texto-suave">Cargando…</p>
      ) : !pagos?.length ? (
        <p className="text-[15px] text-texto-suave">Todavía no hay cobros.</p>
      ) : (
        <ul className="flex flex-col divide-y divide-borde">
          {pagos.map((p) => {
            const e = estadoDelPago(p.estado)
            const color = { bien: 'text-estado-bien-texto', problema: 'text-estado-problema-texto', neutro: 'text-texto-suave' }[e.tono]
            return (
              <li key={p.id} className="flex items-center justify-between gap-4 py-3">
                <span className="text-[15px] text-texto">{fechaLarga(p.fecha ?? p.created_at)}</span>
                <span className="text-right">
                  <span className="t-cifra block text-texto">{pesos(p.monto)}</span>
                  <span className={cn('block text-[13px] font-semibold', color)}>{e.texto}</span>
                </span>
              </li>
            )
          })}
        </ul>
      )}
    </PanelLateral>
  )
}

/** Cancelar: qué pasa, y la confirmación (COB-08). Sin costo; sigue andando lo que ya está pago. */
function CancelarSuscripcion({ abierto, onCerrar, hasta, enPrueba }: { abierto: boolean; onCerrar: () => void; hasta: string | null; enPrueba: boolean }) {
  const qc = useQueryClient()
  const [yendo, setYendo] = useState(false)
  const [motivo, setMotivo] = useState<string | null>(null)
  const fecha = hasta ? fechaLarga(hasta) : null
  const cancelar = async () => {
    setYendo(true)
    setMotivo(null)
    const r = await cancelarSuscripcion()
    setYendo(false)
    if ('error' in r) return setMotivo(r.error)
    await qc.invalidateQueries({ queryKey: ['mi-plan'] })
    await qc.invalidateQueries({ queryKey: ['estado-cuenta'] })
    onCerrar()
  }
  return (
    <PanelLateral
      abierto={abierto}
      onCerrar={onCerrar}
      chico
      titulo="¿Cancelás la suscripción?"
      bajada="No se cobra nada más y no tiene costo."
      pie={
        <button type="button" disabled={yendo} onClick={() => void cancelar()} className="inline-flex h-12 w-full items-center justify-center rounded-full bg-principal px-5 text-[15.5px] font-bold text-principal-texto disabled:opacity-70">
          {yendo ? 'Cancelando…' : 'Sí, cancelar la suscripción'}
        </button>
      }
    >
      <ul className="flex flex-col gap-2 text-[15px] text-texto">
        <li>{enPrueba ? `Seguís con la prueba gratis${fecha ? ` hasta el ${fecha}` : ''}.` : `Seguís usando Troppero${fecha ? ` hasta el ${fecha}` : ''}, lo que ya pagaste.`}</li>
        <li>Después la cuenta se pausa: tus datos quedan guardados y te podés volver a suscribir cuando quieras.</li>
      </ul>
      {motivo && <p role="alert" className="mt-3 text-[14px] font-semibold text-estado-problema-texto">{motivo}</p>}
    </PanelLateral>
  )
}
