/**
 * Plan (TASK-083; maquetas aprobadas por Lau el 22/12). Una pantalla por momento, cada una con
 * un propósito (ver momento.ts). Vive en Configuración → Plan; sólo la ve el dueño. En el celular
 * va todo en una columna y el botón de pagar toma el lugar de la barra; en la compu, en dos.
 */
import { useEffect, useState } from 'react'
import { useLocation, useNavigate, useSearchParams } from 'react-router-dom'
import { Laptop, Smartphone } from 'lucide-react'
import { ConTrazo } from '@/components/tropero/aviso-partes'
import { BotonPrincipal } from '@/components/tropero/boton'
import { BajaPedida } from '@/features/configuracion/baja'
import { SeguisConTroppero } from './sigue'
import { useEmpresa } from '@/features/empresa/use-empresa'
import { cn } from '@/lib/utils'
import { useMiPlan, useSinSubir, usePagos, useUltimaTransferencia } from '../api'
import { pesos, textoSinSubirPausada } from '../reglas'
import { OfertaDelAnio, PlanActivo, RenovarElAnio } from './activo-celu'
import { Confeti } from './confeti'
import { ComprobanteEnRevision, Credencial } from './dibujo-estado'
import { CaminoCortado } from './dibujo-rechazo'
import { EsperaPago } from './espera-viva'
import { Estaciones, Tilde, type Estacion } from './estaciones'
import { Gestion } from './gestion'
import { IncluyeCelu, IncluyeCompu } from './incluye-celu'
import { recorrido } from './recorrido'
import { ahorroAlPasarAlAnio, bajadaFundador, cuantoFalta, diasHasta, dolares, fecha, momentoDelPlan, numeros, PARA_PAGAR, primerCobro, type EstadoDeCuenta, type MiPlan, type Momento } from './momento'
import {
  Aurora, BotonBlanco, CAJA, CajaPago, Confianza, FilaPlan,
  SUAVE, TarjetaFundador, TerminaLaPrueba, TuLugar, PANEL, RELIEVE } from './piezas'
import { AlVolver } from './al-volver'
import { BannerEstado } from './estado-cuenta'
import { Cruce, Cuenta } from './cambio'
import { LoQueTenes, SeCierra } from './lo-que-tenes'
import { QuePaso, type Caso } from './que-paso'
import { rechazoAbierto } from './franja-regla'
import { Rechazo } from './hoja-rechazo'
import { conQuePaga } from './tarjeta'
import { useEscribinos } from './use-escribinos'
import { usePago } from './use-pago'
import { useAlVencer, useRevision, useVolverDePagar } from './volver-de-pagar'

/**
 * El que está al día (Lau, 29/12): su plan, el ahorro del año y lo que incluye, con lo suyo. En la compu,
 * el plan a la izquierda y lo que incluye al lado; el ahorro completa la columna más corta.
 */
function AlDia({ compu, pago, oferta, abajo }: { compu: boolean; pago: { tarjeta: React.ReactNode; fundador: boolean }; /** Lo que se le ofrece: pasarse al año o renovarlo. */ oferta?: React.ReactNode; abajo: React.ReactNode }) {
  if (!compu)
    return (
      <>
        {pago.tarjeta}
        {oferta}
        <div className={cn(CAJA, 'divide-y divide-borde/70 overflow-hidden rounded-[24px]')}>
          <IncluyeCelu />
          {abajo}
        </div>
      </>
    )
  return (
    <>
      <div className="grid items-stretch gap-5 min-[1260px]:grid-cols-[minmax(0,5fr)_minmax(0,7fr)]">
        <div className="min-w-0">{pago.tarjeta}</div>
        <div className="flex min-w-0 flex-col gap-5">
          <IncluyeCompu className="flex-1" />
          {pago.fundador && oferta}
        </div>
      </div>
      {/* Sin los cien fundadores la tarjeta es más baja: la oferta va abajo, o el mapa se estiraba (Lau, 29/12). */}
      {!pago.fundador && oferta}
      {abajo}
    </>
  )
}

/** La fecha está en la tarjeta, con la barra o con el reloj: el cartel no la repite. */
const CORTO: Partial<Record<Momento, string>> = { suscripto: 'Prueba gratis', al_dia_mes: 'Plan mensual', al_dia_anio: 'Plan anual', ultimos_dias: 'Elegí un plan y seguís igual' }

