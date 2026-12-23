/** Las piezas de la pantalla de Plan (TASK-083, maqueta aprobada por Lau el 22/12). */
import { useId } from 'react'
import { motion, useReducedMotion } from 'framer-motion'
import grano from '@/assets/tropero/grano.png'
import mercadoPago from '@/assets/tropero/mercado-pago.svg'
import { LogoWhatsapp } from '@/components/tropero/aviso-partes'
import { BotonPrincipal } from '@/components/tropero/boton'
import { Icono, type NombreIcono } from '@/components/tropero/icono'
import type { Accion } from '@/components/tropero/use-accion'
import { cn } from '@/lib/utils'
import { pesos } from '../reglas'
import { RESORTE } from '@/lib/animacion'
import { Cruce, Cuenta } from './cambio'
import { Grilla } from './grilla'
import { useCuentaAtras } from './use-cuenta-atras'
import { ahorroAlPasarAlAnio, desgloseDelAhorro, dolares, fecha, numeros, type MiPlan, type Periodo } from './momento'

export const CAJA = 'rounded-[20px] bg-superficie shadow-[inset_0_0_0_1px_var(--borde)]'
const TRIGO = 'bg-[linear-gradient(135deg,#f6dc98,#ecc46a_62%,#e6b551)] shadow-[inset_0_0_0_1px_rgb(201_150_47/.4)]'
export const SUAVE = 'text-[13.5px] leading-snug text-texto-suave'

/** Una fila que se toca: ícono, qué es y la flecha. */
export function FilaPlan({ icono, whatsapp, detalle, children, onClick }: { icono?: NombreIcono; whatsapp?: boolean; /** Sólo en la compu, que tiene lugar. */ detalle?: string; children: React.ReactNode; onClick: () => void }) {
  return (
    <button type="button" onClick={onClick} className="flex min-h-[52px] w-full items-center gap-3 px-3.5 py-2.5 text-left hover:bg-superficie-hundida/40 active:bg-superficie-hundida/60 md:min-h-[68px] md:gap-4 md:px-5">
      <span className={cn('grid size-8 shrink-0 place-items-center rounded-full md:size-10', whatsapp ? 'bg-[#e3f3e4] text-[#1fae55]' : 'bg-superficie-hundida text-texto')}>
        {whatsapp ? <LogoWhatsapp className="size-[18px]" /> : <Icono nombre={icono!} tamano={16} />}
      </span>
      <span className="min-w-0 flex-1 text-[15px] font-semibold text-texto md:text-[16px]">
        {children}
        {detalle && <span className="hidden text-[14px] font-normal text-texto-suave md:block">{detalle}</span>}
      </span>
      <Icono nombre="Siguiente" tamano={16} className="shrink-0 text-texto-suave/60" />
    </button>
  )
}
export const Filas = ({ children }: { children: React.ReactNode }) => <div className={cn(CAJA, 'divide-y divide-borde/70 overflow-hidden')}>{children}</div>

