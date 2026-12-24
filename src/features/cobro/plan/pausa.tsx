import grano from '@/assets/tropero/grano.png'
import { ConTrazo, OrbeConAura } from '@/components/tropero/aviso-partes'
import { Logo } from '@/components/tropero/logo'
import { useAuth } from '@/features/auth/auth-context'
import { DarDeBaja } from '@/features/configuracion/baja'
import { useMiPlan } from '../api'
import { ResultadoCopia } from '../pedir-copia'
import { usePedirCopia } from '../use-pedir-copia'
import type { MiPlan } from './momento'
import { BotonBlanco, CajaPago, FilaPlan, Filas, PagoSeguro } from './piezas'
import { ListoPagado } from './pantalla-plan'
import { useEscribinos } from './use-escribinos'
import { usePago } from './use-pago'
import { useVolverDePagar } from './volver-de-pagar'

/** La cuenta en pausa, para el dueño: que vuelva en un paso. En la compu, a dos columnas. */
export function Pausa({ empresa, sinSubir, compu }: { empresa: string; sinSubir: string | null; compu: boolean }) {
  const { signOut } = useAuth()
  const { data: plan } = useMiPlan()
  const vuelta = useVolverDePagar(plan)
  const copia = usePedirCopia('la cuenta pausada')
  const escribinos = useEscribinos()
  if (plan && vuelta.pago) return <ListoPagado plan={plan} empresa={empresa} eraFundador={vuelta.eraFundador} onCerrar={vuelta.cerrar} hoy={compu ? '/' : '/campo'} />
  return (
    <div className="relative isolate flex min-h-[100dvh] flex-col gap-3 bg-[#fff8ec] md:grid md:grid-cols-[minmax(0,1fr)_minmax(0,500px)] md:items-center md:gap-14 md:px-[max(48px,calc((100vw-1120px)/2))] px-4 pt-[max(24px,env(safe-area-inset-top))] pb-[max(20px,env(safe-area-inset-bottom))]">
      <div aria-hidden className="pointer-events-none absolute inset-0 -z-10 opacity-90 [background-size:120px_120px]" style={{ backgroundImage: `url(${grano})` }} />
      <span className="self-center md:hidden">
        <Logo alto={24} />
      </span>
      <div className="flex flex-col items-center pt-2 pb-1 text-center">
        <span className="mb-8 hidden md:block">
          <Logo alto={32} />
        </span>
        <OrbeConAura animo="piensa" tam={76} />
        <h1 className="titulo-display mt-1 max-w-[330px] text-[29px] !leading-[1.08] md:max-w-[460px] md:text-[42px] text-balance text-texto">
          <ConTrazo texto={`${empresa} está en pausa`} subrayar="en pausa" />
        </h1>
        <p className="mt-2 max-w-[320px] text-[15.5px] leading-snug text-pretty text-texto-suave md:max-w-[380px] md:text-[18px]">Lo que cargaste está guardado. Pagás y seguís donde la dejaste.</p>
      </div>
      <div className="flex flex-col gap-3">
      {sinSubir && <p className="rounded-[18px] bg-estado-atencion-suave px-4 py-3 text-[14.5px] leading-snug text-texto">{sinSubir}</p>}
      {vuelta.confirmando && (
        <p role="status" className="rounded-[18px] bg-estado-atencion-suave px-4 py-3 text-[14.5px] leading-snug text-texto">
          <b>Estamos confirmando con Mercado Pago.</b> Puede tardar unos minutos.
        </p>
      )}
      {plan && <Pago plan={plan} />}
      <Filas>
        <FilaPlan icono="Descargar" onClick={copia.pedir}>{copia.yendo ? 'Pidiendo…' : 'Pedinos tu copia en Excel'}</FilaPlan>
        {escribinos && <FilaPlan whatsapp onClick={escribinos}>Escribinos por WhatsApp</FilaPlan>}
        <FilaPlan icono="Salir" onClick={() => void signOut()}>{compu ? 'Salir en esta compu' : 'Salir en este celular'}</FilaPlan>
      </Filas>
      <ResultadoCopia tramite={copia.tramite} motivo={copia.motivo} className="px-1" />
      <DarDeBaja seccion="la cuenta pausada" />
      </div>
    </div>
  )
}

function Pago({ plan }: { plan: MiPlan }) {
  const pago = usePago(plan, { alAnio: 'Reactivar plan anual', alMes: 'Reactivar plan mensual' })
  const quedan = plan.lugares_libres
  return (
    <>
      {plan.tipo_precio === 'fundador' && plan.fundador_numero === null && quedan > 0 && (
        <p className="text-center text-[14px] text-texto-suave">
          {quedan === 1 ? 'Queda ' : 'Quedan '}
          <b className="text-principal">{quedan === 1 ? '1 lugar' : `${quedan} lugares`}</b> de fundador
        </p>
      )}
      <CajaPago plan={plan} periodo={pago.periodo} onPeriodo={pago.setPeriodo} />
      <div>
        {pago.boton}
        <PagoSeguro />
      </div>
      {pago.abrirTransferencia && <BotonBlanco onClick={pago.abrirTransferencia}>Pagar por transferencia</BotonBlanco>}
      {pago.hojas}
    </>
  )
}