export function PantallaPlan({ compu = false }: { compu?: boolean }) {
  const { data: membresia } = useEmpresa()
  const { data: plan, isLoading, isFetching, error, refetch } = useMiPlan()
  const [params, setParams] = useSearchParams()
  const vuelta = useVolverDePagar(plan)
  const revision = useRevision(plan)
  useAlVencer(plan)
  const sinSubir = textoSinSubirPausada(useSinSubir())
  // Tocó una sección con candado: el banner dice qué abre al pagar.
  const llega = useLocation().state as { cerrada?: string; cancelado?: boolean; anulada?: boolean } | null
  const navigate = useNavigate()
  // «Seguís con Troppero» se ve una vez: si se va y vuelve, encuentra su plan (Lau, 31/12). Por eso se
  // saca del historial apenas aparece.
  const [anulada, setAnulada] = useState(!!llega?.anulada)
  if (llega?.anulada && !anulada) setAnulada(true)
  useEffect(() => {
    if (llega?.anulada) navigate('?tab=plan', { replace: true })
  }, [llega?.anulada, navigate])
  const ultimo = usePagos(!!plan).data?.[0]
  const empresa = membresia?.empresa?.nombre ?? 'Tu campo'
  const { data: transferencia } = useUltimaTransferencia()

  if (isLoading) return <p className={cn(CAJA, SUAVE, 'p-4')}>Buscando tu plan…</p>
  if (error || !plan)
    return (
      <SinPlan compu={compu} probar={() => void refetch()} probando={isFetching} />
    )

  const momento = momentoDelPlan(plan)
  if (vuelta.pago || revision.aprobada) return <ListoPagado compu={compu} plan={plan} eraFundador={vuelta.pago ? vuelta.eraFundador : revision.eraFundador} onCerrar={() => (revision.cerrar(), vuelta.pago && vuelta.cerrar())} hoy={compu ? '/' : '/campo'} />

  // Dejó la tarjeta en la prueba. Si el cobro sale hoy mismo, lo dice el cartel y se espera el pago.
  if (vuelta.tarjeta && vuelta.tarjetaNueva && momento === 'suscripto' && diasHasta(plan.prueba_hasta!) > 0) return <ListoPagado reserva compu={compu} plan={plan} onCerrar={vuelta.cerrar} hoy={compu ? '/' : '/campo'} />

  const quierePagar = params.get('pagar') === '1' && (momento === 'al_dia_mes' || momento === 'por_vencer')
  // Con `push`: «Volver» del encabezado y el gesto del teléfono lo traen de nuevo a esta pantalla.
  const irAPagar = () => setParams({ tab: 'plan', pagar: '1' })
  const cancelado = () => navigate('?tab=plan', { replace: true, state: { cancelado: true } })
  const termina = plan.pagado_hasta ?? plan.prueba_hasta
  // Lo que acaba de pasar va en el mismo cartel del estado: dos seguidos se leían raro (Lau, 28/12).
  const aviso: EstadoDeCuenta | null = vuelta.tarjeta
      ? { tono: 'bien', dibujo: 'anda', titulo: !vuelta.tarjetaNueva ? 'Tarjeta actualizada' : plan.pagado_hasta ? 'Plan reactivado' : 'Ya tenés tu plan', texto: diasHasta(termina!) === 0 ? 'Mercado Pago te cobra en un rato' : `El próximo pago es el ${fecha.diaMes(termina!)}` }
      : llega?.cancelado && plan.mp_estado !== 'authorized'
        ? { tono: 'bien', dibujo: 'anda', titulo: 'Plan cancelado', texto: momento === 'pausada' ? 'No se te cobra más. Tu cuenta quedó en pausa' : `No se te cobra más. Seguís hasta el ${fecha.diaMes(termina!)}` }
        : null
  // Volvió de Mercado Pago y todavía no confirmó: sin botón de pagar a la vista no paga dos veces.
  if (vuelta.confirmando || vuelta.tarda)
    return <Confirmando plan={plan} tarda={vuelta.tarda} tarjeta={vuelta.soloTarjeta} onCerrar={vuelta.cerrar} />

  // El cartel de la transferencia dice lo mismo y más: dos avisos seguidos se tapaban.
  const rechazo = !aviso && rechazoAbierto(plan, transferencia)
  const rechazada = ultimo?.estado === 'rejected' || ultimo?.estado === 'recycling'
  const corto: Partial<Record<Momento, string>> = {
    ...CORTO,
    no_salio: 'Pagá y no se corta',
    vencido: 'Pagá y no se corta',
    en_revision: 'Seguís usando todo',
    dejo_de_pagar: plan.pagado_hasta ? `Hasta el ${fecha.diaMes(plan.pagado_hasta)}` : undefined,
    por_vencer: plan.pagado_hasta ? `Renová antes del ${fecha.diaMes(plan.pagado_hasta)}` : 'Plan anual',
  }
  return (
    <div className="flex flex-col gap-3 md:gap-5">
      {!rechazo && <BannerEstado corto={corto[momento]} titulo={EN_RIESGO.includes(momento) ? 'Tu cuenta sigue activa' : undefined} plan={plan} cerrada={llega?.cerrada} aviso={aviso} />}
      {momento === 'pausada' && sinSubir && <p className="rounded-[18px] bg-estado-atencion-suave px-4 py-3 text-[14.5px] leading-snug text-texto">{sinSubir}</p>}
      {anulada && momento !== 'baja' ? (
        <SeguisConTroppero plan={plan} momento={momento} inicio={compu ? '/' : '/campo'} verPlan={() => setAnulada(false)} />
      ) : (
        <>
      <Rechazo plan={plan} />
      {(PARA_PAGAR.includes(momento) && momento !== 'por_vencer') || quierePagar ? (
        <Pagar key={momento} onCancelado={cancelado} plan={plan} momento={momento} empresa={empresa} compu={compu} rechazada={rechazada} />
      ) : (
        <Estado plan={plan} momento={momento} irAPagar={irAPagar} onCancelado={cancelado} compu={compu} />
      )}
        </>
      )}
    </div>
  )
}

/** Si no paga, se pausa. */
const EN_RIESGO: Momento[] = ['no_salio', 'vencido', 'dejo_de_pagar']

