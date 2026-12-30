/**
 * Qué pasó con la transferencia, con cosas de verdad: su comprobante, su banco y la cuenta de Troppero
 * (Lau, 23/12: se entiende antes de leer; 30/12: con la misma calidad que el resto del plan).
 */
import { motion, useReducedMotion } from 'framer-motion'
import { Landmark, UserRound } from 'lucide-react'
import { Logo } from '@/components/tropero/logo'
import { cn } from '@/lib/utils'
import { pesos } from '../reglas'
import { CamaraCorta, Punto, SOMBRA } from './dibujo-estado'
import { PANEL } from './piezas'
import type { MotivoRechazo } from './rechazo'

const CURVA = [0.22, 1, 0.36, 1] as const

export function DibujoRechazo({ motivo, monto, recibido }: { motivo: MotivoRechazo | null; monto: number; recibido: number | null }) {
  if (motivo === 'monto') return <Montos monto={monto} recibido={recibido} />
  if (motivo === 'no_llego') return <NoLlego monto={monto} />
  if (motivo === 'otra_cuenta') return <OtraCuenta monto={monto} />
  return <Comprobantes monto={monto} />
}

/** El comprobante de su banco, con su monto. Mide en `em`. */
function Papel({ monto }: { monto: number }) {
  return (
    <span className="block w-[13em] rounded-[.7em] bg-[linear-gradient(180deg,#ffffff,#fbf6ee)] px-[1em] pt-[1.1em] pb-[1.2em] text-left text-[#2a140a] shadow-[0_.6em_1.4em_-.4em_rgb(0_0_0/.5)]">
      <span className="flex items-center gap-[.5em]">
        <span className="grid size-[1.7em] shrink-0 place-items-center rounded-full bg-[linear-gradient(180deg,#5f9158,#44703f)] text-white"><svg viewBox="0 0 16 16" className="size-[1.1em]" fill="none" stroke="currentColor" strokeWidth="2.400" strokeLinecap="round" strokeLinejoin="round"><path d="M4 8.300l2.700 2.700L12 5.500" /></svg></span>
        <span className="text-[.92em] leading-[1.1] font-bold">Transferencia enviada</span>
      </span>
      <b className="titulo-display mt-[.65em] block text-[1.75em] !leading-none font-normal tabular-nums">{pesos(monto)}</b>
      <span className="mt-[1em] flex flex-col gap-[.55em] border-t border-dashed border-[#dccab8] pt-[.9em]">
        {['72%', '92%', '54%'].map((w) => <i key={w} className="h-[.45em] rounded-full bg-[#e2d3c4]" style={{ width: w }} />)}
      </span>
    </span>
  )
}

/** La foto que no sirve al lado de la que sí. */
function Comprobantes({ monto }: { monto: number }) {
  return (
    <div className="flex justify-center gap-6 pb-1 md:gap-8" role="img" aria-label="Una foto movida y cortada no sirve; una donde se ve todo el comprobante, sí">
      {[false, true].map((si) => (
        <div key={String(si)} className="w-[128px] text-center md:w-[150px]">
          <div className="relative">
            <span className={cn('relative grid h-[150px] place-items-center overflow-hidden rounded-[20px] md:h-[172px]', SOMBRA, si ? 'bg-[radial-gradient(120%_100%_at_30%_0%,#8b6a50,#5b3f2d)]' : 'bg-[radial-gradient(120%_100%_at_30%_0%,#4a3427,#1f130c)]')}>
              {si ? (
                <span className="text-[7.9px] md:text-[9.2px]"><Papel monto={monto} /></span>
              ) : (
                <span className="translate-x-[22%] translate-y-[20%] rotate-[15deg] text-[10.500px] opacity-90 blur-[2.400px] md:text-[12px]"><Papel monto={monto} /></span>
              )}
              <CamaraCorta />
            </span>
            <Punto tono={si ? 'bien' : 'mal'} className="-right-2 -bottom-2" />
          </div>
          <p className="mt-3.5 text-[15px] leading-tight font-bold">{si ? 'Se ve entero' : 'Movida y cortada'}</p>
        </div>
      ))}
    </div>
  )
}

const DISCO = 'relative grid size-[74px] shrink-0 place-items-center rounded-full bg-[linear-gradient(180deg,#fffefb,#fdf3e6)] shadow-[0_1px_1px_rgb(42_20_10/.14),0_12px_22px_-10px_rgb(42_20_10/.55)]'

/** Va de un lado al otro y se corta en el medio. */
export function CaminoCortado({ desde, desdeQue, monto }: { desde: React.ReactNode; desdeQue: string; monto?: number }) {
  const quieto = !!useReducedMotion()
  return (
    <div className="mx-auto w-full max-w-[350px]">
      <div className="flex items-center gap-2.5">
        <span className={DISCO}>{desde}</span>
        <span className="relative h-[3px] flex-1 rounded-full bg-[#5a2410]/30">
          {!quieto && <motion.i className="absolute top-1/2 -mt-[7px] size-3.5 rounded-full bg-[#b4521f]" initial={{ left: '0%', opacity: 0, x: '-50%' }} animate={{ left: ['0%', '30%', '100%'], opacity: [0, 1, 0] }} transition={{ duration: 1.8, ease: 'easeInOut', repeat: Infinity, repeatDelay: 1.200 }} />}
        </span>
        <span className="grid size-10 shrink-0 place-items-center rounded-full bg-[linear-gradient(180deg,#c4483a,#a02d20)] text-white shadow-[0_0_0_4px_#fff6ec,0_10px_18px_-6px_rgb(42_20_10/.5)]">
          <svg viewBox="0 0 16 16" className="size-[19px]" fill="none" stroke="currentColor" strokeWidth="2.200" strokeLinecap="round"><path d="M4 4l8 8M12 4l-8 8" /></svg>
        </span>
        <span className="h-[3px] flex-1 bg-[radial-gradient(circle,#8f3d14_1.500px,transparent_1.700px)] bg-[length:9px_3px] bg-repeat-x opacity-60" />
        <span className={cn(DISCO, 'opacity-95')}><Logo soloIsotipo alto={28} /></span>
      </div>
      <p className="mt-3 flex justify-between text-center text-[15px] leading-tight font-bold">
        <span className="w-[110px] -translate-x-[18px]">{desdeQue}{monto !== undefined && <span className="mt-1 block text-[14px] font-medium">{pesos(monto)}</span>}</span>
        <span className="w-[110px] translate-x-[18px]">Troppero{monto !== undefined && <span className="mt-1 block text-[14px] font-medium">No llegó</span>}</span>
      </p>
    </div>
  )
}

