/** Las piezas de la pantalla de Plan (TASK-083, maqueta aprobada por Lau el 22/12). */
import { useId } from 'react'
import { motion, useReducedMotion } from 'framer-motion'
import grano from '@/assets/tropero/grano.png'
import { ChevronDown } from 'lucide-react'
import mercadoPago from '@/assets/tropero/mercado-pago.svg'
import { LogoWhatsapp } from '@/components/tropero/aviso-partes'
import { BotonPrincipal } from '@/components/tropero/boton'
import { Icono, type NombreIcono } from '@/components/tropero/icono'
import type { Accion } from '@/components/tropero/use-accion'
import { Camino } from './camino'
import { recorrido } from './recorrido'
import { cn } from '@/lib/utils'
import { pesos } from '../reglas'
import { RESORTE } from '@/lib/animacion'
import { Cruce, Cuenta, LugaresQueQuedan } from './cambio'
import { DiezYDos } from './diez-y-dos'
import { Grilla } from './grilla'
import { LosCien } from './los-cien'
import { PERSONA } from './lugares'
import { HojaChica, TarjetaSegura } from './dibujo-estado'
import { useCuentaAtras } from './use-cuenta-atras'
import { ahorroAlPasarAlAnio, diasHasta, desgloseDelAhorro, dolares, fecha, numeros, primerCobro, type MiPlan, type Periodo } from './momento'

export const CAJA = 'rounded-[20px] bg-superficie shadow-[inset_0_0_0_1px_var(--borde),0_1px_2px_rgb(58_26_13/.05),0_18px_32px_-24px_rgb(58_26_13/.32)]'
/** El recuadro claro arriba de la aurora: apoyado, no pegado (Lau, 30/12: «más calidad»). */
export const PANEL = 'bg-[linear-gradient(180deg,#fffdf8,#fff8ed)] shadow-[inset_0_1px_0_#fff,0_1px_2px_rgb(74_30_12/.08),0_14px_24px_-16px_rgb(74_30_12/.4)]'
/** El botón que manda, igual en todas las pantallas del plan. */
export const RELIEVE = 'bg-[linear-gradient(180deg,#c9683a,#b0531f)] shadow-[inset_0_1px_0_rgb(255_255_255/.28),0_14px_28px_-10px_rgb(150_66_24/.65)]'
export const SUAVE = 'text-[13.5px] leading-snug text-texto-suave'

/** Una fila que se toca: ícono, qué es y la flecha. */
export function FilaPlan({ icono, whatsapp, detalle, children, onClick, abierta, controla }: { /** Se abre en su lugar: la flecha apunta para abajo. */ abierta?: boolean; controla?: string; icono?: NombreIcono; whatsapp?: boolean; /** Sólo en la compu, que tiene lugar. */ detalle?: string; children: React.ReactNode; onClick: () => void }) {
  return (
    <button type="button" onClick={onClick} aria-expanded={abierta} aria-controls={abierta ? controla : undefined} className="flex min-h-[52px] w-full items-center gap-3 px-3.5 py-2.5 text-left hover:bg-superficie-hundida/40 active:bg-superficie-hundida/60 md:min-h-[68px] md:gap-4 md:px-5">
      <span className={cn('grid size-8 shrink-0 place-items-center rounded-full md:size-10', whatsapp ? 'bg-[#e3f3e4] text-[#1fae55]' : 'bg-superficie-hundida text-texto')}>
        {whatsapp ? <LogoWhatsapp className="size-[18px]" /> : <Icono nombre={icono!} tamano={16} />}
      </span>
      <span className="min-w-0 flex-1 text-[15px] font-semibold text-texto md:text-[16px]">
        {children}
        {detalle && <span className="hidden text-[14px] font-normal text-texto-suave md:block">{detalle}</span>}
      </span>
      {abierta === undefined ? <Icono nombre="Siguiente" tamano={16} className="shrink-0 text-texto-suave/60" /> : <ChevronDown aria-hidden className={cn('size-5 shrink-0 text-texto-suave transition-transform duration-200', abierta && 'rotate-180')} />}
    </button>
  )
}
export const Filas = ({ children, aLoAncho = false }: { /** En la compu, una al lado de la otra. */ aLoAncho?: boolean; children: React.ReactNode }) => <div className={cn(CAJA, 'divide-y divide-borde/70 overflow-hidden', aLoAncho && 'min-[1180px]:grid min-[1180px]:auto-cols-fr min-[1180px]:grid-flow-col min-[1180px]:divide-x min-[1180px]:divide-y-0')}>{children}</div>

/** La aurora de la tarjeta de fundador: cuatro luces que se corren despacio. */
const LUCES = [
  { c: '#e08a55', s: { width: '62%', height: '78%', right: '2%', top: '2%' }, x: '-34%', y: '14%', d: 15 },
  { c: '#f4c9a0', s: { width: '58%', height: '70%', left: '4%', top: '34%' }, x: '26%', y: '-16%', d: 19 },
  { c: '#c9673a', s: { width: '46%', height: '60%', right: '14%', bottom: '4%', opacity: 0.55 }, x: '-18%', y: '-10%', d: 23 },
  { c: '#fbeedd', s: { width: '50%', height: '50%', left: '8%', top: '4%' }, x: '14%', y: '18%', d: 27 },
]
/** Los mismos lugares, con otra luz: el color de la tarjeta ya dice que algo pasó (Lau, 30/12). */
const TONOS = {
  normal: LUCES.map((l) => l.c),
  problema: ['#dd6a4e', '#f4bba6', '#b8402d', '#fbe4d9'],
  apagado: ['#b9a58c', '#dccdb8', '#94816b', '#f7f0e5'],
}
export function Aurora({ tono = 'normal' }: { tono?: keyof typeof TONOS }) {
  const quieto = useReducedMotion()
  return (
    <span aria-hidden className="absolute inset-0 -z-10">
      <span className="absolute inset-[-30%] blur-[34px]">
        {LUCES.map((l, i) => (
          <motion.span
            key={l.c}
            className="absolute rounded-full"
            style={{ ...l.s, background: TONOS[tono][i] }}
            animate={quieto ? undefined : { x: l.x, y: l.y, scale: 1.15 }}
            transition={{ duration: l.d, ease: 'easeInOut', repeat: Infinity, repeatType: 'reverse' }}
          />
        ))}
      </span>
      <span className="absolute inset-0 opacity-40 mix-blend-soft-light [background-size:120px_120px]" style={{ backgroundImage: `url(${grano})` }} />
    </span>
  )
}