/** Una sola cosa en la pantalla, al medio: la espera de un pago (Lau, 30/12: «muy enfocada en solo eso»). */
function Foco({ etiqueta, llena = false, conEstado = false, children }: { etiqueta: string; /** Arriba va el cartel del estado. */ conEstado?: boolean; /** No hay nada más en la pantalla: la ocupa toda, con lo suyo al medio (Lau, 30/12). */ llena?: boolean; children: React.ReactNode }) {
  return (
    <section role="status" aria-label={etiqueta} className={cn('relative isolate mx-auto flex w-full flex-col items-center overflow-hidden rounded-[24px] bg-[#f3d9c2] px-4 py-8 text-center text-[#2a140a] md:px-10 md:py-10', !llena ? 'max-w-[640px]' : conEstado ? 'min-h-[calc(100dvh-332px)] justify-center md:min-h-[max(540px,calc(100dvh-300px))]' : 'min-h-[calc(100dvh-262px)] justify-center md:min-h-[max(560px,calc(100dvh-236px))]')}>
      <Aurora />
      {children}
    </section>
  )
}

/** Volvió de Mercado Pago: que espere tranquilo y no pague dos veces. Al confirmarse pasa sola al «Listo». */
function Confirmando({ plan, tarda, tarjeta, onCerrar }: { plan: MiPlan; tarda: boolean; /** Sólo la dejó: hoy no pagó. */ tarjeta: boolean; onCerrar: () => void }) {
  // Cómo está su cuenta mientras espera: que no quede pensando que se corta (Lau, 31/12).
  const momento = momentoDelPlan(plan)
  const enPrueba = momento === 'prueba' || momento === 'ultimos_dias'
  const anda = (titulo: string, texto: string) => ({ aviso: { tono: 'bien', dibujo: 'anda', titulo, texto } as EstadoDeCuenta })
  const estado = enPrueba && plan.prueba_hasta
    ? anda('Tu prueba gratis sigue activa', `Hasta el ${fecha.cerca(plan.prueba_hasta)}`)
    : EN_RIESGO.includes(momento)
      ? anda('Tu cuenta sigue activa', 'Podés usar todo mientras tanto')
      : { corto: momento === 'pausada' ? 'Se abre apenas se confirme' : CORTO[momento] }
  return (
    <div className="flex flex-col gap-3 md:gap-5">
    <BannerEstado plan={plan} {...estado} />
    <Foco llena conEstado etiqueta={tarjeta ? 'Confirmando tu tarjeta' : 'Confirmando tu pago'}>
      <EsperaPago />
      <h2 className="titulo-display mt-7 max-w-[560px] text-[31px] !leading-[1.06] text-balance max-[375px]:text-[27px] md:mt-9 md:text-[46px]">{tarda ? 'Mercado Pago está tardando' : tarjeta ? 'Estamos confirmando tu tarjeta' : 'Estamos confirmando tu pago'}</h2>
      <p className="mt-3 max-w-[340px] text-[16.5px] leading-snug font-medium text-balance md:max-w-none md:text-[18px]">{tarjeta ? (tarda ? 'Si ya la pusiste, no hagas nada: se confirma sola.' : 'Puede tardar unos minutos. No la pongas de nuevo.') : tarda ? 'Si ya pagaste, no pagues de nuevo: tu plan se activa solo.' : 'Puede tardar unos minutos. No pagues de nuevo.'}</p>
      <Estaciones
        etiqueta="Qué está pasando"
        className={cn(PANEL, 'mt-7 w-full max-w-[560px] rounded-[20px] px-2 py-5')}
        pasos={[
          { tipo: 'hecho', titulo: 'Listo', texto: 'Volviste de Mercado Pago' },
          { tipo: 'revisando', titulo: 'Ahora', texto: tarjeta ? 'Confirmamos tu tarjeta' : 'Confirmamos tu pago' },
          { tipo: 'marca', titulo: 'Enseguida', texto: 'Queda activo tu plan' },
        ]}
      />
      <BotonBlanco className="mt-6 w-auto px-7" onClick={onCerrar}>{tarjeta ? (tarda ? 'No la puse, probar otra vez' : 'No llegué a ponerla') : tarda ? 'No pagué, probar otra vez' : 'No llegué a pagar'}</BotonBlanco>
    </Foco>
    </div>
  )
}

/** No se pudo traer el plan: qué pasó, que lo suyo está bien y cómo seguir. */
function SinPlan({ compu, probar, probando }: { compu: boolean; probar: () => void; probando: boolean }) {
  const escribinos = useEscribinos('No puedo ver mi plan en Configuración.')
  const sinSenal = !navigator.onLine
  const Equipo = compu ? Laptop : Smartphone
  return (
    <Foco llena etiqueta="No pudimos traer tu plan">
      <div className="w-full max-w-[380px]"><CaminoCortado desde={<Equipo className="size-8 text-[#8f3d14]" strokeWidth={1.700} />} desdeQue={compu ? 'Tu compu' : 'Tu celular'} /></div>
      <h2 className="titulo-display mt-6 max-w-[560px] text-[31px] !leading-[1.06] text-balance max-[375px]:text-[27px] md:text-[46px]">{sinSenal ? 'Te quedaste sin señal' : 'No pudimos traer tu plan'}</h2>
      <p className="mt-3 max-w-[340px] text-[16.500px] leading-snug font-medium text-balance md:max-w-none md:text-[18px]">{sinSenal ? 'Cuando vuelva, probá de nuevo' : 'Fijate si tenés buena señal y probá de nuevo'}</p>
      <p className={cn(PANEL, 'mt-6 flex items-center gap-3 rounded-[18px] px-5 py-3.5 text-left text-[15.500px] leading-snug font-semibold')}>
        <span aria-hidden className="grid size-9 shrink-0 place-items-center rounded-full bg-[linear-gradient(180deg,#5f9158,#44703f)] text-white"><Tilde className="size-5" /></span>
        Tu cuenta sigue igual y lo que cargaste está guardado
      </p>
      <div className="mt-6 flex w-full max-w-[460px] flex-col gap-2.5 md:flex-row">
        <BotonPrincipal icono="Reintentar" className={cn(RELIEVE, 'md:flex-[1.500]')} onClick={probar} disabled={probando}>{probando ? 'Probando…' : 'Probar de nuevo'}</BotonPrincipal>
        {escribinos && <BotonBlanco whatsapp className="h-14 md:flex-1" onClick={escribinos}>Escribinos</BotonBlanco>}
      </div>
    </Foco>
  )
}

