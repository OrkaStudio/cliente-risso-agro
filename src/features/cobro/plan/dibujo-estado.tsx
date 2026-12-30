/**
 * Lo que pasó con el plan, en un objeto de verdad y con sus datos (Lau, 30/12: «más calidad y credibilidad», «menos
 * infantil»): la tarjeta que no pasó, la hoja del almanaque, su credencial de Troppero y el comprobante que mandó.
 * Todo mide en `em`: con cambiar la letra de afuera crece entero.
 */
import { motion, useReducedMotion } from 'framer-motion'
import { useId } from 'react'
import { Logo } from '@/components/tropero/logo'
import { cn } from '@/lib/utils'
import { pesos } from '../reglas'
import { fecha } from './momento'

export const SOMBRA = 'shadow-[0_1px_1px_rgb(42_20_10/.18),0_10px_18px_-6px_rgb(42_20_10/.38),0_26px_38px_-18px_rgb(42_20_10/.45)]'
/** El borde que agarra la luz, como el canto de una tarjeta. */
const CANTO = 'after:pointer-events-none after:absolute after:inset-0 after:rounded-[inherit] after:shadow-[inset_0_1px_0_rgb(255_255_255/.32),inset_0_0_0_1px_rgb(255_255_255/.09)]'

/** La marca de lo que pasó, chica y en la esquina. */
function Marca({ tono, children }: { tono: 'mal' | 'corte'; children: string }) {
  const quieto = !!useReducedMotion()
  return (
    <motion.span
      className={cn('absolute -right-[15px] -bottom-[17px] z-10 grid size-[34px] place-items-center rounded-full text-white shadow-[0_0_0_3px_#fffaf2,0_8px_16px_-4px_rgb(42_20_10/.5)]', tono === 'mal' ? 'bg-[linear-gradient(180deg,#c4483a,#a02d20)]' : 'bg-[linear-gradient(180deg,#5d4d40,#3f3228)]')}
      initial={quieto ? false : { scale: 0.4, opacity: 0 }}
      animate={{ scale: 1, opacity: 1 }}
      transition={{ duration: 0.35, delay: 0.55, ease: [0.22, 1, 0.36, 1] }}
    >
      <svg viewBox="0 0 16 16" className="size-[16px]" fill="none" stroke="currentColor" strokeWidth="2.200" strokeLinecap="round"><path d={children} /></svg>
    </motion.span>
  )
}
const CRUZ = 'M4 4l8 8M12 4l-8 8'

/** La misma marca, donde haga falta: esto sí, esto no. */
export function Punto({ tono, className }: { tono: 'bien' | 'mal'; className?: string }) {
  return (
    <span aria-hidden className={cn('absolute z-10 grid size-[30px] place-items-center rounded-full text-white shadow-[0_0_0_3px_#fffaf2,0_8px_16px_-4px_rgb(42_20_10/.5)]', tono === 'mal' ? 'bg-[linear-gradient(180deg,#c4483a,#a02d20)]' : 'bg-[linear-gradient(180deg,#5f9158,#44703f)]', className)}>
      <svg viewBox="0 0 16 16" className="size-[15px]" fill="none" stroke="currentColor" strokeWidth="2.200" strokeLinecap="round" strokeLinejoin="round"><path d={tono === 'mal' ? CRUZ : 'M4 8.300l2.700 2.700L12 5.500'} /></svg>
    </span>
  )
}

/** Las esquinas del visor: es una foto. */
export const CamaraCorta = () => (
  <svg aria-hidden viewBox="0 0 100 100" preserveAspectRatio="none" className="absolute inset-[9px] h-[calc(100%-18px)] w-[calc(100%-18px)]" fill="none" stroke="#fff" strokeOpacity=".75" strokeWidth="2" strokeLinecap="round"><path vectorEffect="non-scaling-stroke" d="M1 13V5q0-4 4-4h8M87 1h8q4 0 4 4v8M99 87v8q0 4-4 4h-8M13 99H5q-4 0-4-4v-8" /></svg>
)