/** La tarjeta de los cien fundadores: para invitar, para el que ya se anotó y para el que ya lo es. */
export function TarjetaFundador({ plan, empresa, titulo, bajada, pie, tuyo = false, beneficio, grande = false }: { /** Al lado del pago, en la compu: ocupa todo el alto. */ grande?: boolean; /** Qué gana: su precio contra el del resto y cuánto ahorra en el año. */ beneficio?: Periodo; plan: MiPlan; empresa: string; titulo?: string; bajada?: string; pie?: React.ReactNode; tuyo?: boolean }) {
  const ocupados = 100 - plan.lugares_libres
  const numero = plan.fundador_numero
  const suyo = tuyo && numero !== null
  return (
    <section aria-label="Fundadores de Troppero" className={cn('relative isolate overflow-hidden rounded-[20px] bg-[#f3d9c2] px-[var(--pa)] pt-[18px] pb-2.5 text-[#2a140a] text-center [--pa:18px] flex flex-col md:rounded-[24px] md:pt-6 md:pb-5 md:[--pa:26px]', grande && 'h-full')}>
      <Aurora />
      {titulo && <h2 className="titulo-display text-[30px] leading-[1.02] max-[375px]:text-[26px] md:text-[34px]">{titulo}</h2>}
      {bajada && <p className="mt-1.5 text-[clamp(11.5px,3.75vw,16px)] leading-tight font-medium tracking-[-0.01em] text-balance text-[#4a2411]">{bajada}</p>}
      {beneficio && <Beneficio plan={plan} periodo={beneficio} centro />}
      <div className={cn('mt-4 mb-2.5', grande && 'flex flex-1 flex-col justify-center pt-3.5 pb-2')}>
        {!suyo && titulo && plan.lugares_libres > 0 && plan.fundador_numero === null && (
          <p className="mb-2 flex items-center justify-center gap-3 text-left text-[#4a2411]" aria-label={`${plan.lugares_libres === 1 ? 'Queda 1 lugar' : `Quedan ${plan.lugares_libres} lugares`} de 100`}>
            <b className="titulo-display text-[46px] !leading-[0.9] tabular-nums text-[#2a140a] md:text-[52px]"><LugaresQueQuedan libres={plan.lugares_libres} /></b>
            <span aria-hidden className="text-[15px] leading-tight font-medium md:text-[16px]">
              <b className="block text-[17px] font-extrabold text-[#2a140a] md:text-[18px]">{plan.lugares_libres === 1 ? 'lugar libre' : 'lugares libres'}</b>
              de los 100 de fundador
            </span>
          </p>
        )}
        {suyo ? (
          <>
            {/* El mismo dibujo del plan al día (Lau, 29/12: «unificar»). */}
            <h3 className="titulo-display text-[23px] !leading-tight max-[340px]:text-[20px]">El lugar {numero} es tuyo</h3>
            <p className="mt-0.5 mb-3 text-[15.5px] leading-snug font-medium">Siempre vas a pagar 25% menos</p>
            <LosCien lugar={numero} ocupados={ocupados} suyo etiqueta={`${empresa} es el fundador ${numero} de 100`} />
          </>
        ) : (
          /* En la compu toma el alto que quede: apretadas en el medio de un hueco se veían mal (Lau, 28/12). */
          <div className={cn(grande && 'relative max-h-[168px] min-h-[124px] flex-1')}>
            <Grilla lugar={ocupados + 1} ocupados={ocupados} tuyo={false} alto={grande ? 'llena' : 104} etiqueta={`${ocupados} de 100 lugares ocupados`} />
          </div>
        )}
      </div>
      {pie}
    </section>
  )
}
/**
 * Por qué conviene ser fundador, en números, según cómo elija pagar: su precio contra el normal
 * por lo mismo (el año, contra el año), en pesos, que es lo que se le cobra. «El resto paga»
 * confundía (Lau, 26/12). Sin cotización, en dólares. `enCaja`: en el celular va pegado a las opciones,
 * para que el cambio se vea al tocarlas (Lau, 23/12).
 */