/** Una cuenta que no paga: la credencial encendida y todo lo que usa. */
function SinCargo({ compu }: { compu: boolean }) {
  const { data: membresia } = useEmpresa()
  return (
    <section aria-label="Tu plan" className={cn('relative isolate flex flex-col items-center justify-center overflow-hidden rounded-[24px] bg-[#f3d9c2] px-5 py-8 text-center text-[#2a140a] md:px-7', compu && 'h-full')}>
      <Aurora />
      <Credencial empresa={membresia?.empresa?.nombre ?? 'Tu campo'} dice="Sin cargo" className="text-[12.500px] md:text-[14.500px]" />
      <h2 className="titulo-display mt-8 text-[32px] !leading-[1.04] text-balance max-[375px]:text-[28px] md:text-[38px]">Usás Troppero completo</h2>
      <p className="mt-2.5 text-[16.500px] leading-snug font-medium text-balance">Tu cuenta no paga nada</p>
      <div className={cn(PANEL, 'mt-6 w-full max-w-[380px] rounded-[20px] px-3 pt-4 pb-4')}>
        <p className="mb-3 text-[16px] font-bold">Tenés todo abierto</p>
        <SeCierra abierto />
      </div>
    </section>
  )
}

/** Mandó la transferencia y la mira una persona: cuánto, en qué está y cuánto tarda. Nada más. */
function EnRevision({ monto, enviada }: { monto: number | null; enviada: string | null }) {
  return (
    <Foco etiqueta="Tu pago en revisión">
      <h2 className="titulo-display text-[30px] !leading-[1.06] text-balance max-[375px]:text-[27px] md:text-[36px]">Estamos revisando tu pago</h2>
      <p className="mt-2 mb-6 text-[16.5px] leading-snug font-medium text-balance">Tardamos hasta 3 días hábiles</p>
      <ComprobanteEnRevision monto={monto} enviada={enviada} />
      <Estaciones
        etiqueta="En qué está tu transferencia"
        className={cn(PANEL, 'mt-6 w-full rounded-[20px] px-2 py-5')}
        pasos={[{ tipo: 'hecho', titulo: 'Recibido' }, { tipo: 'revisando', titulo: 'En revisión' }, { tipo: 'marca', titulo: 'Plan activo' }]}
      />
    </Foco>
  )
}

/** Su plan, con la fecha y lo que sigue: en Plan y apenas entra el pago. */
function PlanAlDia({ plan }: { plan: MiPlan }) {
  const momento = momentoDelPlan(plan)
  if (momento === 'al_dia_anio' || momento === 'por_vencer') {
    const hasta = plan.pagado_hasta!
    const camino = recorrido(hasta, 'anio')
    return (
      <PlanActivo
        plan={plan}
        periodo="anual"
        rotulo="Tu plan vence el"
        grande={fecha.larga(hasta)}
        camino={{ parte: camino.parte, desde: camino.empezo ? fecha.mesAnio(camino.inicio.toISOString()) : undefined, hasta: fecha.mesAnio(hasta) }}
        faltan={cuantoFalta(hasta)}
        // Por vencer ya se lo estamos diciendo acá.
        cobro={momento === 'por_vencer' ? { rotulo: 'No se renueva solo' } : { rotulo: 'No se renueva solo. Te avisamos antes por WhatsApp', con: 'whatsapp' }}
      />
    )
  }
  const primero = momento === 'suscripto'
  const cuando = (primero ? plan.prueba_hasta : plan.pagado_hasta)!
  // Desde 3 días antes el monto ya está fijado: es el mismo del aviso y del cobro.
  const monto = plan.proximo_monto ?? plan.mensual
  const camino = recorrido(cuando, primero ? 'prueba' : 'mes')
  const paga = conQuePaga(plan)
  return (
    <PlanActivo
      plan={plan}
      periodo="mensual"
      rotulo={`${primero ? 'Tu prueba termina' : 'Tu plan vence'} el ${fecha.diaSemana(cuando)}`}
      grande={fecha.diaMes(cuando)}
      camino={{ parte: camino.parte, desde: camino.empezo ? fecha.corto(camino.inicio.toISOString()) : undefined, hasta: fecha.corto(cuando) }}
      faltan={cuantoFalta(cuando)}
      cobro={{ rotulo: primero ? 'Ahí arranca tu plan' : 'Se renueva solo', monto: monto !== null ? pesos(monto) : `USD ${dolares(plan.mensual_usd)}`, con: 'mp', medio: paga ? `${paga.sale === 'saldo' ? 'De tu saldo' : `Con ${paga.nombre}`}${paga.final ? ` •• ${paga.final}` : ''}` : undefined }}
    />
  )
}

