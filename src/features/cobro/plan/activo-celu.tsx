/**
 * El plan activo, en el celular y en la compu (Lau, 29/12): la misma familia de la prueba y la pausa, ya ganada. Eligió la
 * aurora clara. Primero, cuándo vence; el fundador, protagonista, con su lugar entre los cien.
 */
import mercadoPago from '@/assets/tropero/mercado-pago.svg'
import { LogoWhatsapp } from '@/components/tropero/aviso-partes'
import { cn } from '@/lib/utils'
import { pesos } from '../reglas'
import { Camino } from './camino'
import { LosCien } from './los-cien'
import { DibujoTarjeta } from './dibujo-tarjeta'
import { FondoAbstracto } from './fondo-abstracto'
import { DiezYDos } from './diez-y-dos'
import { Aurora, BotonBlanco, CAJA, Confianza, PrecioDelAnio, PANEL, RELIEVE } from './piezas'
import type { ConQuePaga } from './tarjeta'
import { ahorroAlPasarAlAnio, diasHasta, type MiPlan } from './momento'

/** La misma tarjeta de «Sé fundador», ya ganada. El que no es fundador lleva un fondo abstracto propio (Lau, 29/12: ni la aurora sola, que quedaba vacía, ni un dibujo del campo). */
export function PlanActivo({ plan, periodo, titulo, bajada, rotulo, grande, camino, faltan, cobro, lugar }: {
  /** Lo que se dice de su lugar cuando lo puede perder. Null: no va. */ lugar?: { titulo: string; texto: string } | null
  /** Al pasarse al año: lo que gana, en vez de cómo se llama su plan. */ titulo?: string
  bajada?: string
  plan: MiPlan
  periodo: 'mensual' | 'anual'
  rotulo: string
  /** Lo primero que se tiene que leer: el día que vence. */ grande: string
  camino?: { parte: number; desde?: string; hasta: string }
  faltan: string
  cobro: { rotulo: string; monto?: string; con?: 'mp' | 'whatsapp'; /** Con qué paga. Sin saberlo, va el logo solo. */ paga?: ConQuePaga | null }
}) {
  const numero = plan.fundador_numero
  const suyo = numero !== null
  const fundador = suyo || plan.tipo_precio === 'fundador'
  const ocupados = 100 - plan.lugares_libres
  return (
    <section aria-label="Tu plan" className={cn('@container relative isolate flex h-full flex-col overflow-hidden rounded-[24px] bg-[#f3d9c2] px-4 pt-6 pb-4 text-center text-[#2a140a] max-[340px]:px-3 md:px-6 md:pt-8 md:pb-6 justify-center', !fundador && 'pb-14 md:pb-10')}>
      {fundador ? <Aurora /> : <FondoAbstracto />}
      <h2 className="titulo-display text-[33px] !leading-[1.02] text-balance max-[375px]:text-[28px] md:text-[38px]">{titulo ?? (suyo ? 'Sos fundador' : fundador ? 'Vas a ser fundador' : `Tu plan ${periodo}`)}</h2>
      <p className="mx-auto mt-2 max-w-[290px] text-[16px] leading-[1.35] font-medium text-balance">{bajada ?? (suyo ? 'De los primeros 100 que confiaron en Troppero' : fundador ? 'Con tu primer pago' : 'Todo Troppero para tu campo, sin límites')}</p>

      <div className={cn(PANEL, 'mx-auto mt-5 w-full max-w-[460px] rounded-[20px] px-[18px] pt-5 text-[#2a140a] max-[340px]:px-3.5')}>
        <p className="text-[16px] leading-tight font-medium">{rotulo}</p>
        <p className={cn('titulo-display mt-[7px] !leading-none whitespace-nowrap', grande.length > 19 ? 'text-[clamp(15px,5.5cqw,26px)]' : grande.length > 15 ? 'text-[clamp(18px,7.2cqw,30px)]' : grande.length > 12 ? 'text-[clamp(24px,9.5cqw,38px)]' : 'text-[clamp(34px,12.6cqw,52px)]')}>{grande}</p>
        {camino ? <div className="mt-6"><Camino {...camino} faltan={faltan} /></div> : <p className="mt-2.5 text-[16px] leading-tight font-bold">{faltan}</p>}
        <div className={cn('mt-[17px] flex items-center gap-3 border-t border-[#eadfce] py-3', cobro.con ? 'min-h-[70px] justify-between text-left' : 'min-h-[50px] justify-center')}>
          <p className="min-w-0 text-[14.5px] leading-[1.3] font-medium text-balance">
            {cobro.rotulo}
            {cobro.monto && <b className="titulo-display block text-[22px] !leading-[1.15] font-normal">{cobro.monto}</b>}
          </p>
          {cobro.con === 'mp' && (cobro.paga ? <DibujoTarjeta paga={cobro.paga} /> : <img src={mercadoPago} alt="Mercado Pago" className="h-[26px] shrink-0 max-[340px]:h-[22px]" />)}
          {cobro.con === 'whatsapp' && <LogoWhatsapp className="size-[26px] shrink-0 text-[#1a9a4b]" />}
        </div>
      </div>

      {fundador && lugar !== null && (
        <div className="mx-auto w-full max-w-[460px] px-0.5 pt-[22px] md:pt-7">
          <h3 className="titulo-display text-[23px] !leading-tight max-[340px]:text-[20px]">{lugar?.titulo ?? (suyo ? `El lugar ${numero} es tuyo` : 'Tu lugar está reservado')}</h3>
          <p className="mt-1 mb-3.5 text-[16px] leading-snug font-medium">{lugar?.texto ?? (suyo ? 'Siempre vas a pagar 25% menos' : 'Vas a pagar siempre 25% menos')}</p>
          <LosCien lugar={suyo ? numero : ocupados + 1} ocupados={ocupados} suyo={suyo} etiqueta={suyo ? `Sos el fundador ${numero} de 100` : `${ocupados} de 100 lugares ocupados`} />
        </div>
      )}
    </section>
  )
}