export function Beneficio({ plan, periodo, enCaja = false, nota, centro = false }: { /** En la tarjeta de fundador va todo al medio. */ centro?: boolean; /** En vez del detalle del ahorro. */ nota?: React.ReactNode; plan: MiPlan; periodo: Periodo; enCaja?: boolean }) {
  const ahorro = desgloseDelAhorro(plan, periodo)
  const anio = periodo === 'anio'
  if (plan.mensual_usd >= plan.mensual_lista_usd) return null
  const [suyo, normal] = anio ? [plan.anual, plan.anual_lista] : [plan.mensual, plan.mensual_lista]
  const enPesos = suyo !== null && normal !== null
  const formato = enPesos ? pesos : (n: number) => `USD ${dolares(n)}`
  const tachado = <span className="line-through decoration-[#b85c2e] decoration-2"><Cuenta valor={enPesos ? normal : anio ? plan.anual_lista_usd : plan.mensual_lista_usd} formato={formato} /></span>
  // En el celular su precio ya está grande arriba: acá sólo lo que se ahorra.
  if (enCaja)
    return (
      <div className="mt-2.5 rounded-[18px] bg-[linear-gradient(110deg,#fbeedd,#f4cfae)] px-4 py-3 text-[#2a140a]">
        <p className="flex items-baseline justify-between gap-3 text-[14.5px] font-medium text-[#4a2411] max-[340px]:text-[13.5px]">
          Precio normal <b className="text-[17px] font-bold whitespace-nowrap">{tachado}</b>
        </p>
        {ahorro !== null && (
          <>
            <p className="mt-1 flex items-baseline justify-between gap-3 text-[14.5px] font-bold max-[340px]:text-[13.5px]">
              Ahorrás en el año <b className="titulo-display text-[22px] !leading-tight whitespace-nowrap text-principal"><Cuenta valor={ahorro.total} formato={pesos} /></b>
            </p>
            {ahorro.regalo > 0 && <p className="mt-0.5 text-right text-[13.5px] text-[#4a2411]">Con tus 2 meses gratis</p>}
          </>
        )}
      </div>
    )
  return (
    <div
      className={cn('rounded-[18px] px-4 py-3 text-[#2a140a]', 'mt-4 shrink-0 bg-[#fffaf2]/75 shadow-[inset_0_0_0_1px_rgb(255_250_242/.9)] md:px-5 md:py-3.5')}
    >
      <p className="text-[15px] leading-tight font-medium text-[#4a2411] xl:text-[16px]">
        Precio normal <b className="ml-0.5 text-[17px] font-bold whitespace-nowrap xl:text-[18px]">{tachado}</b>
      </p>
      <p className={cn('mt-1.5 flex flex-wrap items-baseline gap-x-2 text-[15px] font-semibold text-[#4a2411] xl:text-[16px]', centro && 'justify-center')}>
        <b className="titulo-display text-[32px] !leading-none whitespace-nowrap text-principal xl:text-[40px]"><Cuenta valor={enPesos ? suyo : anio ? plan.anual_usd : plan.mensual_usd} formato={formato} /></b>
        <Cruce k={periodo}>{anio ? 'por año' : 'por mes'}</Cruce>
      </p>
      {ahorro !== null && (
        <div className="mt-2.5 border-t border-[#5a2410]/15 pt-2.5 text-[15px] leading-snug font-medium xl:text-[16px]">
          Ahorrás <b className="font-extrabold"><Cuenta valor={ahorro.total} formato={pesos} /></b> en el año
          <Cruce k={periodo} className="mt-0.5 text-[13.5px] text-[#4a2411] max-[340px]:text-[12.5px] xl:text-[14px]">
            {nota ? nota : ahorro.regalo > 0 ? <>Incluye tus 2 meses gratis: {pesos(ahorro.regalo)}</> : <>{pesos(Math.round(ahorro.fundador / 12))} menos cada mes</>}
          </Cruce>
        </div>
      )}
      {/* Sin cotización no hay ahorro en pesos que contar, pero los lugares sí. */}
      {ahorro === null && nota && <div className="mt-2.5 border-t border-[#5a2410]/15 pt-2.5 text-[14px]">{nota}</div>}
    </div>
  )
}

/** Un número de la cuenta atrás: al cambiar, el nuevo cae en su lugar. */
function Digito({ n, quieto, chica }: { n: number; quieto: boolean; chica: boolean }) {
  return (
    <span className={cn('titulo-display block overflow-hidden tabular-nums', chica ? 'h-[22px] text-[17px] !leading-[22px]' : 'h-[26px] text-[22px] !leading-[26px] md:h-[32px] md:text-[28px] md:!leading-[32px]')}>
      <motion.span key={n} className="block" initial={quieto ? false : { y: '-70%', opacity: 0 }} animate={{ y: 0, opacity: 1 }} transition={{ duration: 0.28, ease: 'easeOut' }}>
        {String(n).padStart(2, '0')}
      </motion.span>
    </span>
  )
}

/** Días, horas, minutos y segundos, sobre fondo oscuro. `chica`: en el aviso del Inicio. */
export function Casillas({ falta, className, chica = false }: { falta: { n: number; u: string }[]; className?: string; chica?: boolean }) {
  const quieto = !!useReducedMotion()
  return (
    <div role="timer" aria-label={`Faltan ${falta.slice(0, 3).map((x) => `${x.n} ${x.u}`).join(', ')}`} className={cn('grid grid-cols-4', chica ? 'shrink-0 gap-1 max-[374px]:grid-cols-3' : 'gap-2', className)}>
      {falta.map((x, i) => (
        <span key={i} aria-hidden className={cn('text-center', chica ? 'w-[42px] rounded-[10px] pt-0.5 pb-1 md:w-[50px]' : 'rounded-xl px-1 pt-1 pb-1.5', i === 3 ? 'bg-principal' : 'bg-white/10', chica && i === 3 && 'max-[374px]:hidden')}>
          <Digito n={x.n} quieto={quieto} chica={chica} />
          <span className={cn('block leading-none font-medium text-[#fff3e6]/85', chica ? 'text-[12px]' : 'text-[13px]')}>{x.u}</span>
        </span>
      ))}
    </div>
  )
}

/** La última chance del precio de fundador, con la cuenta en pausa: cuánto falta para perderlo. */
export function UltimaChance({ hasta, className }: { hasta: string; className?: string }) {
  const falta = useCuentaAtras(hasta)
  return (
    <section aria-label="Hasta cuándo tenés el precio de fundador" className={cn('rounded-[18px] bg-[#2a140a] px-4 py-3.5 text-center text-[#fff3e6]', className)}>
      <p className="text-[16px] leading-tight font-bold xl:text-[17px]">{falta ? 'Perdés el descuento en' : `Tenés hasta el ${fecha.corta(hasta)}`}</p>
      {falta && <Casillas falta={falta} className="mt-2.5" />}
    </section>
  )
}