/** Los momentos en que no hay nada que decidir: qué pasa y qué sigue. */
function Estado({ plan, momento, irAPagar, onCancelado, compu }: { onCancelado: () => void; plan: MiPlan; momento: Momento; irAPagar: () => void; compu: boolean }) {
  const escribinos = useEscribinos()
  const { data: transferencia } = useUltimaTransferencia()
  const filas = (conCancelar: boolean) => (
    <Gestion adentro={!compu} plan={plan} conTarjeta={conCancelar} conCancelar={conCancelar} onCancelado={onCancelado}>
      {!conCancelar && escribinos && <FilaPlan whatsapp detalle="Te contestamos por WhatsApp." onClick={escribinos}>¿Tenés dudas? Escribinos</FilaPlan>}
    </Gestion>
  )
  const fundador = plan.fundador_numero !== null || plan.tipo_precio === 'fundador'

  switch (momento) {
    case 'baja':
      return <BajaPedida />
    case 'en_revision': {
      const gestion = (
        <Gestion adentro={!compu} plan={plan} enRevision={transferencia} conCancelar={plan.mp_estado === 'authorized'} onCancelado={onCancelado}>
          {escribinos && <FilaPlan whatsapp detalle="Si querés avisarnos algo." onClick={escribinos}>Escribinos</FilaPlan>}
        </Gestion>
      )
      return (
        <>
          <EnRevision monto={transferencia?.monto ?? null} enviada={transferencia?.enviada_at ?? null} />
          <div className="mx-auto w-full max-w-[640px]">{compu ? gestion : <div className={cn(CAJA, 'overflow-hidden rounded-[24px]')}>{gestion}</div>}</div>
        </>
      )
    }
    case 'suscripto':
    case 'al_dia_mes': {
      const primero = momento === 'suscripto'
      const tarjeta = <PlanAlDia plan={plan} />
      return <AlDia compu={compu} pago={{ tarjeta, fundador }} oferta={!primero && <OfertaDelAnio plan={plan} onClick={irAPagar} ancha={compu} />} abajo={filas(true)} />
    }
    case 'por_vencer':
      return <PorVencer plan={plan} compu={compu} irAPagar={irAPagar} abajo={filas(false)} />
    case 'al_dia_anio': {
      const tarjeta = <PlanAlDia plan={plan} />
      return <AlDia compu={compu} pago={{ tarjeta, fundador }} abajo={filas(false)} />
    }
    default:
      return <AlDia compu={compu} pago={{ tarjeta: <SinCargo compu={compu} />, fundador: true }} abajo={filas(false)} />
  }
}

/** Se le termina el año: su plan de un lado y renovar del otro. En el celular, renovar primero (Lau, 30/12). */
function PorVencer({ plan, compu, irAPagar, abajo }: { plan: MiPlan; compu: boolean; irAPagar: () => void; abajo: React.ReactNode }) {
  const pago = usePago(plan, { alAnio: 'Renovar plan anual', alMes: '', inicial: 'anio', grande: compu })
  const hasta = plan.pagado_hasta!
  const camino = recorrido(hasta, 'anio')
  const { total } = numeros(plan, 'anio')
  const numero = plan.fundador_numero
  const suPlan = (
    <PlanActivo
      plan={plan}
      periodo="anual"
      titulo="Se termina tu año"
      bajada={numero !== null ? 'Renovalo y seguís siendo fundador' : 'Renovalo y seguís usando todo'}
      rotulo="Tu plan vence el"
      grande={fecha.larga(hasta)}
      camino={{ parte: camino.parte, desde: camino.empezo ? fecha.mesAnio(camino.inicio.toISOString()) : undefined, hasta: fecha.mesAnio(hasta) }}
      faltan={cuantoFalta(hasta)}
      cobro={{ rotulo: 'No se renueva solo' }}
      lugar={numero !== null && compu ? { titulo: `El lugar ${numero} es tuyo`, texto: 'Renová y sigue siendo tuyo' } : null}
    />
  )
  const renovar = <RenovarElAnio plan={plan} boton={compu && pago.boton} alMes={irAPagar} transferir={pago.irATransferencia} compu={compu} />
  return (
    <>
      {compu ? (
        <div className="grid items-stretch gap-5 min-[1180px]:grid-cols-[minmax(0,5fr)_minmax(0,7fr)]">{suPlan}{renovar}</div>
      ) : (
        // Primero qué pasa con su plan; el botón queda siempre a la vista, en el pie (Lau, 30/12).
        <>{suPlan}{renovar}</>
      )}
      {compu ? abajo : <div className={cn(CAJA, 'divide-y divide-borde/70 overflow-hidden rounded-[24px]')}>{abajo}</div>}
      {!compu && (
        <PieDePago>
          <p className="mb-2.5 flex items-center justify-between gap-3 px-1 text-[13.5px] leading-snug text-texto-suave">
            <span><b className="block text-[15.5px] text-texto">Pagás hoy</b>Un solo pago por el año</span>
            <b className="titulo-display text-[24px] !leading-none whitespace-nowrap text-texto">{total !== null ? pesos(total) : `USD ${dolares(plan.anual_usd)}`}</b>
          </p>
          {pago.boton}
        </PieDePago>
      )}
      {pago.hojas}
    </>
  )
}

