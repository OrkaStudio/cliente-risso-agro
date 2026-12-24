/**
 * Plan (TASK-083; maquetas aprobadas por Lau el 22/12). Una pantalla por momento, cada una con
 * un propósito (ver momento.ts). Vive en Configuración → Plan; sólo la ve el dueño. En el celular
 * va todo en una columna y el botón de pagar toma el lugar de la barra; en la compu, en dos.
 */
import { createContext, use, useState } from 'react'
import { createPortal } from 'react-dom'
import { useNavigate, useSearchParams } from 'react-router-dom'
import grano from '@/assets/tropero/grano.png'
import { ConTrazo, OrbeConAura } from '@/components/tropero/aviso-partes'
import { BotonPrincipal } from '@/components/tropero/boton'
import { Icono } from '@/components/tropero/icono'
import { Logo } from '@/components/tropero/logo'
import { Motivo, useAccion } from '@/components/tropero/use-accion'
import { BajaPedida } from '@/features/configuracion/baja'
import { useEmpresa } from '@/features/empresa/use-empresa'
import { cn } from '@/lib/utils'
import { linkDelComprobante, suscribirme, useMiPlan, usePagos, useUltimaTransferencia } from '../api'
import { DIAS_DE_GRACIA, diasQueQuedan, pesos } from '../reglas'
import { HojaDejarDePagar, HojaPagos } from './hojas'
import { bajadaFundador, cuantoFalta, diasHasta, dolares, fecha, momentoDelPlan, numeros, PARA_PAGAR, type MiPlan, type Momento } from './momento'
import {
  AhorroFundador, AvisoPorWhatsapp, BotonBlanco, CAJA, CajaPago, Confianza, Etiqueta, FilaPlan, Filas, 
  PagoSeguro, PasateAlAnio, Pasos, Proximo, Renglon, SeCobraSolo, SUAVE, TarjetaFundador, TerminaLaPrueba, Tramos, TuLugar,
} from './piezas'
import { Cruce, Cuenta } from './cambio'
import { LoQueTenes } from './lo-que-tenes'
import { Rechazo } from './hoja-rechazo'
import { useEscribinos } from './use-escribinos'
import { usePago } from './use-pago'
import { recordarAntesDePagar, useVolverDePagar } from './volver-de-pagar'

const DIAS_DE_PRUEBA = 30

/** Dos columnas en la compu; en el celular, una abajo de la otra. */
function Dos({ izq, der }: { izq: React.ReactNode; der: React.ReactNode }) {
  return (
    <div className="flex flex-col gap-3 md:grid md:grid-cols-[minmax(0,440px)_minmax(0,1fr)] md:items-start md:gap-5">
      <div className="flex min-w-0 flex-col gap-3 md:gap-4">{izq}</div>
      <div className="flex min-w-0 flex-col gap-3 md:gap-4">{der}</div>
    </div>
  )
}
const Hoy = createContext('/campo')