/** Un reflejo que cruza una sola vez. */
function Reflejo() {
  const quieto = !!useReducedMotion()
  if (quieto) return null
  return (
    <motion.span className="absolute inset-y-[-20%] w-[38%] -skew-x-[18deg] bg-[linear-gradient(90deg,transparent,rgb(255_255_255/.22),transparent)]" initial={{ left: '-55%' }} animate={{ left: '125%' }} transition={{ duration: 1.300, delay: 0.5, ease: 'easeInOut' }} />
  )
}

function Chip() {
  const id = useId()
  return (
    <svg viewBox="0 0 40 30" className="h-[2.3em] w-[3.05em]">
      <defs>
        <linearGradient id={id} x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="#f3dda6" /><stop offset=".5" stopColor="#d0a65a" /><stop offset="1" stopColor="#edd193" /></linearGradient>
      </defs>
      <rect width="40" height="30" rx="5.500" fill={`url(#${id})`} />
      <path d="M0 10h12.500M0 20h12.500M27.500 10H40M27.500 20H40M20 0v7M20 23v7M12.500 7h15v16h-15z" fill="none" stroke="#7d5a22" strokeOpacity=".6" strokeWidth="1" />
    </svg>
  )
}

const PLASTICO = 'relative flex h-[12.6em] w-[20em] flex-col justify-between overflow-hidden rounded-[1.15em] p-[1.35em] text-left'

function Rechazada() {
  return (
    <div className="relative rotate-[-4deg]">
      <div className={cn(PLASTICO, SOMBRA, CANTO, 'bg-[radial-gradient(120%_140%_at_12%_0%,#6b3a22_0%,#3a1c0f_46%,#1f0e07_100%)] text-[#f6e6d6]')}>
        <span className="absolute -top-[7em] -right-[5em] size-[17em] rounded-full bg-[radial-gradient(circle,rgb(214_122_68/.5),transparent_68%)]" />
        <Reflejo />
        <span className="relative flex items-center justify-between pt-[1.1em]">
          <Chip />
          <svg viewBox="0 0 20 24" className="h-[2em] opacity-85" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><path d="M3 8.500a8 8 0 0 1 0 7M8 5.500a14 14 0 0 1 0 13M13 2.500a20 20 0 0 1 0 19" /></svg>
        </span>
        <span className="relative flex justify-between pb-[.9em] pr-[1.6em]">
          {[0, 1, 2, 3].map((g) => (
            <span key={g} className="flex gap-[.34em]">{[0, 1, 2, 3].map((n) => <i key={n} className="size-[.52em] rounded-full bg-current opacity-90" />)}</span>
          ))}
        </span>
      </div>
      <Marca tono="mal">{CRUZ}</Marca>
    </div>
  )
}

/** La credencial de su plan, sin color: la misma que tenía, apagada. */
function Cancelado({ numero, periodo }: { numero: number | null; periodo: 'mensual' | 'anual' }) {
  return (
    <div className="relative rotate-[-4deg]">
      <div className={cn(PLASTICO, SOMBRA, CANTO, 'bg-[linear-gradient(140deg,#a99a88_0%,#8a7a69_48%,#6f6153_100%)] text-[#fbf6ee]')}>
        <span className="absolute -right-[2.2em] -bottom-[3.6em] opacity-[.1]"><Logo soloIsotipo tono="hueso" alto={150} className="h-[13em]" /></span>
        <Logo tono="hueso" className="relative h-[2em] w-auto self-start" />
        <span className="relative">
          <span className="block text-[1.05em] leading-tight font-medium opacity-90">Plan {periodo}</span>
          <b className="titulo-display block text-[1.9em] !leading-[1.15] font-normal">{numero !== null ? `Fundador ${numero}` : 'Cancelado'}</b>
        </span>
      </div>
      <Marca tono="corte">{CRUZ}</Marca>
    </div>
  )
}