/** La pantalla de pago: una sola decisión, y el botón siempre a mano en lugar de la barra. */
function Pagar({ plan: suPlan, momento, empresa, onCancelado, compu, rechazada }: { rechazada: boolean; onCancelado: () => void; plan: MiPlan; momento: Momento; empresa: string; compu: boolean }) {
  const escribinos = useEscribinos()
  // Si el cobro que no salió ya tenía el monto fijado, se cobra ése y no el del dólar de hoy (preparar_suscripcion).
  const plan = momento === 'no_salio' && suPlan.proximo_monto !== null ? { ...suPlan, mensual: suPlan.proximo_monto } : suPlan
  const renueva = momento === 'por_vencer' || momento === 'vencido'
  const noSalio = momento === 'no_salio'
  const soloAnio = momento === 'al_dia_mes'
  const invita = plan.tipo_precio === 'fundador' && plan.lugares_libres > 0 && plan.fundador_numero === null
  // El botón nombra el plan que se lleva y cambia con lo que elige; sirve haya o no lugares de fundador (Lau, 23/12).
  const volvio = momento === 'dejo_de_pagar' || (momento === 'pausada' && plan.pagado_hasta !== null)
  // En pausa siempre se reactiva, aunque nunca haya pagado: lo que vuelve es su cuenta (Lau, 30/12).
  const verbo = volvio || momento === 'pausada' ? 'Reactivar' : 'Obtener'
  // Arranca en el mes: el año se ofrece, no se empuja (Lau, 23/12). Al que ya paga el año, su año.
  const pago = usePago(plan, {
    alAnio: noSalio ? 'Pagar el año' : soloAnio ? 'Pasar al plan anual' : renueva ? 'Renovar plan anual' : momento === 'pausada' && !volvio ? 'Reactivar mi cuenta' : `${verbo} plan anual`,
    alMes: noSalio ? 'Pagar con otra tarjeta' : renueva ? 'Pasar al plan mensual' : momento === 'pausada' && !volvio ? 'Reactivar mi cuenta' : `${verbo} plan mensual`,
    inicial: soloAnio ? 'anio' : momento === 'vencido' ? 'anio' : 'mes',
    grande: compu,
  })
  const enPrueba = plan.estado === 'prueba'
  const aPagar = numeros(plan, pago.periodo)
  const desde = primerCobro(plan, pago.periodo)

  // Hasta cuándo tiene y qué pasa después. En la compu va adentro de la tarjeta de al lado; en el celular, arriba de todo.
  const plazo = (suelta: boolean) =>
    enPrueba && plan.prueba_hasta ? (
      <TerminaLaPrueba hasta={plan.prueba_hasta} suelta={suelta} />
    ) : null
  const titulo = noSalio
    ? { titulo: 'Pagá con otra tarjeta', bajada: 'La ponés en Mercado Pago y listo.' }
    : renueva
      ? momento === 'vencido' ? { titulo: 'Renová tu plan', bajada: 'Pagás y seguís usando todo.' } : { titulo: 'Elegí cómo seguir', bajada: 'Arranca cuando termina el año que ya pagaste.' }
      : momento === 'dejo_de_pagar'
        ? { titulo: 'Reactivá tu plan', bajada: pago.periodo === 'mes' ? 'Hoy no pagás nada y seguís igual que antes.' : 'El año se suma a lo que ya pagaste.' }
        : {}
  // En el celular el precio de fundador va adentro de la caja, pegado a lo que toca, y la pausa arriba de todo.
  const invitacion = enPrueba && invita && (
    <TarjetaFundador plan={plan} empresa={empresa} titulo="Sé fundador" bajada={bajadaFundador(plan)} beneficio={compu ? pago.periodo : undefined} grande={compu} pie={compu && plazo(false)} />
  )
  // No pasó el pago, venció el año o canceló: la tarjeta de al lado cuenta qué pasó y qué sigue.
  const tope = momento === 'dejo_de_pagar' ? plan.pagado_hasta : plan.tope_para_pagar
  const riesgo = EN_RIESGO.includes(momento) && tope && <QuePaso plan={plan} caso={momento as Caso} rechazada={rechazada} hasta={tope} periodo={pago.periodo} compu={compu} />
  // El que no es ni puede ser fundador ve qué tiene cargado y qué deja de poder hacer. En pausa, qué vuelve a tener.
  const valor = riesgo ? riesgo : momento === 'pausada' ? (
    <AlVolver plan={plan} periodo={pago.periodo} compu={compu} />
  ) : soloAnio ? (
    <AlAnio plan={plan} />
  ) : plan.fundador_numero === null && !invitacion && (
    <LoQueTenes grande={compu} apura={!enPrueba || diasHasta(plan.prueba_hasta!) < 7} pie={compu && plazo(false)} />
  )
  // En la compu, la tarjeta de fundador va al lado del pago: la invitación o la que ya es suya.
  const alLado =
    invitacion ||
    riesgo ||
    (plan.fundador_numero !== null && !soloAnio && (
      <TarjetaFundador plan={plan} empresa={empresa} titulo="Sos fundador" tuyo beneficio={pago.periodo} grande pie={plazo(false)} />
    )) ||
    valor
  const caja = (
    <CajaPago plan={plan} periodo={pago.periodo} onPeriodo={soloAnio ? undefined : pago.setPeriodo} ancha={compu && !alLado} compu={compu} sinBeneficio={!!riesgo || momento === 'pausada'} {...titulo}>
      {compu && (
        <div className="mt-3 flex flex-col gap-2">
          {pago.boton}
          <Confianza compu primerPago={desde} yaPago={!enPrueba && (momento !== 'pausada' || volvio)} />
        </div>
      )}
    </CajaPago>
  )
  const lugar = (
    <>
      {!enPrueba && !soloAnio && !riesgo && plan.fundador_numero !== null && (
        <TuLugar numero={plan.fundador_numero} titulo={`El lugar ${plan.fundador_numero} es tuyo`}>Pagando seguís siendo fundador</TuLugar>
      )}
    </>
  )
  const gestion = noSalio && <Gestion plan={plan} conCancelar onCancelado={onCancelado} />
  const AYUDA = 'h-11 min-w-0 px-1 text-[14px] whitespace-nowrap max-[340px]:text-[13px] md:w-auto md:px-5 md:text-[15px]'
  const otras = (
    <section aria-label="Ayuda" className="flex items-center gap-2 md:justify-center md:gap-3">
      <b className="mr-1 text-[16px] text-texto max-md:hidden">¿Tenés dudas?</b>
      {pago.abrirTransferencia && <BotonBlanco className={cn(AYUDA, 'max-md:flex-[1.5] md:order-last')} onClick={pago.abrirTransferencia}>Pagar por transferencia</BotonBlanco>}
      {escribinos && <BotonBlanco whatsapp className={cn(AYUDA, 'max-md:flex-1')} onClick={escribinos}>{compu || pago.abrirTransferencia ? 'Escribinos' : '¿Tenés dudas? Escribinos'}</BotonBlanco>}
    </section>
  )
  if (compu)
    return (
      <>
        {/* En una ventana angosta, una abajo de la otra. Las dos columnas arrancan y terminan a la misma altura; la ayuda, abajo, de punta a punta. */}
        {alLado ? (
          <div className="grid items-stretch gap-5 min-[1180px]:grid-cols-[minmax(0,5fr)_minmax(0,7fr)]">
            {alLado}
            {caja}
          </div>
        ) : (
          caja
        )}
        {otras}
        {gestion}
        {pago.hojas}
      </>
    )
  return (
    <>
      {plazo(true)}
      {invitacion}
      {valor}
      {/* Lo que pierde, antes de lo que paga (Lau, 29/12). */}
      {lugar}
      {caja}
      <Confianza primerPago={desde} yaPago={!enPrueba && (momento !== 'pausada' || volvio)} />
      {otras}
      {gestion}
      <PieDePago>
        <p className="mb-2.5 flex items-center justify-between gap-3 px-1 text-[13.5px] leading-snug text-texto-suave">
          <Cruce k={pago.periodo}>
            <b className="block text-[15.5px] text-texto">{desde ? 'Hoy no pagás nada' : 'Pagás hoy'}</b>
            {desde ? `Pagás el ${fecha.cerca(desde)}` : pago.periodo === 'anio' ? 'Un solo pago por el año' : 'Y después, una vez por mes'}
          </Cruce>
          <b className="titulo-display text-[24px] !leading-none whitespace-nowrap text-texto">{aPagar.total !== null ? <Cuenta valor={aPagar.total} formato={pesos} /> : `USD ${dolares(pago.periodo === 'anio' ? plan.anual_usd : plan.mensual_usd)}`}</b>
        </p>
        {pago.boton}
      </PieDePago>
      {pago.hojas}
    </>
  )
}