export function PantallaPlan({ compu = false }: { compu?: boolean }) {
  const { data: membresia } = useEmpresa()
  const { data: plan, isLoading, error, refetch } = useMiPlan()
  const [params, setParams] = useSearchParams()
  const vuelta = useVolverDePagar(plan)
  const empresa = membresia?.empresa?.nombre ?? 'Tu campo'

  if (isLoading) return <p className={cn(CAJA, SUAVE, 'p-4')}>Buscando tu plan…</p>
  if (error || !plan)
    return (
      <section className={cn(CAJA, 'flex flex-col gap-3 p-4')}>
        <p role="alert" className="text-[15px] text-texto">No pudimos traer tu plan. Tu cuenta sigue igual.</p>
        <BotonBlanco onClick={() => void refetch()}>Probar de nuevo</BotonBlanco>
      </section>
    )

  const momento = momentoDelPlan(plan)
  if (vuelta.pago) return <ListoPagado plan={plan} empresa={empresa} eraFundador={vuelta.eraFundador} onCerrar={vuelta.cerrar} hoy={compu ? '/' : '/campo'} />

  const quierePagar = params.get('pagar') === '1' && (momento === 'prueba' || momento === 'al_dia_mes')
  // Con `push`: «Volver» del encabezado y el gesto del teléfono lo traen de nuevo a esta pantalla.
  const irAPagar = () => setParams({ tab: 'plan', pagar: '1' })
  return (
    <Hoy value={compu ? '/' : '/campo'}>
    <div className="flex flex-col gap-3 md:gap-5">
      {vuelta.confirmando && (
        <p role="status" className="rounded-[18px] bg-estado-atencion-suave px-4 py-3 text-[14.5px] leading-snug text-texto">
          <b>Estamos confirmando con Mercado Pago.</b> Puede tardar unos minutos.
        </p>
      )}
      {vuelta.tarjeta && (
        <p role="status" className="rounded-[18px] bg-estado-bien-suave px-4 py-3 text-[14.5px] leading-snug text-texto">
          <b>Listo, tu tarjeta quedó guardada.</b> {diasHasta((plan.pagado_hasta ?? plan.prueba_hasta)!) === 0 ? 'Mercado Pago te cobra en un rato.' : `El próximo pago es el ${fecha.diaMes((plan.pagado_hasta ?? plan.prueba_hasta)!)}.`}
        </p>
      )}
      <Rechazo plan={plan} />
      {PARA_PAGAR.includes(momento) || quierePagar ? (
        <Pagar key={momento} plan={plan} momento={momento} empresa={empresa} compu={compu} />
      ) : (
        <Estado plan={plan} momento={momento} empresa={empresa} irAPagar={irAPagar} compu={compu} />
      )}
    </div>
    </Hoy>
  )
}