/** Su credencial, encendida: la cuenta que anda. */
export function Credencial({ empresa, dice, className }: { empresa: string; dice: string; className?: string }) {
  return (
    <div aria-hidden className={cn('mx-auto w-fit shrink-0', className)}>
      <div className={cn(PLASTICO, SOMBRA, CANTO, 'rotate-[-4deg] bg-[radial-gradient(130%_150%_at_10%_0%,#d9824f_0%,#b0531f_48%,#7d3512_100%)] text-[#fff6ec]')}>
        <span className="absolute -right-[2.2em] -bottom-[3.6em] opacity-[.14]"><Logo soloIsotipo tono="hueso" alto={150} className="h-[13em]" /></span>
        <Reflejo />
        <Logo tono="hueso" className="relative h-[2em] w-auto self-start" />
        <span className="relative">
          <span className="block truncate text-[1.05em] leading-tight font-medium opacity-90">{empresa}</span>
          <b className="titulo-display block text-[1.9em] !leading-[1.15] font-normal">{dice}</b>
        </span>
      </div>
    </div>
  )
}

/** La hoja del día que venció, con las que siguen abajo. */
function Vencio({ dia }: { dia: string }) {
  return (
    <div className="relative">
      <span className="absolute inset-x-[.7em] -bottom-[.75em] h-[3em] rounded-[1.1em] bg-[#e2d0bf]" />
      <span className="absolute inset-x-[.35em] -bottom-[.38em] h-[3em] rounded-[1.15em] bg-[#f1e4d7]" />
      <div className={cn('relative w-[14.4em] overflow-hidden rounded-[1.2em] bg-[linear-gradient(180deg,#fffefb,#fdf5ea)] text-[#2a140a]', SOMBRA)}>
        <p className="bg-[linear-gradient(180deg,#c4663a,#a54c1f)] py-[.62em] text-[1.15em] leading-none font-bold text-white capitalize shadow-[inset_0_1px_0_rgb(255_255_255/.3)]">{fecha.mesLargo(dia)}</p>
        <p className="titulo-display pt-[.12em] text-[5em] !leading-none tabular-nums">{fecha.dia(dia)}</p>
        <p className="pt-[.25em] pb-[.85em] text-[1.08em] leading-none font-medium text-[#7a6354] capitalize">{fecha.diaSemana(dia)}</p>
      </div>
      <Marca tono="mal">M8 3.500v5.500M8 12.500v.1</Marca>
    </div>
  )
}

/** Las mismas piezas, en chico, para «Pago seguro» y la devolución. */
function MarcaChica({ className, children }: { className: string; children: string }) {
  return (
    <span className={cn('absolute -right-[10px] -bottom-[9px] grid size-[20px] place-items-center rounded-full text-white shadow-[0_0_0_2px_var(--superficie),0_4px_8px_-2px_rgb(42_20_10/.45)]', className)}>
      <svg viewBox="0 0 16 16" className="size-[13px]" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d={children} /></svg>
    </span>
  )
}
const SOMBRA_CHICA = 'shadow-[0_1px_1px_rgb(42_20_10/.2),0_7px_12px_-5px_rgb(42_20_10/.45)]'

export function TarjetaSegura() {
  return (
    <span aria-hidden className="relative mr-2.5 block shrink-0 rotate-[-4deg] text-[3.3px]">
      <span className={cn('relative flex h-[12.6em] w-[20em] flex-col justify-between overflow-hidden rounded-[6px] p-[5px] text-[#f6e6d6]', SOMBRA_CHICA, CANTO, 'bg-[radial-gradient(120%_140%_at_12%_0%,#6b3a22_0%,#3a1c0f_46%,#1f0e07_100%)]')}>
        <span className="absolute -top-[7em] -right-[5em] size-[17em] rounded-full bg-[radial-gradient(circle,rgb(214_122_68/.6),transparent_68%)]" />
        <span className="relative mt-[2px] flex text-[4px]"><Chip /></span>
        <span className="relative flex gap-[4px] pb-[1px]">{[0, 1, 2].map((g) => <i key={g} className="h-[2px] w-[9px] rounded-full bg-current opacity-75" />)}</span>
      </span>
      <MarcaChica className="bg-[linear-gradient(180deg,#5b8b55,#416a3d)]">M4 8.300l2.700 2.700L12 5.500</MarcaChica>
    </span>
  )
}