/** Pasarse al año: la misma tarjeta de su plan, con lo que ahorra y hasta cuándo le dura (Lau, 29/12). */
function AlAnio({ plan }: { plan: MiPlan }) {
  const a = ahorroAlPasarAlAnio(plan)
  // El año nuevo arranca cuando termina lo que ya pagó.
  const fin = new Date(plan.pagado_hasta!)
  fin.setFullYear(fin.getFullYear() + 1)
  const hasta = fin.toISOString()
  return (
    <PlanActivo
      plan={plan}
      periodo="anual"
      titulo={a ? `Ahorrás ${pesos(a.ahorro)}` : '2 meses gratis'}
      bajada="Pagás 10 meses y usás 12"
      rotulo="Te queda pago hasta el"
      grande={fecha.larga(hasta)}
      camino={{ parte: 0, desde: fecha.mesAnio(new Date().toISOString()), hasta: fecha.mesAnio(hasta) }}
      faltan={`${diasHasta(hasta)} días`}
      cobro={{ rotulo: 'El año se suma a lo que ya pagaste' }}
    />
  )
}

/** El botón de pagar toma el lugar de la barra de abajo (campo.css la esconde mientras está). */
function PieDePago({ children }: { children: React.ReactNode }) {
  return (
    <>
      <div aria-hidden className="h-[136px]" />
      {/* Un panel lleno, no un degradé: lo de abajo no se trasluce (Lau, 23/12). */}
      <div data-pie-de-pago className="absolute inset-x-0 bottom-0 z-40 rounded-t-[26px] bg-superficie px-4 pt-3.5 pb-[max(16px,env(safe-area-inset-bottom))] shadow-[0_-1px_0_var(--borde),0_-14px_34px_-12px_rgb(58_26_13/.28)]">
        {children}
      </div>
    </>
  )
}