/** Los momentos en que no hay nada que decidir: qué pasa y qué sigue. */
function Estado({ plan, momento, empresa, irAPagar, compu }: { plan: MiPlan; momento: Momento; empresa: string; irAPagar: () => void; compu: boolean }) {
  const navigate = useNavigate()
  const hoy = use(Hoy)
  const [hoja, setHoja] = useState<'pagos' | 'dejar' | null>(null)
  const escribinos = useEscribinos()
  const { data: transferencia } = useUltimaTransferencia()
  const pagos = usePagos(momento === 'al_dia_anio').data
  const invita = plan.tipo_precio === 'fundador' && plan.lugares_libres > 0
  const mes = numeros(plan, 'mes')
  const hojas = (
    <>
      <HojaPagos abierto={hoja === 'pagos'} onCerrar={() => setHoja(null)} />
      <HojaDejarDePagar abierto={hoja === 'dejar'} onCerrar={() => setHoja(null)} plan={plan} />
    </>
  )
  const filas = (conDejar: boolean) => (
    <Filas>
      {(momento === 'suscripto' || momento === 'al_dia_mes') && <CambiarTarjeta plan={plan} />}
      <FilaPlan icono="Comprobante" detalle="Lo que pagaste y cuándo." onClick={() => setHoja('pagos')}>Mis pagos</FilaPlan>
      {conDejar && <FilaPlan icono="Cerrar" detalle="Cuando quieras, sin costo." onClick={() => setHoja('dejar')}>Dejar de pagar</FilaPlan>}
    </Filas>
  )
  const fundador = (ahorro: number | null) =>
    plan.fundador_numero !== null && <TarjetaFundador plan={plan} empresa={empresa} titulo="Sos fundador" tuyo pie={<AhorroFundador ahorro={ahorro} />} />

  switch (momento) {
    case 'baja':
      return <BajaPedida />
    case 'prueba': {
      const dias = diasQueQuedan(plan.prueba_hasta) ?? 0
      const cuanto = (
        <section aria-label="Tu plan" className={cn(CAJA, 'p-4 md:rounded-[24px] md:p-6')}>
          <p className={SUAVE}>Estás probando Troppero</p>
          <p className="titulo-display mt-1 text-[31px] !leading-[1.1] text-texto max-[375px]:text-[27px] md:text-[40px]">Te quedan {dias} días</p>
          <Tramos total={DIAS_DE_PRUEBA} pasados={Math.max(0, DIAS_DE_PRUEBA - dias)} className="mt-3.5 mb-2 md:mt-5 md:mb-3" />
          <p className={SUAVE}>Troppero completo, gratis. No hace falta que pagues ahora.</p>
        </section>
      )
      const tarjeta = invita && <TarjetaFundador plan={plan} empresa={empresa} titulo="Sé fundador" bajada={bajadaFundador(plan)} beneficio="mes" />
      const botones = (
        <>
          <BotonPrincipal icono="Siguiente" onClick={() => navigate(hoy)}>Volver a mi campo</BotonPrincipal>
          <BotonBlanco onClick={irAPagar}>Ver el plan</BotonBlanco>
        </>
      )
      if (!compu) return <>{cuanto}{tarjeta}{botones}</>
      return tarjeta ? <Dos izq={tarjeta} der={<>{cuanto}{botones}</>} /> : <Dos izq={cuanto} der={botones} />
    }
    case 'en_revision':
      return (
        <Dos
          izq={<section aria-label="Tu plan" className={cn(CAJA, 'p-4 md:rounded-[24px] md:p-6')}>
            <Etiqueta tono="atencion">En revisión</Etiqueta>
            <h2 className="mt-3 font-heading text-[19px] leading-tight font-extrabold tracking-[-0.015em] text-texto">Recibimos tu comprobante</h2>
            <p className={cn(SUAVE, 'mt-0.5 mb-[18px]')}>Tu cuenta sigue activa mientras lo revisamos.</p>
            <Pasos
              pasos={[
                { titulo: 'Comprobante enviado', texto: transferencia ? `${pesos(transferencia.monto)} por transferencia` : 'Por transferencia', hecho: true },
                { titulo: 'Lo revisamos', texto: 'Hasta 3 días hábiles' },
                { titulo: 'Te avisamos por WhatsApp', texto: plan.tipo_precio !== 'fundador' ? 'Y tu año queda pago' : plan.fundador_numero !== null ? 'Y seguís siendo fundador' : 'Y ya sos fundador' },
              ]}
            />
          </section>}
          der={<Filas>
            {transferencia?.comprobante && <VerComprobante ruta={transferencia.comprobante} />}
            {escribinos && <FilaPlan whatsapp onClick={escribinos}>Escribinos por WhatsApp</FilaPlan>}
          </Filas>}
        />
      )
    case 'suscripto':
    case 'al_dia_mes': {
      const primero = momento === 'suscripto'
      const cuando = (primero ? plan.prueba_hasta : plan.pagado_hasta)!
      // Desde 3 días antes el monto ya está fijado: es el mismo del aviso y del cobro.
      const monto = plan.proximo_monto ?? plan.mensual
      const proximo = (
        <Proximo iso={cuando} arriba={primero ? 'Tu primer pago' : 'Tu próximo pago'} grande={monto !== null ? pesos(monto) : `USD ${dolares(plan.mensual_usd)}`} abajo={<><b>{cuantoFalta(cuando)}</b>{monto !== null && ` · USD ${dolares(plan.mensual_usd)}`}</>}>
          <AvisoPorWhatsapp dias="Te avisamos 3 días antes de cada pago" />
          <SeCobraSolo />
        </Proximo>
      )
      const alAnio = !primero && <PasateAlAnio plan={plan} onClick={irAPagar} />
      const tarjeta =
        primero && plan.fundador_numero === null
          ? plan.tipo_precio === 'fundador' && (
              <TarjetaFundador plan={plan} empresa={empresa} titulo="Ya estás suscripto" pie={<><p className="text-[14px] font-medium text-[#4a2411] md:text-[15px]">Con tu primer pago sos fundador</p><AhorroFundador ahorro={mes.ahorroAnio} /></>} />
            )
          : fundador(mes.ahorroAnio)
      if (!compu) return <>{proximo}{alAnio}{tarjeta}{filas(true)}{hojas}</>
      return (
        <>
          {tarjeta ? <Dos izq={tarjeta} der={<>{proximo}{alAnio}{filas(true)}</>} /> : <Dos izq={proximo} der={<>{alAnio}{filas(true)}</>} />}
          {hojas}
        </>
      )
    }
    case 'al_dia_anio': {
      const ultimo = pagos?.find((p) => p.estado === 'approved')?.monto
      const proximo = (
          <Proximo iso={plan.pagado_hasta!} arriba="Tu año está pago" grande={ultimo ? pesos(ultimo) : 'Estás al día'} abajo={<>Hasta el <b>{fecha.larga(plan.pagado_hasta!)}</b></>}>
            <AvisoPorWhatsapp dias="Te avisamos 15 días antes de que venza" />
            <Renglon>
              <Icono nombre="Agenda" tamano={16} className="mx-0.5 shrink-0 text-texto-suave" />
              No se renueva solo: vos decidís
            </Renglon>
          </Proximo>
      )
      const tarjeta = fundador(numeros(plan, 'anio').ahorroAnio)
      if (!compu) return <>{proximo}{tarjeta}{filas(false)}{hojas}</>
      return (
        <>
          {tarjeta ? <Dos izq={tarjeta} der={<>{proximo}{filas(false)}</>} /> : <Dos izq={proximo} der={filas(false)} />}
          {hojas}
        </>
      )
    }
    case 'no_salio':
      return <NoSalio plan={plan} filas={filas(true)} hojas={hojas} />
    default:
      return (
        <section aria-label="Tu plan" className={cn(CAJA, 'p-4')}>
          <p className={SUAVE}>Tu plan</p>
          <p className="titulo-display mt-1 text-[28px] !leading-[1.1] text-texto">Sin cargo</p>
          <p className={cn(SUAVE, 'mt-1.5')}>Tenés Troppero completo y no tenés que pagar nada.</p>
        </section>
      )
  }
}