export function HojaChica({ dia, vuelve = false }: { dia: string; /** Le devolvemos la plata. Si no, hasta ese día no paga. */ vuelve?: boolean }) {
  return (
    <span aria-hidden className="relative mr-2.5 block shrink-0">
      <span className="absolute inset-x-[3px] -bottom-[3px] h-3 rounded-[8px] bg-[#e2d0bf]" />
      <span className={cn('relative block w-[46px] overflow-hidden rounded-[9px] bg-[linear-gradient(180deg,#fffefb,#fdf3e6)] text-center text-[#2a140a]', SOMBRA_CHICA)}>
        <span className="block h-[11px] bg-[linear-gradient(180deg,#c4663a,#a54c1f)] shadow-[inset_0_1px_0_rgb(255_255_255/.3)]" />
        <b className="titulo-display block py-[7px] text-[22px] !leading-none font-normal tabular-nums">{dia}</b>
      </span>
      <MarcaChica className="bg-[linear-gradient(180deg,#4a2a1a,#2a140a)]">{vuelve ? 'M5.500 3.500 3 6l2.500 2.500M3 6h6.500a3.200 3.200 0 0 1 0 6.400H6.500' : 'M4 8.300l2.700 2.700L12 5.500'}</MarcaChica>
    </span>
  )
}

export function DibujoEstado({ className, ...p }: { className?: string } & ({ que: 'rechazada' } | { que: 'vencio'; /** Cuándo venció. */ dia: string } | { que: 'cancelado'; numero: number | null; periodo: 'mensual' | 'anual' })) {
  return (
    <div aria-hidden className={cn('mx-auto w-fit shrink-0 pt-1 pb-3', className)}>
      {p.que === 'rechazada' ? <Rechazada /> : p.que === 'vencio' ? <Vencio dia={p.dia} /> : <Cancelado numero={p.numero} periodo={p.periodo} />}
    </div>
  )
}

/** Su transferencia, como la mandó: cuánto, a quién y cuándo. Una luz la recorre mientras la revisamos. */
export function ComprobanteEnRevision({ monto, enviada }: { monto: number | null; enviada: string | null }) {
  const quieto = !!useReducedMotion()
  return (
    <div className={cn('relative w-full max-w-[330px] overflow-hidden rounded-[18px] bg-[linear-gradient(180deg,#fffefb,#fdf6ec)] text-left text-[#2a140a]', SOMBRA)}>
      <div className="flex items-center justify-between gap-3 px-5 pt-4 pb-3.5">
        <Logo alto={19} />
        <span className="text-[13.5px] font-semibold text-[#7a6354]">Transferencia</span>
      </div>
      <div className="border-t border-dashed border-[#e0cdba] px-5 pt-4 pb-4">
        <p className="text-[14px] leading-none font-medium text-[#7a6354]">Monto</p>
        {monto !== null ? <p className="titulo-display mt-2 text-[34px] !leading-none tabular-nums">{pesos(monto)}</p> : <span className="mt-2 block h-[34px] w-40 rounded-lg bg-[#efe2d3]" />}
        {enviada && (
          <p className="mt-4 flex justify-between gap-3 border-t border-[#efe2d3] pt-3 text-[14.5px] leading-tight">
            <span className="text-[#7a6354]">Enviada</span>
            <b className="font-semibold">{fecha.conDia(enviada)}</b>
          </p>
        )}
      </div>
      {!quieto && (
        <motion.span aria-hidden className="pointer-events-none absolute inset-x-0 h-[64px] bg-[linear-gradient(180deg,transparent,rgb(226_138_85/.2)_80%,rgb(196_92_42/.5)_98%,transparent)]" initial={{ top: -70 }} animate={{ top: ['-35%', '105%'] }} transition={{ duration: 2.800, repeat: Infinity, repeatDelay: 1.600, ease: 'easeInOut' }} />
      )}
    </div>
  )
}