/** El reloj: la cuenta se pausa, lo cargado queda. En la prueba, antes de la última semana, la barra. */
export function TerminaLaPrueba({ hasta, suelta = false }: { hasta: string; /** En el celular va sola, arriba de todo. */ suelta?: boolean }) {
  const falta = useCuentaAtras(hasta)
  // Llegó a cero con la pantalla abierta: el plan se vuelve a pedir solo (useAlVencer).
  if (!falta && diasHasta(hasta) === 0) return null
  // Falta más de una semana: sin reloj ni apuro. Lo que frena al que quiere pagar ya es perder los días gratis.
  if (!falta) return <DiasQueQuedan hasta={hasta} periodo="prueba" que={['día gratis', 'días gratis']} suelta={suelta}>Suscribite ahora y los usás igual</DiasQueQuedan>
  return (
    <section aria-label="Cuándo se pausa tu cuenta" className={cn('rounded-[18px] bg-[#2a140a] px-4 py-3.5 text-center text-[#fff3e6]', suelta ? 'md:text-left rounded-[20px] md:grid md:grid-cols-[1fr_minmax(0,400px)] md:items-center md:gap-x-6 md:rounded-[24px] md:px-6 md:py-4' : 'shrink-0')}>
      <p className={cn('flex items-start justify-center gap-2 self-end text-[16px] leading-tight font-bold max-xl:text-[15.5px] md:max-xl:text-[14.5px] xl:text-[17px]', suelta && 'md:justify-start')}>
        <svg aria-hidden viewBox="0 0 20 20" className="size-5 shrink-0">
          <circle cx="10" cy="10" r="9" fill="none" stroke="#ecc46a" strokeWidth="1.8" />
          <path d="M7.7 6.6v6.8M12.3 6.6v6.8" stroke="#ecc46a" strokeWidth="2.2" strokeLinecap="round" />
        </svg>
        <span className="text-balance">Tu cuenta se pausa el {fecha.corta(hasta)}</span>
      </p>
      <Casillas falta={falta} className={cn('mt-2.5', suelta && 'md:col-start-2 md:row-span-2 md:row-start-1 md:mt-0')} />
      <p className={cn('mt-2.5 text-[14px] leading-snug text-[#fff3e6]/85', suelta && 'md:mt-1 md:self-start md:pl-7 md:text-[15px]')}>Lo que cargaste queda guardado.</p>
    </section>
  )
}

/**
 * Los días que tiene por delante, sin apuro. Para decir «se te termina» hay dos dibujos y nada más (Lau, 29/12):
 * esta barra mientras queda tiempo, y el reloj cuando la cuenta está por pausarse.
 */
export function DiasQueQuedan({ hasta, periodo, que = ['día', 'días'], suelta = false, children }: { hasta: string; /** Qué se está terminando. */ periodo: 'prueba' | 'mes' | 'anio'; que?: [uno: string, varios: string]; suelta?: boolean; children: React.ReactNode }) {
  const n = diasHasta(hasta)
  const cuantos = `${n} ${que[n === 1 ? 0 : 1]}`
  const r = recorrido(hasta, periodo)
  const punta = periodo === 'anio' ? fecha.mesAnio : fecha.corto
  return (
    <section aria-label={`Te quedan ${cuantos}`} className={cn(PANEL, 'px-4 py-3.5 text-center text-[14.5px] leading-snug font-medium text-[#4a2411] xl:text-[15px]', suelta ? 'rounded-[20px]' : 'shrink-0 rounded-[18px]')}>
      {n === 1 ? 'Te queda' : 'Te quedan'}
      <b className="titulo-display my-0.5 block text-[27px] !leading-[1.1] text-principal xl:text-[30px]">{cuantos}</b>
      <div className="mx-auto mt-4 mb-2.5 max-w-[420px]"><Camino parte={r.parte} desde={r.empezo ? punta(r.inicio.toISOString()) : undefined} hasta={punta(hasta)} /></div>
      {children}
    </section>
  )
}

/**
 * La única decisión: por mes o por año (Lau, 23/12). Cada opción muestra UN número, el que se paga,
 * en pesos. Sin precios tachados ni dólares al lado: el descuento y el dólar van abajo, en palabras.
 */
export function CajaPago({ plan, periodo, onPeriodo, ancha = false, compu = false, titulo, bajada, sinBeneficio = false, children }: { /** Lo que ahorra ya está dicho arriba. */ sinBeneficio?: boolean; titulo?: string; bajada?: string;  compu?: boolean; /** Sola en la compu: las opciones de un lado y el pago del otro. */ ancha?: boolean; plan: MiPlan; periodo: Periodo; onPeriodo?: (p: Periodo) => void; children?: React.ReactNode }) {
  const n = numeros(plan, periodo)
  const marca = useId()
  const enPesos = <EnPesos periodo={periodo} hayPesos={n.total !== null} />
  return (
    <section aria-label="Elegí cómo pagar" className={cn(CAJA, 'flex flex-col p-4 text-texto md:rounded-[24px] md:px-6 md:py-5', compu && !ancha && 'justify-between', ancha && 'grid grid-cols-2 items-center gap-8')}>
      <div>
      <h2 className="font-heading text-[21px] leading-tight font-extrabold tracking-[-0.015em] md:text-[24px]">{titulo ?? (onPeriodo ? 'Elegí cómo pagar' : 'Tu plan anual')}</h2>
      {bajada && <p className="mt-1 text-[15px] leading-snug text-texto-suave md:text-[16px]">{bajada}</p>}
      {onPeriodo ? (
        <div role="radiogroup" aria-label="Cómo pagar" className={cn('isolate mt-3.5 gap-2.5 md:gap-3', compu && !ancha ? 'grid grid-cols-2' : 'flex flex-col')}>
          {(['mes', 'anio'] as const).map((p) => (
            <Opcion key={p} marca={marca} parada={compu && !ancha} plan={plan} periodo={p} elegida={p === periodo} onElegir={() => onPeriodo(p)} />
          ))}
        </div>
      ) : (
        <PrecioDelAnio plan={plan} />
      )}
      {!compu && onPeriodo && !sinBeneficio && <Beneficio plan={plan} periodo={periodo} enCaja />}
      {ancha && enPesos}
      </div>
      {/* Cuánto y cuándo paga, en un solo recuadro: suelto quedaba flotando (Lau, 30/12). */}
      {compu && !ancha ? (
        <div className="mt-4 mb-4 flex flex-1 flex-col rounded-[20px] bg-[#fbf5ec] px-3 shadow-[inset_0_0_0_1px_#f1e6d8]">
          <div className="flex flex-1 items-center justify-center border-b border-[#efe3d4] py-3 [&>div]:mt-0">{enPesos}</div>
          <CuandoPagas plan={plan} periodo={periodo} compu className="flex flex-[2] flex-col justify-center py-4" />
        </div>
      ) : (
        <>
          {!ancha && enPesos}
          <CuandoPagas plan={plan} periodo={periodo} compu={compu} className={ancha ? undefined : 'mt-5 md:mt-4 md:mb-5'} />
        </>
      )}
      {children}
    </section>
  )
}

