/** Qué pasó con la transferencia, dibujado: se entiende antes de leer (Lau, 23/12). */
import { motion, useReducedMotion } from 'framer-motion'
import { cn } from '@/lib/utils'
import { pesos } from '../reglas'
import type { MotivoRechazo } from './rechazo'

const TERRA = '#b85c2e'
const TINTA = '#2a140a'

export function DibujoRechazo({ motivo, monto, recibido }: { motivo: MotivoRechazo | null; monto: number; recibido: number | null }) {
  if (motivo === 'monto') return <Montos monto={monto} recibido={recibido} />
  if (motivo === 'no_llego') return <NoLlego />
  if (motivo === 'otra_cuenta') return <OtraCuenta />
  return <Comprobantes />
}

const PAPEL = 'M0 0h64v84l-8-6-8 6-8-6-8 6-8-6-8 6-8-6-8 6z'
const Papel = () => (
  <>
    <path d={PAPEL} fill="#fffdf8" />
    <circle cx="32" cy="16" r="8" fill="#93a85a" />
    <path d="m28.500 16 2.500 2.500 4.500-5" fill="none" stroke="#fff" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
    <path d="M14 36h36" stroke={TINTA} strokeWidth="5" strokeLinecap="round" />
    <path d="M10 49h44M10 58h30M10 67h38" stroke="#d8c3b2" strokeWidth="3" strokeLinecap="round" />
  </>
)

/** La foto que no sirve al lado de la que sí. */
function Comprobantes() {
  return (
    <div className="flex justify-center gap-5" role="img" aria-label="Una foto borrosa y cortada no sirve; una donde se ve todo el comprobante, sí">
      {[false, true].map((si) => (
        <div key={String(si)} className="w-[116px] text-center md:w-[132px]">
          <div className="relative">
            <svg viewBox="0 0 104 112" className="w-full overflow-hidden rounded-[16px] bg-[#5a2f1a]">
              {si ? (
                <g transform="translate(20 14)"><Papel /></g>
              ) : (
                <g transform="translate(38 30) rotate(17 32 40) scale(1.22)" style={{ filter: 'blur(2.2px)' }}><Papel /></g>
              )}
            </svg>
            <Sello si={si} className="absolute -right-2 -bottom-2" />
          </div>
          <p className="mt-3 text-[14px] font-bold">{si ? 'Así se lee' : 'Así no se lee'}</p>
        </div>
      ))}
    </div>
  )
}

function Sello({ si, className }: { si: boolean; className?: string }) {
  return (
    <span className={cn('grid size-8 place-items-center rounded-full border-[3px] border-[#fbe9d8] text-white', si ? 'bg-[#5a6f37]' : 'bg-[#a8322a]', className)}>
      <svg viewBox="0 0 16 16" className="size-4" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round">
        <path d={si ? 'm3.500 8.500 3 3 6-7' : 'M4.500 4.500l7 7M11.500 4.500l-7 7'} />
      </svg>
    </span>
  )
}

const Banco = ({ x, y }: { x: number; y: number }) => (
  <g transform={`translate(${x} ${y})`}>
    <circle r="27" fill="#fffdf8" />
    <path d="M-13 -4 0 -12 13 -4zM-9 0v8M-3 0v8M3 0v8M9 0v8M-13 12h26" fill="none" stroke={TINTA} strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />
  </g>
)
/** La cuenta de Troppero: con la T de la marca, y apagada mientras no llegó nada. */
const Troppero = ({ x, y }: { x: number; y: number }) => (
  <g transform={`translate(${x} ${y})`}>
    <circle r="26" fill="#fffdf8" fillOpacity=".55" stroke={TERRA} strokeWidth="2" strokeDasharray="5 5" />
    <path d="M-9 -8H9M0 -8V10" fill="none" stroke={TERRA} strokeWidth="6" strokeLinecap="round" />
  </g>
)
const Marca = ({ x, y, children }: { x: number; y: number; children: string }) => (
  <g transform={`translate(${x} ${y})`}>
    <circle r="16" fill="#a8322a" stroke="#fbe9d8" strokeWidth="3" />
    <text textAnchor="middle" y="6.500" fontSize="18" fontWeight="800" fill="#fff">{children}</text>
  </g>
)
const Nombre = ({ x, y, children }: { x: number; y: number; children: string }) => (
  <text x={x} y={y} textAnchor="middle" fontSize="13.500" fontWeight="700" fill={TINTA}>{children}</text>
)