const NoLlego = ({ monto }: { monto: number }) => (
  <div className="px-3" role="img" aria-label="La transferencia salió de tu banco y no llegó a Troppero">
    <CaminoCortado desde={<Landmark className="size-8 text-[#8f3d14]" strokeWidth={1.700} />} desdeQue="Tu banco" monto={monto} />
  </div>
)

/** A dónde fue la plata y a dónde tenía que ir. */
function OtraCuenta({ monto }: { monto: number }) {
  const quieto = !!useReducedMotion()
  const destino = 'relative flex h-[66px] items-center gap-3 rounded-[18px] pr-3.5 pl-3'
  return (
    <div className="flex items-center" role="img" aria-label="La plata salió de tu banco hacia otra cuenta y no hacia la de Troppero">
      <div className="w-[82px] shrink-0 text-center">
        <span className={cn(DISCO, 'mx-auto')}><Landmark className="size-8 text-[#8f3d14]" strokeWidth={1.700} /></span>
        <b className="mt-2 block text-[15px] leading-tight">Tu banco</b>
      </div>
      <svg aria-hidden viewBox="0 0 60 146" className="h-[146px] w-[44px] shrink-0 md:w-[60px]" fill="none" preserveAspectRatio="none">
        <motion.path d="M2 60C34 60 24 33 58 33" stroke="#b4521f" strokeWidth="3.500" strokeLinecap="round" initial={quieto ? false : { pathLength: 0 }} animate={{ pathLength: 1 }} transition={{ duration: 0.8, delay: 0.25, ease: CURVA }} />
        <path d="M2 60C34 60 24 113 58 113" stroke="#8f3d14" strokeOpacity=".6" strokeWidth="3" strokeLinecap="round" strokeDasharray="1 8" />
      </svg>
      <div className="flex min-w-0 flex-1 flex-col gap-3.5">
        <p className={cn(PANEL, destino)}>
          <span className="grid size-10 shrink-0 place-items-center rounded-full bg-[#f8d9d2] text-[#a02d20]"><UserRound className="size-5" /></span>
          <span className="min-w-0 text-[14px] leading-tight font-medium">Otra cuenta<b className="titulo-display mt-0.5 block text-[20px] !leading-none font-normal tabular-nums">{pesos(monto)}</b></span>
          <Punto tono="mal" className="-top-2 -right-1.5" />
        </p>
        <p className={cn(destino, 'bg-white/45 shadow-[inset_0_0_0_1.500px_rgb(143_61_20/.28)]')}>
          <span className="grid size-10 shrink-0 place-items-center rounded-full bg-[#fffaf2]"><Logo soloIsotipo alto={17} /></span>
          <span className="min-w-0 text-[14px] leading-tight font-medium">Troppero<b className="mt-0.5 block text-[16px]">No llegó</b></span>
        </p>
      </div>
    </div>
  )
}

/** Cuánto llegó y cuánto falta, sobre lo que era. */
function Montos({ monto, recibido }: { monto: number; recibido: number | null }) {
  const quieto = !!useReducedMotion()
  const falta = recibido === null ? null : monto - recibido
  return (
    <div className={cn(PANEL, 'rounded-[20px] px-4 pt-4 pb-4 text-center md:px-5')}>
      <p className="text-[15px] leading-none font-medium text-[#5c4636]">{falta ? 'Te falta transferir' : 'Tenía que llegar'}</p>
      <p className="titulo-display mt-2 text-[40px] !leading-none tabular-nums max-[375px]:text-[34px]">{pesos(falta ?? monto)}</p>
      {recibido !== null && (
        <>
          <span aria-hidden className="mt-4 flex h-4 gap-[3px] overflow-hidden rounded-full">
            <motion.i className="block h-full origin-left bg-[linear-gradient(180deg,#5f9158,#44703f)]" style={{ width: `${(recibido / monto) * 100}%` }} initial={quieto ? false : { scaleX: 0 }} animate={{ scaleX: 1 }} transition={{ duration: 0.8, delay: 0.2, ease: CURVA }} />
            <i className="block h-full flex-1 bg-[repeating-linear-gradient(135deg,#d0694f_0_6px,#e59a83_6px_12px)]" />
          </span>
          <p className="mt-2.5 flex justify-between text-[14.500px] leading-tight font-medium">
            <span className="text-left">Llegaron <b className="font-extrabold tabular-nums">{pesos(recibido)}</b></span>
            <span className="text-right">Eran <b className="font-extrabold tabular-nums">{pesos(monto)}</b></span>
          </p>
        </>
      )}
    </div>
  )
}