/** El año ya elegido: cuánto sale, contra qué, y los dos meses de regalo (Lau, 29/12: «muy vacío»). */
export function PrecioDelAnio({ plan }: { plan: MiPlan }) {
  const a = ahorroAlPasarAlAnio(plan)
  const usd = `USD ${dolares(plan.anual_usd)}`
  return (
    <div className="mt-3.5 rounded-[18px] bg-[#fdf6ef] px-4 pt-4 pb-3.5 shadow-[inset_0_0_0_2px_#b85c2e] md:px-5">
      <div className="flex flex-wrap items-end justify-between gap-x-3 gap-y-2">
        <p className="text-[15px] leading-tight font-medium md:text-[16px]">
          Un solo pago
          <b className="titulo-display mt-1.5 block text-[34px] !leading-none font-normal whitespace-nowrap max-[389px]:text-[29px] xl:text-[42px]">{plan.anual !== null ? pesos(plan.anual) : usd}</b>
        </p>
        {a && (
          <p className="text-right text-[14px] max-[389px]:flex max-[389px]:w-full max-[389px]:items-baseline max-[389px]:justify-between max-[389px]:[&>s]:mt-0 leading-tight text-texto-suave md:text-[15px]">
            12 pagos por mes
            <s className="mt-1.5 block text-[17px] leading-none font-bold decoration-[#b85c2e] decoration-2 md:text-[19px]">{pesos(a.doce)}</s>
          </p>
        )}
      </div>
      <DiezYDos className="mt-4" />
    </div>
  )
}

/** Que quede tranquilo: se le cobra en pesos (Lau, 28/12: simple y claro, sin recuadros ni etiquetas). */
function EnPesos({ periodo, hayPesos }: { periodo: Periodo; /** Hay cotización: el monto en pesos está a la vista. */ hayPesos: boolean }) {
  return (
    <div className="mt-4 flex items-center justify-center gap-3 text-[14px] leading-snug text-texto-suave md:mt-5 md:text-[15px]">
      <svg aria-hidden viewBox="0 0 32 32" className="size-8 shrink-0 rounded-full shadow-[0_0_0_1px_var(--borde)]">
        <path d="M0 0h32v32H0z" fill="#fff" />
        <path d="M0 0h32v10.500H0zM0 21.500h32V32H0z" fill="#74acdf" />
        <circle cx="16" cy="16" r="3" fill="#e9a820" />
      </svg>
      <p>
        <b className="block text-[15.5px] leading-tight text-texto md:text-[16px]">Pagás en pesos, no en dólares</b>
        <Cruce k={`${periodo}${hayPesos}`}>{!hayPesos ? 'El monto lo ves antes de pagar' : periodo === 'anio' ? 'Al tipo de cambio de hoy' : 'El monto sigue al tipo de cambio'}</Cruce>
      </p>
    </div>
  )
}

/** Lo que une un paso con el que sigue. */
const HILO = 'absolute rounded-full bg-[#f1ddcb]'

/** El dibujo de cada paso, en un círculo claro: la tarjeta, el día del pago o que se renueva. */
function DibujoPaso({ icono, dia }: { icono: 'tarjeta' | 'dia' | 'renueva'; dia?: React.ReactNode }) {
  return (
    <span aria-hidden className="grid size-11 shrink-0 place-items-center rounded-full bg-[linear-gradient(180deg,#fdf1e6,#f8e0ce)] text-[#a34a1c] shadow-[inset_0_0_0_1px_#f3d8c3,0_4px_8px_-4px_rgb(150_66_24/.35)]">
      <svg viewBox="0 0 24 24" className="size-[23px]" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round">
        {icono === 'tarjeta' && <path d="M5.500 5.500h13A2.500 2.500 0 0 1 21 8v8a2.500 2.500 0 0 1-2.500 2.500h-13A2.500 2.500 0 0 1 3 16V8a2.500 2.500 0 0 1 2.500-2.500ZM3 10h18M6.500 14.800h3.500" />}
        {icono === 'renueva' && <path d="M4.500 11a7.600 7.600 0 0 1 13.400-4L20 9.200M20 4.800v4.400h-4.400M19.500 13a7.600 7.600 0 0 1-13.400 4L4 14.800M4 19.200v-4.400h4.400" />}
        {icono === 'dia' && <path d="M6 4.500h12A2.500 2.500 0 0 1 20.500 7v11a2.500 2.500 0 0 1-2.500 2.500H6A2.500 2.500 0 0 1 3.500 18V7A2.500 2.500 0 0 1 6 4.500ZM3.500 9h17M8 2.800v3M16 2.800v3" />}
        {icono === 'dia' && (dia ? <text x="12" y="17.900" textAnchor="middle" fontSize="8.500" fontWeight="800" fill="currentColor" stroke="none">{dia}</text> : <path d="m9 14.500 2.200 2.200 4-4.200" />)}
      </svg>
    </span>
  )
}