/** La plata viaja por el camino; con «menos movimiento», queda quieta al final. */
function Plata({ xs, ys }: { xs: number[]; ys: number[] }) {
  const quieto = useReducedMotion()
  const n = xs.length - 1
  if (quieto) return <circle cx={xs[n]} cy={ys[n]} r="6" fill={TERRA} />
  return (
    <motion.circle
      r="6"
      fill={TERRA}
      initial={{ cx: xs[0], cy: ys[0], opacity: 0 }}
      animate={{ cx: xs, cy: ys, opacity: xs.map((_, i) => (i === 0 || i === n ? 0 : 1)) }}
      transition={{ duration: 2.2, ease: 'easeInOut', repeat: Infinity, repeatDelay: 1.4 }}
    />
  )
}

function NoLlego() {
  return (
    <svg viewBox="0 0 320 124" className="mx-auto w-full max-w-[380px]" role="img" aria-label="La transferencia salió de tu banco y no llegó a Troppero">
      <path d="M78 46H144" stroke={TERRA} strokeWidth="3" strokeLinecap="round" />
      <path d="M178 46H236" stroke={TERRA} strokeOpacity=".5" strokeWidth="3" strokeLinecap="round" strokeDasharray="2 9" />
      <Plata xs={[78, 100, 122, 144]} ys={[46, 46, 46, 46]} />
      <Banco x={48} y={46} />
      <Marca x={161} y={46}>?</Marca>
      <Troppero x={270} y={46} />
      <Nombre x={48} y={98}>Tu banco</Nombre>
      <Nombre x={270} y={98}>Troppero</Nombre>
    </svg>
  )
}

function OtraCuenta() {
  return (
    <svg viewBox="0 0 320 168" className="mx-auto w-full max-w-[380px]" role="img" aria-label="La plata salió de tu banco hacia otra cuenta y no hacia la de Troppero">
      <path d="M78 80C120 80 112 34 160 34" fill="none" stroke={TERRA} strokeWidth="3" strokeLinecap="round" />
      <path d="M78 80C120 80 112 130 160 130" fill="none" stroke={TERRA} strokeOpacity=".5" strokeWidth="3" strokeLinecap="round" strokeDasharray="2 9" />
      <Plata xs={[78, 104, 121, 146, 160]} ys={[80, 73, 57, 36, 34]} />
      <Banco x={48} y={80} />
      <circle cx="188" cy="34" r="26" fill="#fffdf8" />
      <Marca x={188} y={34}>!</Marca>
      <Troppero x={188} y={130} />
      <Nombre x={48} y={128}>Tu banco</Nombre>
      <text x="222" y="39" fontSize="13.500" fontWeight="700" fill={TINTA}>Otra cuenta</text>
      <text x="222" y="135" fontSize="13.500" fontWeight="700" fill={TINTA}>Troppero</text>
    </svg>
  )
}

function Montos({ monto, recibido }: { monto: number; recibido: number | null }) {
  const quieto = useReducedMotion()
  const dif = recibido === null ? 0 : monto - recibido
  return (
    <div className="flex flex-col gap-3.5">
      {[{ t: 'Tenía que llegar', n: monto, c: 'bg-[#2a140a]' }, ...(recibido === null ? [] : [{ t: 'Llegó', n: recibido, c: 'bg-principal' }])].map((f, i) => (
        <div key={f.t}>
          <p className="flex items-baseline justify-between gap-3 text-[15px] font-semibold">
            {f.t}
            <b className="titulo-display text-[22px] tabular-nums">{pesos(f.n)}</b>
          </p>
          <span aria-hidden className="mt-1.5 block h-3 overflow-hidden rounded-full bg-white/50">
            <motion.span className={cn('block h-full origin-left rounded-full', f.c)} style={{ width: `${(f.n / monto) * 100}%` }} initial={quieto ? false : { scaleX: 0 }} animate={{ scaleX: 1 }} transition={{ duration: 0.7, delay: 0.25 + i * 0.15, ease: [0.22, 1, 0.36, 1] }} />
          </span>
        </div>
      ))}
      {dif > 0 && (
        <p className="flex items-baseline justify-between gap-3 rounded-[14px] bg-white/65 px-3.5 py-2.5 text-[15px] font-bold text-[#a8322a]">
          Faltan
          <b className="titulo-display text-[22px] tabular-nums">{pesos(dif)}</b>
        </p>
      )}
    </div>
  )
}