/** Va a Mercado Pago a poner otra. La de ahora sigue hasta que la nueva queda guardada. */
function CambiarTarjeta({ plan }: { plan: MiPlan }) {
  const cambiar = useAccion(
    async () => {
      const r = await suscribirme(true)
      if ('error' in r) throw new Motivo(r.error)
      recordarAntesDePagar(plan)
      window.location.assign(r.url)
    },
    { sinListo: true },
  )
  const texto = cambiar.estado === 'cargando' ? 'Abriendo Mercado Pago…' : cambiar.estado === 'motivo' ? cambiar.motivo : cambiar.estado === 'fallo' ? 'No salió. Probá de nuevo' : 'Cambiar la tarjeta'
  return <FilaPlan icono="Editar" detalle="La ponés en Mercado Pago." onClick={() => void cambiar.correr()}>{texto}</FilaPlan>
}

function VerComprobante({ ruta }: { ruta: string }) {
  const abrir = async () => {
    // La ventana se abre con el toque: si espera a la base, el navegador la bloquea.
    const ventana = window.open('', '_blank')
    const link = await linkDelComprobante(ruta).catch(() => null)
    if (link && ventana) ventana.location.href = link
    else ventana?.close()
  }
  return <FilaPlan icono="Comprobante" onClick={() => void abrir()}>Ver el comprobante</FilaPlan>
}

/** El cobro del mes no entró: hasta cuándo tiene y cómo lo resuelve. */
function NoSalio({ plan, filas, hojas }: { plan: MiPlan; filas: React.ReactNode; hojas: React.ReactNode }) {
  const pago = usePago(plan, { alAnio: 'Pagar el año', alMes: 'Pagar con otra tarjeta', inicial: 'mes' })
  return (
    <>
    <Dos
      izq={<section aria-label="Tu plan" className={cn(CAJA, 'p-4 md:rounded-[24px] md:p-6')}>
        <Etiqueta tono="problema">Pago pendiente</Etiqueta>
        <h2 className="mt-3 font-heading text-[19px] leading-tight font-extrabold tracking-[-0.015em] text-texto">No pudimos cobrarte{plan.mensual !== null && ` ${pesos(plan.mensual)}`}</h2>
        <p className={cn(SUAVE, 'mt-0.5')}>Puede ser la tarjeta o el saldo.</p>
        <Gracia plan={plan} />
        {pago.boton}
        <PagoSeguro />
      </section>}
      der={<><TuLugar numero={plan.fundador_numero} titulo="No pierdas tu lugar">
        USD {dolares(plan.mensual_usd)} en vez de USD {dolares(plan.mensual_lista_usd)}
      </TuLugar>
      {filas}</>}
    />
      {hojas}
      {pago.hojas}
    </>
  )
}