/** Pasarse al año: cuánto ahorra y de dónde sale (Lau, 29/12: «un poco más visual»). */
export function OfertaDelAnio({ plan, onClick, ancha = false }: { plan: MiPlan; onClick: () => void; /** En la compu, debajo de lo que incluye: el ahorro de un lado y los meses del otro. */ ancha?: boolean }) {
  const a = ahorroAlPasarAlAnio(plan)
  if (!a) return null
  const boton = <button type="button" onClick={onClick} className={'mt-4 h-[52px] w-full rounded-full px-5 text-[16px] font-bold text-white transition-transform active:scale-[0.97] ' + RELIEVE}>Pasarme al anual</button>
  return (
    <section aria-label="Pasate al anual" className={cn(CAJA, 'rounded-[24px] px-5 pt-5 pb-4 text-texto max-[340px]:px-4', ancha && 'grid grid-cols-[minmax(0,5fr)_minmax(0,7fr)] items-center gap-x-9 px-6 py-5')}>
      <div className={cn(!ancha && 'text-center')}>
        <h3 className={cn('titulo-display !leading-tight whitespace-nowrap', ancha ? 'text-[23px] xl:text-[25px]' : 'text-[28px] max-[375px]:text-[25px]')}>Ahorrás {pesos(a.ahorro)}</h3>
        <p className="mt-0.5 text-[15px] leading-snug font-medium">Con el plan anual</p>
        {ancha && boton}
      </div>
      <div>
        <DiezYDos className={ancha ? undefined : 'mt-4'} />
        <DosPrecios {...a} className="mt-3" />
      </div>
      {!ancha && boton}
    </section>
  )
}

/** Se le termina el año: todo el foco en renovar, con el botón apenas entra (Lau, 30/12: «quedan muy abajo»). En el celular, el botón va en el pie. */
export function RenovarElAnio({ plan, boton, alMes, transferir, compu }: { plan: MiPlan; boton: React.ReactNode; alMes: () => void; transferir?: () => void; compu: boolean }) {
  const a = ahorroAlPasarAlAnio(plan)
  const quedan = diasHasta(plan.pagado_hasta!)
  return (
    <section aria-label="Renová tu año" className={cn(CAJA, 'flex flex-col rounded-[24px] px-4 pt-5 pb-4 text-texto max-[340px]:px-3.5', compu && 'h-full justify-between px-6 py-6')}>
      <div>
        <h2 className="titulo-display text-[29px] !leading-[1.05] max-[375px]:text-[26px] md:text-[34px]">Renová tu año</h2>
        <p className="mt-1.5 text-[16px] leading-snug font-medium text-balance">{a ? <>Ahorrás <b className="font-extrabold">{pesos(a.ahorro)}</b> contra pagar por mes</> : 'Pagás 10 meses y usás 12'}</p>
        <PrecioDelAnio plan={plan} />
        {boton && <div className="mt-4">{boton}</div>}
        {quedan > 0 && <p className="mt-3 text-center text-[15px] leading-snug font-semibold text-balance">{quedan === 1 ? 'El día que te queda se suma' : `No perdés nada: los ${quedan} días que te quedan se suman`}</p>}
      </div>
      <div>
        {compu && <Confianza compu yaPago />}
        <div className={cn('mt-4 flex gap-2.5', !compu && 'flex-col border-t border-borde/70 pt-4')}>
          {transferir && <BotonBlanco className="h-12" onClick={transferir}>Pagar por transferencia</BotonBlanco>}
          <BotonBlanco className="h-12" onClick={alMes}>Pasar a pagar por mes</BotonBlanco>
        </div>
      </div>
    </section>
  )
}

/** Lo que pagaría en doce meses contra lo que paga por el año. */
export function DosPrecios({ doce, anio, className }: { doce: number; anio: number; className?: string }) {
  return (
    <div className={cn('grid grid-cols-2 divide-x divide-borde rounded-[16px] bg-superficie-hundida/50 py-3 text-center text-[14px] leading-tight font-medium', className)}>
      <p>12 pagos por mes<s className="titulo-display mt-1 block text-[18px] !leading-none font-normal text-texto-suave decoration-[#b85c2e] decoration-2">{pesos(doce)}</s></p>
      <p>Un pago por año<b className="titulo-display mt-1 block text-[18px] !leading-none font-normal">{pesos(anio)}</b></p>
    </div>
  )
}