/** Qué paga hoy, qué paga después y cuándo (Lau, 28/12). En la compu, de izquierda a derecha. */
function CuandoPagas({ plan, periodo, compu, className }: { plan: MiPlan; periodo: Periodo; compu: boolean; className?: string }) {
  const { total } = numeros(plan, periodo)
  const usd = `USD ${dolares(periodo === 'anio' ? plan.anual_usd : plan.mensual_usd)}`
  const monto = total !== null ? pesos(total) : usd
  const desde = primerCobro(plan, periodo)
  const dia = desde && fecha.cerca(desde)
  // Con la prueba larga por delante, el año empieza cuando termina: se dice hasta qué día le dura.
  // Al que renueva le pasa lo mismo: el nuevo arranca cuando termina el que tiene.
  const arranca = plan.estado === 'prueba' ? (plan.prueba_hasta && diasHasta(plan.prueba_hasta) >= 7 ? plan.prueba_hasta : null) : plan.estado === 'pausada' ? null : plan.pagado_hasta
  const finDelAnio = arranca && new Date(new Date(arranca).setFullYear(new Date(arranca).getFullYear() + 1)).toISOString()
  const cadaMes = { icono: 'renueva' as const, cuando: 'Cada mes', que: 'Cancelás cuando quieras', cuanto: 'Se renueva solo' }
  const pasos =
    periodo === 'anio'
      ? [{ icono: 'tarjeta' as const, cuando: 'Hoy', que: 'Un solo pago', cuanto: monto }, { icono: 'dia' as const, cuando: finDelAnio ? (compu ? fecha.larga : fecha.cortoAnio)(finDelAnio) : 'En un año', que: 'No se renueva solo', cuanto: 'Vos decidís' }]
      : dia
        ? [{ icono: 'tarjeta' as const, cuando: 'Hoy', que: 'Sólo dejás la tarjeta', cuanto: '$0' }, { icono: 'dia' as const, cuando: dia.charAt(0).toUpperCase() + dia.slice(1), que: plan.pagado_hasta ? 'Tu próximo pago' : 'Tu primer pago', cuanto: monto }, cadaMes]
        : [{ icono: 'tarjeta' as const, cuando: 'Hoy', que: plan.estado === 'pago_pendiente' || plan.pagado_hasta ? 'Pagás este mes' : 'Pagás el primer mes', cuanto: monto }, cadaMes]
  return (
    <div className={className}>
      <Cruce k={`${periodo}${pasos.length}`}>
        <ol aria-label="Qué pagás y cuándo" className={cn('flex', compu ? 'gap-2 text-center' : 'flex-col gap-4')}>
          {pasos.map((p, i) => {
            const ultimo = i === pasos.length - 1
            const redondel = <DibujoPaso icono={p.icono} dia={desde ? fecha.dia(desde) : undefined} />
            return compu ? (
              <li key={p.cuando} className="relative flex min-w-0 flex-1 flex-col items-center text-[14px] leading-snug text-texto-suave">
                {redondel}
                {!ultimo && <span aria-hidden className={cn(HILO, 'top-[21px] right-[calc(-50%+22px)] left-[calc(50%+30px)] h-[2px]')} />}
                <span className="mt-2 block">{p.cuando}</span>
                <b className="block font-heading text-[18px] leading-tight font-extrabold text-texto xl:text-[19px]">{p.cuanto}</b>
                {p.que}
              </li>
            ) : (
              <li key={p.cuando} className="relative flex items-center gap-3 text-[13.5px] leading-snug text-texto-suave max-[340px]:gap-2">
                {redondel}
                {!ultimo && <span aria-hidden className={cn(HILO, 'top-[calc(50%+25px)] -bottom-[13px] left-[21px] w-[2px]')} />}
                <span className="min-w-0 flex-1"><b className="block text-[15.5px] leading-tight text-texto">{p.icono === 'renueva' ? p.cuanto : p.cuando}</b>{p.que}</span>
                {/* Sin monto que mostrar, manda «Se renueva solo» y el cada cuánto va al costado. */}
                {p.icono === 'renueva' ? <span className="shrink-0 text-[14px] font-medium whitespace-nowrap">{p.cuando}</span> : <b className="shrink-0 font-heading text-[16px] leading-tight font-extrabold whitespace-nowrap text-texto">{p.cuanto}</b>}
              </li>
            )
          })}
        </ol>
      </Cruce>
    </div>
  )
}

function Regalo() {
  return (
    <span className="inline-flex h-8 shrink-0 items-center gap-1.5 rounded-full bg-[linear-gradient(135deg,#f6dc98,#ecc46a_62%,#e6b551)] pr-3 pl-2 text-[14px] font-extrabold whitespace-nowrap text-[#3d2208] shadow-[0_4px_10px_-4px_rgb(160_110_20/.6)] md:text-[15px]">
      <svg aria-hidden viewBox="0 0 20 20" className="size-[18px]" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinejoin="round" strokeLinecap="round">
        <path d="M3 7.5h14v3H3zM4.3 10.500v6h11.400v-6M10 7.500v9M10 7.500C8 7.500 5.800 6.600 6.200 4.700 6.600 3 9.200 3.400 10 7.500ZM10 7.500c2 0 4.200-.9 3.800-2.800C13.400 3 10.800 3.400 10 7.500Z" />
      </svg>
      2 meses gratis
    </span>
  )
}

/** Los doce meses del año: diez que paga y dos que van de regalo. */
function DosDeRegalo() {
  return (
    <span className="flex w-full items-center gap-1">
      {Array.from({ length: 10 }, (_, i) => (
        <span key={i} aria-hidden className="h-2.5 flex-1 rounded-[4px] bg-[#7a3a1c]/20" />
      ))}
      <Regalo />
    </span>
  )
}