function Gracia({ plan }: { plan: MiPlan }) {
  if (!plan.tope_para_pagar) return null
  const f = fecha.conDia(plan.tope_para_pagar)
  return (
    <>
      <p className={cn(SUAVE, 'mt-4')}>Tenés tiempo hasta el</p>
      <p className="titulo-display mt-1 text-[21px] !leading-[1.15] text-texto">{f.charAt(0).toUpperCase() + f.slice(1)}</p>
      <Tramos total={DIAS_DE_GRACIA} pasados={Math.max(0, DIAS_DE_GRACIA - diasHasta(plan.tope_para_pagar))} className="mt-3.5 mb-3" />
      <p className={cn(SUAVE, 'mb-4')}>Hasta ese día tu cuenta sigue activa. Después se pausa{plan.fundador_numero !== null ? ' y tu lugar queda libre' : ''}.</p>
    </>
  )
}

/** La pantalla de pago: una sola decisión, y el botón siempre a mano en lugar de la barra. */
function Pagar({ plan, momento, empresa, compu }: { plan: MiPlan; momento: Momento; empresa: string; compu: boolean }) {
  const escribinos = useEscribinos()
  const renueva = momento === 'por_vencer' || momento === 'vencido'
  const soloAnio = momento === 'al_dia_mes'
  const invita = plan.tipo_precio === 'fundador' && plan.lugares_libres > 0 && plan.fundador_numero === null
  // El botón nombra el plan que se lleva y cambia con lo que elige; sirve haya o no lugares de fundador (Lau, 23/12).
  const verbo = momento === 'pausada' || momento === 'dejo_de_pagar' ? 'Reactivar' : 'Obtener'
  // Arranca en el mes: el año se ofrece, no se empuja (Lau, 23/12). Al que ya paga el año, su año.
  const pago = usePago(plan, {
    alAnio: soloAnio ? 'Pasar al plan anual' : renueva ? 'Renovar plan anual' : `${verbo} plan anual`,
    alMes: renueva ? 'Pasar al plan mensual' : `${verbo} plan mensual`,
    inicial: renueva || soloAnio ? 'anio' : 'mes',
    grande: compu,
  })
  const dias = diasQueQuedan(plan.prueba_hasta) ?? 0
  const enPrueba = plan.estado === 'prueba'
  const aPagar = numeros(plan, pago.periodo)
  const primerPago = enPrueba && plan.prueba_hasta && pago.periodo === 'mes' ? fecha.corta(plan.prueba_hasta) : undefined

  const arriba = (
    <>
      {renueva && plan.pagado_hasta && (
        <Proximo
          iso={plan.pagado_hasta}
          arriba={momento === 'vencido' ? 'Tu año venció' : <>Tu año vence{diasHasta(plan.pagado_hasta) === 0 ? <b> hoy</b> : diasHasta(plan.pagado_hasta) === 1 ? <b> mañana</b> : <> en <b>{diasHasta(plan.pagado_hasta)} días</b></>}</>}
          grande="Renová y seguí igual"
          abajo={momento === 'vencido' && plan.tope_para_pagar ? <>Tenés tiempo hasta el <b>{fecha.corta(plan.tope_para_pagar)}</b></> : 'No perdés días: el nuevo arranca ese día'}
        />
      )}
      {momento === 'dejo_de_pagar' && plan.pagado_hasta && <Proximo iso={plan.pagado_hasta} arriba="Dejaste de pagar" grande="Tu cuenta sigue activa" abajo={<>Hasta el <b>{fecha.diaMes(plan.pagado_hasta)}</b>. Después se pausa</>} />}
      {momento === 'pausada' && (
        <section aria-label="Tu plan" className={cn(CAJA, 'p-4')}>
          <Etiqueta tono="atencion">Cuenta en pausa</Etiqueta>
          <h2 className="mt-3 font-heading text-[19px] leading-tight font-extrabold tracking-[-0.015em] text-texto">Pagás y seguís donde la dejaste</h2>
          <p className={cn(SUAVE, 'mt-0.5')}>Lo que cargaste está guardado.</p>
        </section>
      )}
      {/* En la compu la cuenta atrás va adentro de la tarjeta de al lado. */}
      {!compu && enPrueba && !invita && plan.prueba_hasta && dias <= 7 && <TerminaLaPrueba hasta={plan.prueba_hasta} suelta />}
      {!compu && enPrueba && !invita && dias > 7 && (
        <section aria-label="Tu plan" className={cn(CAJA, 'p-4 md:rounded-[24px] md:p-6')}>
          <p className={SUAVE}>Tu prueba gratis</p>
          <p className="titulo-display mt-1 text-[28px] !leading-[1.1] text-texto">Te quedan {dias} días</p>
        </section>
      )}
    </>
  )
  // En el celular el precio de fundador va adentro de la caja, pegado a lo que toca, y la pausa arriba de todo.
  const invitacion = enPrueba && invita && (
    <TarjetaFundador plan={plan} empresa={empresa} titulo="Sé fundador" bajada={bajadaFundador(plan)} beneficio={compu ? pago.periodo : undefined} grande={compu} pie={compu && plan.prueba_hasta && <TerminaLaPrueba hasta={plan.prueba_hasta} />} />
  )
  // El que no es ni puede ser fundador ve qué tiene cargado y qué deja de poder hacer. En pausa ya lo sabe.
  const valor = plan.fundador_numero === null && !invitacion && !soloAnio && momento !== 'pausada' && (
    <LoQueTenes grande={compu} pie={compu && enPrueba && plan.prueba_hasta && <TerminaLaPrueba hasta={plan.prueba_hasta} />} />
  )
  // En la compu, la tarjeta de fundador va al lado del pago: la invitación o la que ya es suya.
  const alLado =
    invitacion ||
    (plan.fundador_numero !== null && (
      <TarjetaFundador plan={plan} empresa={empresa} titulo="Sos fundador" tuyo beneficio={pago.periodo} grande pie={<p className="text-[15px] font-medium text-[#4a2411]">{soloAnio ? 'Seguís con el mismo número' : 'Pagando seguís siendo fundador'}</p>} />
    )) ||
    valor
  const caja = (
    <CajaPago plan={plan} periodo={pago.periodo} onPeriodo={soloAnio ? undefined : pago.setPeriodo} primerPago={primerPago} ancha={compu && !alLado} compu={compu}>
      {compu && (
        <div className="mt-3 flex flex-col gap-2">
          {pago.boton}
          <PagoSeguro />
          <Confianza />
        </div>
      )}
    </CajaPago>
  )
  const lugar = (
    <>
      {!enPrueba && plan.fundador_numero !== null && (
        <TuLugar numero={plan.fundador_numero} titulo={soloAnio ? 'Seguís siendo fundador' : 'No pierdas tu lugar'}>
          {soloAnio ? 'Con el mismo número' : 'Pagando seguís siendo fundador'}
        </TuLugar>
      )}
    </>
  )
  const otras = (
      <div className="flex gap-2">
        {pago.abrirTransferencia && <BotonBlanco className="h-11 min-w-0 flex-[1.5] px-1 text-[14px] whitespace-nowrap max-[340px]:text-[13px]" onClick={pago.abrirTransferencia}>Pagar por transferencia</BotonBlanco>}
        {escribinos && <BotonBlanco whatsapp className="h-11 min-w-0 flex-1 px-1 text-[14px] max-[340px]:text-[13px]" onClick={escribinos}>Escribinos</BotonBlanco>}
      </div>
  )
  if (compu)
    return (
      <>
        {arriba}
        {/* Las dos columnas arrancan y terminan a la misma altura; la ayuda, abajo, de punta a punta. */}
        {alLado ? (
          <div className="grid grid-cols-[minmax(0,5fr)_minmax(0,7fr)] items-stretch gap-5">
            {alLado}
            {caja}
          </div>
        ) : (
          caja
        )}
        {/* A la izquierda: a la derecha abajo vive el asistente y taparía los botones. */}
        <section aria-label="Ayuda" className="flex flex-wrap items-center gap-3 pl-1">
          <b className="mr-1 text-[16px] text-texto">¿Tenés dudas?</b>
          {escribinos && <BotonBlanco whatsapp className="h-11 w-auto px-5" onClick={escribinos}>Escribinos</BotonBlanco>}
          {pago.abrirTransferencia && <BotonBlanco className="h-11 w-auto px-5" onClick={pago.abrirTransferencia}>Pagar por transferencia</BotonBlanco>}
        </section>
        {pago.hojas}
      </>
    )
  return (
    <>
      {arriba}
      {invitacion && plan.prueba_hasta && <TerminaLaPrueba hasta={plan.prueba_hasta} suelta />}
      {invitacion}
      {valor}
      {caja}
      {lugar}
      <Confianza />
      {otras}
      <PieDePago>
        <p className="mb-2 flex items-baseline justify-between gap-3 px-1 text-[14.5px] font-medium text-texto-suave">
          <Cruce k={pago.periodo}>{pago.periodo === 'anio' ? 'Un solo pago' : primerPago ? `Pagás el ${primerPago}` : 'Pagás por mes'}</Cruce>
          <b className="titulo-display text-[24px] !leading-none whitespace-nowrap text-texto">{aPagar.total !== null ? <Cuenta valor={aPagar.total} formato={pesos} /> : `USD ${dolares(pago.periodo === 'anio' ? plan.anual_usd : plan.mensual_usd)}`}</b>
        </p>
        {pago.boton}
        <PagoSeguro />
      </PieDePago>
      {pago.hojas}
    </>
  )
}