/** La aurora de la tarjeta de fundador: cuatro luces que se corren despacio. */
const LUCES = [
  { c: '#e08a55', s: { width: '62%', height: '78%', right: '2%', top: '2%' }, x: '-34%', y: '14%', d: 15 },
  { c: '#f4c9a0', s: { width: '58%', height: '70%', left: '4%', top: '34%' }, x: '26%', y: '-16%', d: 19 },
  { c: '#c9673a', s: { width: '46%', height: '60%', right: '14%', bottom: '4%', opacity: 0.55 }, x: '-18%', y: '-10%', d: 23 },
  { c: '#fbeedd', s: { width: '50%', height: '50%', left: '8%', top: '4%' }, x: '14%', y: '18%', d: 27 },
]
export function Aurora() {
  const quieto = useReducedMotion()
  return (
    <span aria-hidden className="absolute inset-0 -z-10">
      <span className="absolute inset-[-30%] blur-[34px]">
        {LUCES.map((l) => (
          <motion.span
            key={l.c}
            className="absolute rounded-full"
            style={{ ...l.s, background: l.c }}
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
    <section aria-label="Fundadores de Troppero" className={cn('relative isolate overflow-hidden rounded-[20px] bg-[#f3d9c2] px-[var(--pa)] pt-[18px] pb-3.5 text-[#2a140a] [--pa:18px] flex flex-col md:rounded-[24px] md:pt-6 md:pb-5 md:[--pa:26px]', grande && 'h-full')}>
      <Aurora />
      {titulo && <h2 className="titulo-display text-[30px] leading-[1.02] max-[375px]:text-[26px] md:text-[34px]">{titulo}</h2>}
      {bajada && <p className="mt-1.5 text-[16px] leading-tight font-medium text-[#4a2411]">{bajada}</p>}
      {suyo && (
        <div className={cn('flex items-center gap-3', titulo && 'mt-4')}>
          <p className="titulo-display text-[56px] leading-[0.9] whitespace-nowrap max-[375px]:text-[46px] md:text-[62px]">N° {numero}</p>
          <p className="min-w-0 leading-tight">
            <b className="block truncate font-heading text-[17px] font-extrabold">{empresa}</b>
            <span className="text-[13.5px] text-[#4a2411]">De 100 fundadores</span>
          </p>
        </div>
      )}
      {beneficio && <Beneficio plan={plan} periodo={beneficio} />}
      <div className={cn('my-2.5', grande && 'my-auto py-2')}>
        {!suyo && titulo && plan.lugares_libres > 0 && plan.fundador_numero === null && (
          <p className="mb-1 text-[16px] font-medium text-[#4a2411] md:text-[17px]">
            {plan.lugares_libres === 1 ? 'Queda ' : 'Quedan '}
            <b className="font-extrabold text-[#2a140a]">{plan.lugares_libres === 1 ? '1 lugar' : `${plan.lugares_libres} lugares`}</b> de 100
          </p>
        )}
        <Grilla
          lugar={suyo ? numero : ocupados + 1}
          ocupados={ocupados}
          tuyo={suyo}
          alto={grande ? 92 : 112}
          etiqueta={suyo ? `${empresa} es el fundador ${numero} de 100` : `${ocupados} de 100 lugares ocupados`}
        />
      </div>
      {pie}
    </section>
  )
}
export function AhorroFundador({ ahorro }: { ahorro: number | null }) {
  if (!ahorro) return null
  return (
    <p className="mt-3 flex items-baseline justify-between gap-3 border-t border-[#5a2410]/20 pt-3 text-[15px] font-semibold whitespace-nowrap max-[340px]:text-[14px]">
      <span>Ahorrás en el año</span>
      <b className="titulo-display text-[25px] md:text-[29px]">{pesos(ahorro)}</b>
    </p>
  )
}

/**
 * Por qué conviene ser fundador, en números, según cómo elija pagar: su precio contra el que paga
 * el resto por lo mismo (el año, contra el año). `enCaja`: en el celular va pegado a las opciones,
 * para que el cambio se vea al tocarlas (Lau, 23/12).
 */
function Beneficio({ plan, periodo, enCaja = false }: { plan: MiPlan; periodo: Periodo; enCaja?: boolean }) {
  const ahorro = desgloseDelAhorro(plan, periodo)
  const anio = periodo === 'anio'
  if (plan.mensual_usd >= plan.mensual_lista_usd) return null
  const enUsd = (n: number) => `USD ${dolares(n)}`
  return (
    <div
      className={cn('rounded-[18px] px-4 py-3 text-[#2a140a]', enCaja ? 'mt-3 bg-[linear-gradient(110deg,#fbeedd,#f4cfae)]' : 'mt-4 bg-[#fffaf2]/75 shadow-[inset_0_0_0_1px_rgb(255_250_242/.9)] md:px-5 md:py-3.5')}
    >
      <div className="flex items-end justify-between gap-3">
        <p className="text-[14px] leading-tight font-medium whitespace-nowrap text-[#4a2411] max-[340px]:text-[13px] xl:text-[15px]">
          <Cruce k={periodo}>{anio ? 'Fundador, por año' : 'Fundador, por mes'}</Cruce>
          <b className={cn('titulo-display mt-1 block !leading-none whitespace-nowrap text-principal', enCaja ? 'text-[28px]' : 'text-[32px] xl:text-[40px]')}><Cuenta valor={anio ? plan.anual_usd : plan.mensual_usd} formato={enUsd} /></b>
        </p>
        <p className="text-right text-[14px] leading-tight font-medium whitespace-nowrap text-[#4a2411] max-[340px]:text-[13px] xl:text-[15px]">
          El resto paga
          <b className="mt-1 block text-[20px] font-bold whitespace-nowrap xl:text-[24px]"><Cuenta valor={anio ? plan.anual_lista_usd : plan.mensual_lista_usd} formato={enUsd} /></b>
        </p>
      </div>
      {ahorro !== null && (
        <div className="mt-2.5 border-t border-[#5a2410]/15 pt-2.5 text-[15px] leading-snug font-medium xl:text-[16px]">
          Ahorrás <b className="font-extrabold"><Cuenta valor={ahorro.total} formato={pesos} /></b> en el año
          <Cruce k={periodo} className="mt-0.5 text-[13.5px] text-[#4a2411] max-[340px]:text-[12.5px] xl:text-[14px]">
            {ahorro.regalo > 0 ? <>Incluye tus 2 meses gratis: {pesos(ahorro.regalo)}</> : <>{pesos(Math.round(ahorro.fundador / 12))} menos cada mes</>}
          </Cruce>
        </div>
      )}
    </div>
  )
}

/** Un número de la cuenta atrás: al cambiar, el nuevo cae en su lugar. */
function Digito({ n, quieto }: { n: number; quieto: boolean }) {
  return (
    <span className="titulo-display block h-[26px] overflow-hidden text-[22px] !leading-[26px] tabular-nums md:h-[32px] md:text-[28px] md:!leading-[32px]">
      <motion.span key={n} className="block" initial={quieto ? false : { y: '-70%', opacity: 0 }} animate={{ y: 0, opacity: 1 }} transition={{ duration: 0.28, ease: 'easeOut' }}>
        {String(n).padStart(2, '0')}
      </motion.span>
    </span>
  )
}

/** Qué pasa cuando termina la prueba y cuánto falta: la cuenta se pausa, lo cargado queda. */
/** Días, horas, minutos y segundos, sobre fondo oscuro. */
function Casillas({ falta, className }: { falta: { n: number; u: string }[]; className?: string }) {
  const quieto = !!useReducedMotion()
  return (
    <div role="timer" aria-label={`Faltan ${falta.slice(0, 3).map((x) => `${x.n} ${x.u}`).join(', ')}`} className={cn('grid grid-cols-4 gap-2', className)}>
      {falta.map((x, i) => (
        <span key={i} aria-hidden className={cn('rounded-xl pt-1 pb-1.5 text-center', i === 3 ? 'bg-principal' : 'bg-white/10')}>
          <Digito n={x.n} quieto={quieto} />
          <span className="block text-[13px] leading-none font-medium text-[#fff3e6]/85">{x.u}</span>
        </span>
      ))}
    </div>
  )
}

export function TerminaLaPrueba({ hasta, suelta = false }: { hasta: string; /** En el celular va sola, arriba de todo. */ suelta?: boolean }) {
  const falta = useCuentaAtras(hasta)
  if (!falta)
    return (
      <p className={cn('text-[15px] leading-snug font-medium text-[#4a2411]', !suelta && 'border-t border-[#5a2410]/20 pt-3.5 pb-1')}>
        Tu prueba termina el <b className="font-extrabold text-[#2a140a]">{fecha.conDia(hasta)}</b>
      </p>
    )
  return (
    <section aria-label="Cuándo se pausa tu cuenta" className={cn('rounded-[18px] bg-[#2a140a] px-4 py-3.5 text-[#fff3e6]', suelta ? 'rounded-[20px] md:grid md:grid-cols-[1fr_minmax(0,400px)] md:items-center md:gap-x-6 md:rounded-[24px] md:px-6 md:py-4' : '-mx-2')}>
      <p className="flex items-start gap-2 self-end text-[16px] leading-tight font-bold max-xl:text-[15.5px] md:max-xl:text-[14.5px] xl:text-[17px]">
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

/** Los doce meses, con los dos que van de regalo. */
function DoceMeses() {
  return (
    <span role="img" aria-label="Pagás 10 meses y usás 12" className="grid grid-cols-12 gap-1">
      {Array.from({ length: 12 }, (_, i) => (
        <i key={i} className={cn('h-3 rounded-[4px]', i < 10 ? 'bg-[#7a3a1c]/25' : 'bg-principal')} />
      ))}
    </span>
  )
}

/**
 * La única decisión: por mes o por año (Lau, 23/12). Cada opción muestra UN número, el que se paga,
 * en pesos. Sin precios tachados ni dólares al lado: el descuento y el dólar van abajo, en palabras.
 */
export function CajaPago({ plan, periodo, onPeriodo, primerPago, ancha = false, compu = false, children }: { compu?: boolean; /** Sola en la compu: las opciones de un lado y el pago del otro. */ ancha?: boolean; plan: MiPlan; periodo: Periodo; onPeriodo?: (p: Periodo) => void; /** Cuándo se cobra, si todavía está en la prueba. */ primerPago?: string; children?: React.ReactNode }) {
  const n = numeros(plan, periodo)
  const marca = useId()
  const opciones = onPeriodo ? (['mes', 'anio'] as const) : ([periodo] as const)
  const cuando =
    periodo === 'anio'
      ? { t: 'Pagás 10 meses y usás 12', d: n.ahorroAnio !== null && !desgloseDelAhorro(plan, 'anio') ? `Con los 2 meses gratis ahorrás ${pesos(n.ahorroAnio)}.` : 'Un solo pago. No se renueva solo.' }
      : primerPago
        ? { t: `Tu primer pago es el ${primerPago}`, d: 'Dejás la tarjeta hoy y te asegurás este precio.' }
        : { t: 'Se cobra solo, una vez por mes', d: 'Lo cancelás cuando quieras.' }
  return (
    <section aria-label="Elegí cómo pagar" className={cn(CAJA, 'flex flex-col p-4 text-texto md:rounded-[24px] md:px-6 md:py-5', compu && !ancha && 'justify-between', ancha && 'grid grid-cols-2 items-center gap-8')}>
      <div>
      <h2 className="font-heading text-[21px] leading-tight font-extrabold tracking-[-0.015em] md:text-[24px]">{onPeriodo ? 'Elegí cómo pagar' : 'Tu año de Troppero'}</h2>
      <div role={onPeriodo && 'radiogroup'} aria-label={onPeriodo && 'Cómo pagar'} className={cn('isolate mt-3.5 gap-2.5 md:gap-3', compu && !ancha && onPeriodo ? 'grid grid-cols-2' : 'flex flex-col')}>
        {opciones.map((p) => (
          <Opcion key={p} marca={marca} parada={compu && !ancha && !!onPeriodo} plan={plan} periodo={p} elegida={p === periodo} onElegir={onPeriodo && (() => onPeriodo(p))} />
        ))}
      </div>
      {!compu && <Beneficio plan={plan} periodo={periodo} enCaja />}
      {n.total !== null && <p className="mt-3 text-center text-[14px] leading-snug text-balance text-texto-suave md:text-[15px]">Tu precio es en dólares. En pesos se mueve con el tipo de cambio.</p>}
      </div>
      <div>
      <p className={cn('text-center text-[15px] leading-snug text-balance text-texto-suave md:text-[16px]', !ancha && 'mt-4')}>
        <Cruce k={cuando.t} className="min-h-[66px] md:min-h-0">
          <b className="block text-[16px] text-texto md:text-[17px]">{cuando.t}</b>
          {cuando.d}
        </Cruce>
      </p>
      {children}
      </div>
    </section>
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
      accion={accion}
      onClick={onClick}
      className={cn('boton-pagar bg-[linear-gradient(180deg,#c9683a,#b0531f)] shadow-[inset_0_1px_0_rgb(255_255_255/.28),0_14px_28px_-10px_rgb(150_66_24/.65)]', grande ? 'h-[70px] pr-3 pl-8 text-[21px] max-xl:pl-6 max-xl:text-[18px]' : 'h-[62px] pl-7 text-[18.5px] max-[340px]:pl-5 max-[340px]:text-[16px]')}
      aria-label={monto !== null ? `${texto}, ${pesos(monto)}` : undefined}
    >
      <Cruce k={texto}>{texto}</Cruce>
    </BotonPrincipal>
  )
}
export const PagoSeguro = () => (
  <p className="flex h-9 items-center justify-center text-[14px] font-medium text-texto-suave md:text-[15px]">
    Pago seguro con <img src={mercadoPago} alt="Mercado Pago" className="-my-3 -mr-3 ml-[-4px] h-[58px]" />
  </p>
)

/** Qué lo cuida al pagar, dibujado. Acompaña al botón sin competirle (Lau, 23/12). */
export function Confianza() {
  return (
    <ul className="grid w-full grid-cols-2 gap-2.5 md:gap-3">
      <Garantia dibujo={<DibujoTarjeta />} titulo="Tu tarjeta, protegida">Nosotros no la vemos</Garantia>
      <Garantia dibujo={<DibujoDiezDias />} titulo="10 días para probar">O te devolvemos la plata</Garantia>
    </ul>
  )
}
function Garantia({ dibujo, titulo, children }: { dibujo: React.ReactNode; titulo: string; children: React.ReactNode }) {
  return (
    <li className="flex flex-col items-center gap-2 rounded-[18px] bg-superficie px-3 py-3 text-center text-[13.5px] leading-snug text-balance text-texto-suave shadow-[inset_0_0_0_1px_var(--borde)] md:bg-superficie-hundida/45 md:shadow-none md:flex-row md:gap-2 md:px-2 md:py-2 md:text-left xl:gap-2.5 xl:text-[14px] [&_svg]:shrink-0 md:[&_svg]:h-[35px] md:[&_svg]:w-[56px] xl:[&_svg]:h-[45px] xl:[&_svg]:w-[72px]">
      {dibujo}
      <span>
        <b className="block text-[14.5px] leading-tight text-texto xl:text-[15px]">{titulo}</b>
        {children}
      </span>
    </li>
  )
}
/** La tarjeta, con los números tapados y el visto bueno. */
const DibujoTarjeta = () => (
  <svg aria-hidden viewBox="0 0 96 60" className="h-[60px] w-[96px]">
    <g transform="rotate(-6 44 32)">
      <rect x="10" y="12" width="64" height="40" rx="7" fill="#b85c2c" />
      <rect x="10" y="20" width="64" height="8" fill="#2a140a" />
      <g fill="#fff3e6">
        {[18, 24, 30, 40, 46, 52].map((x) => (
          <circle key={x} cx={x} cy="40" r="2" />
        ))}
      </g>
    </g>
    <circle cx="72" cy="40" r="15" fill="#fffdf9" />
    <circle cx="72" cy="40" r="12.500" fill="#4d7a43" />
    <path d="M66.500 40.500l3.800 3.800 7.200-7.800" fill="none" stroke="#fff" strokeWidth="2.600" strokeLinecap="round" strokeLinejoin="round" />
  </svg>
)
/** El almanaque con los diez días y la plata que vuelve. */
const DibujoDiezDias = () => (
  <svg aria-hidden viewBox="0 0 96 60" className="h-[60px] w-[96px]">
    <rect x="18" y="8" width="46" height="46" rx="8" fill="#fffdf9" stroke="#d9cdbd" strokeWidth="1.500" />
    <path d="M18 20v-4a8 8 0 0 1 8-8h30a8 8 0 0 1 8 8v4z" fill="#b85c2c" />
    <path d="M30 5v7M52 5v7" stroke="#2a140a" strokeWidth="2.600" strokeLinecap="round" />
    <text x="41" y="45" textAnchor="middle" fontSize="22" fontWeight="900" fill="#17201b" className="font-heading">10</text>
    <circle cx="70" cy="42" r="15" fill="#fffdf9" />
    <circle cx="70" cy="42" r="12.500" fill="#ecc46a" />
    <path d="M64.500 40.500h8a3.600 3.600 0 0 1 0 7.200H68M67.500 37l-3.400 3.500 3.400 3.500" fill="none" stroke="#3d2208" strokeWidth="2.100" strokeLinecap="round" strokeLinejoin="round" />
  </svg>
)

/** Una hoja de almanaque con la fecha que importa. */
export function Almanaque({ iso }: { iso: string }) {
  return (
    <span aria-hidden className="w-[76px] shrink-0 overflow-hidden md:w-[90px] rounded-2xl bg-white text-center shadow-[inset_0_0_0_1.5px_var(--borde)]">
      <span className="block bg-principal py-[5px] text-[12.5px] font-bold tracking-[0.05em] text-white uppercase">{fecha.mes(iso)}</span>
      <span className="titulo-display block pt-2 pb-2.5 text-[34px] !leading-none text-texto md:text-[42px]">{fecha.dia(iso)}</span>
    </span>
  )
}

/** Cuándo y cuánto: lo primero que ve el que ya paga. */
export function Proximo({ iso, arriba, grande, abajo, children }: { iso: string; arriba: React.ReactNode; grande: React.ReactNode; abajo: React.ReactNode; children?: React.ReactNode }) {
  const corto = typeof grande === 'string' && grande.startsWith('$')
  return (
    <section aria-label="Tu plan" className={cn(CAJA, 'overflow-hidden')}>
      <div className="flex items-center gap-4 px-4 pt-[18px] pb-4 md:gap-5 md:p-[22px]">
        <Almanaque iso={iso} />
        <div className="min-w-0 text-[14.5px] leading-snug text-texto-suave [&_b]:text-texto">
          <p>{arriba}</p>
          <p className={cn('titulo-display text-texto', corto ? 'text-[31px] !leading-[1.15] max-[375px]:text-[26px] md:text-[40px]' : 'my-0.5 text-[21px] !leading-[1.2] md:text-[26px]')}>{grande}</p>
          <p>{abajo}</p>
        </div>
      </div>
      {children}
    </section>
  )
}
export const Renglon = ({ children }: { children: React.ReactNode }) => <p className="flex min-h-[50px] items-center gap-3 border-t border-borde/70 px-4 py-2 text-[14.5px] leading-snug font-semibold text-texto md:px-[22px] md:text-[15.5px]">{children}</p>
export const AvisoPorWhatsapp = ({ dias }: { dias: string }) => (
  <Renglon>
    <LogoWhatsapp className="size-5 shrink-0 text-[#1fae55]" />
    {dias}
  </Renglon>
)
export const SeCobraSolo = () => (
  <Renglon>
    Se cobra solo con <img src={mercadoPago} alt="Mercado Pago" className="-my-2 -mr-2 ml-auto h-10" />
  </Renglon>
)

/** «Pasate al año», para el que paga por mes. */
export function PasateAlAnio({ plan, onClick }: { plan: MiPlan; onClick: () => void }) {
  const a = ahorroAlPasarAlAnio(plan)
  if (!a) return null
  return (
    <button type="button" onClick={onClick} className={cn('w-full rounded-[20px] p-4 text-left text-texto transition-transform active:scale-[0.985]', TRIGO)}>
      <span className="flex items-start justify-between gap-3">
        <span className="text-[14px] text-[#5b3a14]">
          <b className="block font-heading text-[19px] leading-tight font-extrabold tracking-[-0.015em] text-texto">Pasate al año</b>
          Pagás 10 meses y usás 12
        </span>
        <span className="-mt-1 -mr-1 grid size-10 shrink-0 place-items-center rounded-full bg-principal text-white">
          <Icono nombre="Siguiente" tamano={16} />
        </span>
      </span>
      <span className="mt-3 mb-2.5 block">
        <DoceMeses />
      </span>
      <span className="flex items-baseline justify-between gap-2 text-[13.5px] text-[#5b3a14]">
        <span>
          {pesos(a.anio)} en vez de {pesos(a.doce)}
        </span>
        <b className="text-[14.5px] whitespace-nowrap text-texto">Ahorrás {pesos(a.ahorro)}</b>
      </span>
    </button>
  )
}

/** Su lugar de fundador, cuando lo puede perder. */
export function TuLugar({ numero, titulo, children }: { numero: number | null; titulo: string; children: React.ReactNode }) {
  if (numero === null) return null
  return (
    <section className="flex items-center gap-3.5 rounded-[20px] bg-[radial-gradient(90%_160%_at_100%_0,#e59a68,#f3cda8_60%,#f8e2ca)] px-4 py-[13px] text-[#2a140a]">
      <b className="titulo-display text-[28px] !leading-none whitespace-nowrap">N° {numero}</b>
      <p className="text-[13.5px] leading-snug text-[#4a2411]">
        <b className="block text-[15px] text-[#2a140a]">{titulo}</b>
        {children}
      </p>
    </section>
  )
}

/** Qué pasa y cuándo, unido por el hilo. `hecho`: ese paso ya está. */
export function Pasos({ pasos }: { pasos: { titulo: string; texto: string; hecho?: boolean }[] }) {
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

/** Cuántos de los días que tiene ya pasaron. */
export function Tramos({ total, pasados, className }: { total: number; pasados: number; className?: string }) {
  return (
    <div role="img" aria-label={`Pasaron ${pasados} de ${total} días`} className={cn('grid gap-[5px]', className)} style={{ gridTemplateColumns: `repeat(${total > 15 ? 15 : total}, 1fr)` }}>
      {Array.from({ length: total }, (_, i) => (
        <i key={i} className={cn('rounded-[4px]', total > 15 ? 'h-[11px]' : 'h-[9px]', i < pasados ? 'bg-principal' : 'bg-superficie-hundida')} />
      ))}
    </div>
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