/** Una forma de pagar: cómo se llama y cuánto sale. Nada más. */
function Opcion({ plan, periodo, elegida, onElegir, marca, parada = false }: { /** El recuadro elegido es uno solo y viaja de una opción a la otra. */ marca: string; /** En la compu van lado a lado: el precio debajo del nombre. */ parada?: boolean; plan: MiPlan; periodo: Periodo; elegida: boolean; onElegir?: () => void }) {
  const anio = periodo === 'anio'
  const { total } = numeros(plan, periodo)
  const quieto = useReducedMotion()
  const usd = `USD ${dolares(anio ? plan.anual_usd : plan.mensual_usd)}`
  const redondel = onElegir && (
    <span aria-hidden className={cn('grid size-6 shrink-0 place-items-center rounded-full', 'transition-colors duration-300', elegida ? 'bg-principal' : 'shadow-[inset_0_0_0_2px_var(--borde)]')}>
      <motion.span className="size-2.5 rounded-full bg-white" initial={false} animate={{ scale: elegida ? 1 : 0 }} transition={quieto ? { duration: 0 } : RESORTE} />
    </span>
  )
  const nombre = <span className="text-[17px] font-bold whitespace-nowrap md:text-[18px]">{anio ? 'Por año' : 'Por mes'}</span>
  const precio = <b className="titulo-display block text-[28px] !leading-none whitespace-nowrap max-[375px]:text-[24px] xl:text-[34px]">{total !== null ? pesos(total) : usd}</b>
  const enDolares = total !== null && <span className="block text-[15px] leading-none font-semibold text-texto-suave md:text-[16px]">{usd}</span>
  const recuadro = elegida && (
    <motion.span
      aria-hidden
      layoutId={`${marca}-elegida`}
      className="absolute inset-0 -z-10 bg-[#fdf6ef]"
      style={{ borderRadius: 18, boxShadow: 'inset 0px 0px 0px 2px #b85c2e' }}
      transition={quieto ? { duration: 0 } : { type: 'spring', visualDuration: 0.4, bounce: 0.12 }}
    />
  )
  const dentro = parada ? (
    <>
      {recuadro}
      <span className="flex w-full items-center gap-2.5">
        {redondel}
        {nombre}
      </span>
      {precio}
      <span className="flex min-h-8 w-full flex-wrap items-center justify-between gap-2">
        {enDolares}
        {anio && <Regalo />}
      </span>
    </>
  ) : (
    <>
      {recuadro}
      <span className="flex w-full items-center gap-3 md:gap-4">
        {redondel}
        <span className="min-w-0 flex-1">{nombre}</span>
        <span className="flex flex-col items-end gap-1.5">
          {precio}
          {enDolares}
        </span>
      </span>
      {anio && <DosDeRegalo />}
    </>
  )
  const forma = cn(
    'relative isolate flex min-h-[78px] w-full flex-col gap-3 rounded-[18px] px-3.5 py-3 text-left text-texto transition-shadow md:px-5',
    parada ? 'justify-start' : 'justify-center',
    'shadow-[inset_0_0_0_1.5px_var(--borde)]',
    // La que se deja va adelante: el recuadro que viaja pasa por atrás de su texto.
    elegida ? 'z-0' : 'z-10 hover:bg-superficie-hundida/40',
  )
  if (!onElegir) return <div className={forma}>{dentro}</div>
  return <button type="button" role="radio" aria-checked={elegida} onClick={onElegir} className={forma}>{dentro}</button>
}

/** El botón que paga: a qué te sumás y la flecha. Sin candado: daba a quedar
 *  preso (Lau, 23/12). Cada tanto le pasa una luz que empuja la flecha (`.boton-pagar`). El monto va cerca. */
export function BotonPagar({ texto, monto, accion, onClick, grande }: { /** En la compu: lo más llamativo de la pantalla. */ grande?: boolean; texto: string; monto: number | null; accion?: Accion; onClick?: () => void }) {
  return (
    <BotonPrincipal
      icono="Siguiente"
      // En el celular el botón dice con quién se paga (Lau, 28/12); en pantallas muy chicas, sólo las manos.
      sello={grande ? undefined : <span className="block overflow-hidden max-[360px]:w-[29px]"><img src={mercadoPago} alt="" className="h-5 max-w-none" /></span>}
      accion={accion}
      onClick={onClick}
      className={cn('boton-pagar', RELIEVE, grande ? 'h-[70px] pr-3 pl-8 text-[21px] max-xl:pl-6 max-xl:text-[18px]' : 'h-[62px] pl-6 text-[17.5px] max-[340px]:pl-5 max-[340px]:text-[16px]')}
      aria-label={monto !== null ? `${texto}, ${pesos(monto)}` : undefined}
    >
      <Cruce k={texto}>{texto}</Cruce>
    </BotonPrincipal>
  )
}
/** Qué lo cuida al pagar: su tarjeta y los diez días. En el celular, una sola tarjeta de dos renglones. */
export function Confianza({ compu = false, primerPago, yaPago = false }: { /** Ya usa Troppero hace rato: no tiene nada que probar. */ yaPago?: boolean; compu?: boolean; /** Cuándo se le cobra. Null: hoy. */ primerPago?: string | null }) {
  // Los diez días corren desde que contrata: si el primer cobro cae después, no lo cubren y no se prometen.
  const lejos = primerPago && diasHasta(primerPago) > 10 ? primerPago : null
  return (
    <ul className={compu ? 'mt-2 grid w-full grid-cols-2 gap-3' : cn(CAJA, 'w-full divide-y divide-borde/70 px-4')}>
      <Garantia compu={compu} dibujo={compu ? <img src={mercadoPago} alt="Mercado Pago" className="h-[24px] xl:h-[27px]" /> : <TarjetaSegura />} titulo="Pago seguro">No vemos tu tarjeta</Garantia>
      {lejos ? (
        <Garantia compu={compu} dibujo={<HojaChica dia={fecha.dia(lejos)} />} titulo={yaPago ? 'Hoy no pagás nada' : '¿No te convence?'}>{yaPago ? `Recién el ${fecha.diaMes(lejos)}` : 'Cancelás antes y no pagás'}</Garantia>
      ) : (
        <Garantia compu={compu} dibujo={<HojaChica dia="10" vuelve />} titulo={yaPago ? '10 días para arrepentirte' : '10 días para probar'}>{yaPago ? 'Y' : 'O'} te devolvemos la plata</Garantia>
      )}
    </ul>
  )
}
function Garantia({ compu, dibujo, titulo, children }: { compu: boolean; dibujo: React.ReactNode; titulo: string; children: React.ReactNode }) {
  return (
    <li className={cn('flex min-h-[64px] items-center text-left text-[14px] leading-snug text-texto-suave [&_img]:shrink-0', compu ? 'gap-3 rounded-[18px] px-3.5 py-2 shadow-[inset_0_0_0_1px_var(--borde)]' : 'min-h-[74px] flex-row-reverse justify-between gap-3 py-3')}>
      {dibujo}
      <span>
        <b className="block text-[15px] leading-tight text-texto">{titulo}</b>
        {children}
      </span>
    </li>
  )
}
export const Renglon = ({ children }: { children: React.ReactNode }) => <p className="flex min-h-[50px] items-center gap-3 border-t border-borde/70 px-4 py-2 text-[14.5px] leading-snug font-semibold text-texto md:px-[22px] md:text-[15.5px]">{children}</p>
/** Su lugar de fundador, cuando lo puede perder. */
export function TuLugar({ numero, titulo, children }: { numero: number | null; titulo: string; children: React.ReactNode }) {
  if (numero === null) return null
  return (
    <section className="flex items-center gap-3.5 rounded-[20px] bg-[radial-gradient(90%_160%_at_100%_0,#e59a68,#f3cda8_60%,#f8e2ca)] px-4 py-[13px] text-[#2a140a]">
      {/* El mismo que marca su lugar entre los cien. */}
      <svg aria-hidden viewBox="-18 -18 36 36" className="size-11 shrink-0"><circle r="16" fill="#b4521f" stroke="#fffaf2" strokeWidth="2.4" /><path d={PERSONA} transform="translate(0 .6) scale(1.42)" fill="#fffaf2" /></svg>
      <p className="text-[13.5px] leading-snug text-[#4a2411]">
        <b className="block text-[15px] text-[#2a140a]">{titulo}</b>
        {children}
      </p>
    </section>
  )
}