/** El botón de pagar toma el lugar de la barra de abajo (campo.css la esconde mientras está). */
function PieDePago({ children }: { children: React.ReactNode }) {
  return (
    <>
      <div aria-hidden className="h-[148px]" />
      {/* Un panel lleno, no un degradé: lo de abajo no se trasluce (Lau, 23/12). */}
      <div data-pie-de-pago className="absolute inset-x-0 bottom-0 z-40 rounded-t-[26px] bg-superficie px-4 pt-3.5 pb-[max(6px,env(safe-area-inset-bottom))] shadow-[0_-1px_0_var(--borde),0_-14px_34px_-12px_rgb(58_26_13/.28)]">
        {children}
      </div>
    </>
  )
}

/** Pagó: que sienta que hizo bien. Tapa todo hasta que vuelve a su campo. */
export function ListoPagado({ plan, empresa, eraFundador, onCerrar, hoy }: { plan: MiPlan; empresa: string; eraFundador: boolean; onCerrar: () => void; /** A dónde es «mi campo»: el Inicio de la compu o el del celular. */ hoy: string }) {
  const navigate = useNavigate()
  const pagos = usePagos(true).data
  const monto = pagos?.find((p) => p.estado === 'approved')?.monto
  const fundador = plan.fundador_numero !== null
  return createPortal(
    <div role="dialog" aria-modal aria-label="Listo, entró tu pago" className="fixed inset-0 z-50 isolate flex flex-col gap-3 overflow-y-auto bg-[#fff8ec] [&>*]:shrink-0 px-4 md:grid md:grid-cols-[minmax(0,1fr)_minmax(0,500px)] md:items-center md:gap-14 md:px-[max(48px,calc((100vw-1120px)/2))] pt-[max(24px,env(safe-area-inset-top))] pb-[max(20px,env(safe-area-inset-bottom))]">
      <div aria-hidden className="pointer-events-none fixed inset-0 -z-10 opacity-90 [background-size:120px_120px]" style={{ backgroundImage: `url(${grano})` }} />
      <span className="self-center md:hidden"><Logo alto={24} /></span>
      <div className="my-auto flex flex-col items-center py-4 text-center">
        <span className="mb-8 hidden md:block"><Logo alto={32} /></span>
        <OrbeConAura animo="festeja" tam={82} />
        <h1 className="titulo-display mt-2 text-[30px] !leading-[1.08] md:text-[42px] text-balance text-texto">
          <ConTrazo texto={fundador && !eraFundador ? 'Listo, ya sos fundador' : 'Listo, entró tu pago'} subrayar={fundador && !eraFundador ? 'fundador' : 'pago'} />
        </h1>
        <p className="mt-2.5 max-w-[320px] text-[16px] leading-snug text-texto-suave md:max-w-[400px] md:text-[18px]">
          {monto ? `Tu pago de ${pesos(monto)} entró. ` : ''}Usás Troppero hasta el <b className="text-texto">{fecha.larga(plan.pagado_hasta!)}</b>.
        </p>
      </div>
      <div className="flex flex-col gap-3">
      {fundador && <TarjetaFundador plan={plan} empresa={empresa} tuyo />}
      <BotonPrincipal icono="Siguiente" onClick={() => (onCerrar(), navigate(hoy))}>Volver a mi campo</BotonPrincipal>
      <BotonBlanco onClick={onCerrar}>Ver mi plan</BotonBlanco>
      </div>
    </div>,
    document.body,
  )
}