/** Pagó: que sienta que hizo bien, sin sacarlo de su plan (Lau, 30/12). Al lado, su plan ya activo; «Ver mi plan» lo deja ahí mismo. */
function ListoPagado({ plan, eraFundador = false, reserva = false, onCerrar, hoy, compu }: { /** Dejó la tarjeta en la prueba: todavía no pagó. */ reserva?: boolean; compu: boolean; plan: MiPlan; eraFundador?: boolean; onCerrar: () => void; /** A dónde es «mi campo»: el Inicio de la compu o el del celular. */ hoy: string }) {
  const navigate = useNavigate()
  const ultimo = usePagos(true).data?.find((p) => p.estado === 'approved')
  const estrena = plan.fundador_numero !== null && !eraFundador
  const suya = plan.fundador_numero !== null || plan.tipo_precio === 'fundador'
  const sigue = (reserva ? plan.prueba_hasta : plan.pagado_hasta)!
  const solo = plan.mp_estado === 'authorized'
  const primero = plan.proximo_monto ?? plan.mensual
  const cuanto = primero !== null ? pesos(primero) : `USD ${dolares(plan.mensual_usd)}`
  // Fundador es recién cuando paga; al dejar la tarjeta, el lugar queda reservado con su precio (Lau, 30/12).
  const dice = reserva
    ? suya
      ? { titulo: 'Listo, reservaste tu lugar', trazo: 'tu lugar', bajada: 'Sos fundador con tu primer pago' }
      : { titulo: 'Listo, ya tenés tu plan', trazo: 'tu plan', bajada: 'Hoy no pagás nada' }
    : estrena
      ? { titulo: 'Entró tu pago, ya sos fundador', trazo: 'fundador' }
      : { titulo: 'Listo, entró tu pago', trazo: 'pago' }
  const pasos: Estacion[] = reserva
    ? [
        { tipo: 'hecho', titulo: 'Hoy', texto: suya ? 'Tu lugar, reservado' : 'Tu tarjeta, lista' },
        { tipo: 'dia', titulo: fecha.corto(sigue), texto: `Primer pago de ${cuanto}` },
        suya ? { tipo: 'marca', titulo: 'Fundador', texto: 'Siempre 25% menos' } : { tipo: 'renueva', titulo: 'Cada mes', texto: 'Se renueva solo' },
      ]
    : [
        { tipo: 'hecho', titulo: ultimo?.monto ? pesos(ultimo.monto) : 'Tu pago', texto: 'Ya entró' },
        { tipo: 'hoy', titulo: 'Hoy', texto: 'Tu plan está activo' },
        { tipo: 'dia', titulo: solo ? fecha.corto(sigue) : fecha.mesAnio(sigue), texto: solo ? 'Se renueva solo' : 'Vence tu plan' },
      ]
  const listo = (
    <section role="status" aria-label={reserva ? dice.titulo : 'Listo, entró tu pago'} className={cn(CAJA, 'flex flex-col items-center rounded-[24px] px-4 pt-7 pb-4 text-center text-texto md:px-8 md:pt-8 md:pb-6', compu && 'h-full justify-center')}>
      <span className="grid size-[76px] shrink-0 place-items-center rounded-full bg-[linear-gradient(180deg,#639a5b,#426d3d)] text-white shadow-[inset_0_1px_0_rgb(255_255_255/.35),0_0_0_9px_#eaf2e6,0_22px_34px_-14px_rgb(66_109_61/.7)] md:size-[88px]"><Tilde className="size-10 md:size-12" espera={0.3} /></span>
      <h2 className="titulo-display mt-6 max-w-[520px] text-[30px] !leading-[1.08] text-balance max-[375px]:text-[26px] md:text-[40px]">
        <ConTrazo texto={dice.titulo} subrayar={dice.trazo} />
      </h2>
      {dice.bajada && <p className="mt-3 text-[16.5px] leading-snug font-medium text-balance md:text-[18px]">{dice.bajada}</p>}
      <Estaciones etiqueta="Tu pago y lo que sigue" className="mt-7 w-full max-w-[520px] rounded-[20px] bg-[#fbf5ec] px-2 py-5 shadow-[inset_0_0_0_1px_#f1e6d8]" pasos={pasos} />
      <div className="mt-6 flex w-full max-w-[520px] flex-col gap-2.5">
        <BotonPrincipal icono="Siguiente" className={RELIEVE} onClick={() => (onCerrar(), navigate(hoy))}>Volver a mi campo</BotonPrincipal>
        <BotonBlanco onClick={onCerrar}>Ver mi plan</BotonBlanco>
      </div>
    </section>
  )
  const suPlan = ['al_dia_mes', 'al_dia_anio', 'suscripto'].includes(momentoDelPlan(plan)) && <PlanAlDia plan={plan} />
  // El cartel del estado queda en su lugar: al cerrar, lo de abajo no salta.
  return (
    <div className="flex flex-col gap-3 md:gap-5">
      <Confeti />
      <BannerEstado plan={plan} corto={CORTO[momentoDelPlan(plan)]} />
      {compu ? <div className="grid items-stretch gap-5 min-[1180px]:grid-cols-[minmax(0,5fr)_minmax(0,7fr)]"><div className="min-w-0 max-[1179px]:order-last">{suPlan}</div>{listo}</div> : <>{listo}{suPlan}</>}
    </div>
  )
}