/** Qué pasa y cuándo, unido por el hilo. `hecho`: ese paso ya está. `ahora`: en ése estamos. */
export function Pasos({ pasos, grande = false }: { grande?: boolean; pasos: { titulo: string; texto: string; hecho?: boolean; ahora?: boolean }[] }) {
  const quieto = useReducedMotion()
  if (grande)
    return (
      <ol className="flex flex-col gap-5">
        {pasos.map((p, i) => (
          <li key={p.titulo} className="relative flex items-center gap-3.5 text-[14.5px] leading-snug text-[#4a2411] md:text-[15.5px]">
            <span aria-hidden className={cn('relative z-10 grid size-10 shrink-0 place-items-center rounded-full text-[16px] font-extrabold', p.hecho ? 'bg-estado-bien text-white' : p.ahora ? 'bg-principal text-white' : 'bg-[#f1ddcb] text-[#8f3d14]')}>
              {p.ahora && !quieto && <motion.i className="absolute inset-0 -z-10 rounded-full bg-principal" animate={{ scale: [1, 1.45], opacity: [0.35, 0] }} transition={{ duration: 2.4, repeat: Infinity, ease: 'easeOut' }} />}
              {p.hecho ? <svg viewBox="0 0 24 24" className="size-5" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round"><path d="m5 12.500 4.500 4.500L19 7.500" /></svg> : i + 1}
            </span>
            {i < pasos.length - 1 && <span aria-hidden className="absolute top-10 -bottom-5 left-[19px] w-[2px] bg-[#f1ddcb]" />}
            <p><b className="block text-[16px] leading-tight text-[#2a140a] md:text-[17px]">{p.titulo}</b>{p.texto}</p>
          </li>
        ))}
      </ol>
    )
  return (
    <ol className="flex flex-col gap-[18px]">
      {pasos.map((p, i) => (
        <li key={p.titulo} className={cn('relative pl-[30px]', SUAVE)}>
          <span aria-hidden className={cn('absolute top-[3px] left-0 z-10 size-[13px] rounded-full shadow-[inset_0_0_0_2px_var(--principal)]', p.hecho ? 'bg-principal' : 'bg-superficie')} />
          {i < pasos.length - 1 && <span aria-hidden className="absolute top-[18px] bottom-[-22px] left-[6px] w-[1.5px] bg-[#e0c3aa]" />}
          <b className="block text-[15px] text-texto">{p.titulo}</b>
          {p.texto}
        </li>
      ))}
    </ol>
  )
}

export function Etiqueta({ tono, children }: { tono: 'atencion' | 'problema'; children: React.ReactNode }) {
  return (
    <span className={cn('inline-flex items-center gap-[7px] rounded-full py-[5px] pr-3 pl-2.5 text-[13px] font-bold', tono === 'atencion' ? 'bg-estado-atencion-suave text-estado-atencion-texto' : 'bg-estado-problema-suave text-estado-problema-texto')}>
      <span className="size-[7px] rounded-full bg-current" />
      {children}
    </span>
  )
}

export function BotonBlanco({ children, whatsapp, className, ...p }: React.ButtonHTMLAttributes<HTMLButtonElement> & { whatsapp?: boolean }) {
  return (
    <button type="button" {...p} className={cn('inline-flex h-[52px] w-full items-center justify-center gap-2 rounded-full bg-superficie px-4 text-[15.5px] font-bold text-texto shadow-[inset_0_0_0_1.5px_var(--borde)] active:bg-superficie-hundida/60 disabled:opacity-60', className)}>
      {whatsapp && <LogoWhatsapp className="size-[18px] text-[#1fae55]" />}
      {children}
    </button>
  )
}
