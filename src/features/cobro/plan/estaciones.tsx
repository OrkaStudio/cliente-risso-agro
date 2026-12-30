/**
 * Qué pasó, dónde está hoy y qué sigue: el mismo recorrido de tres pasos en todos los momentos del plan
 * (Lau, 30/12: «algo que varíe y se adapte a los demás casos y que sea visual»). El color dice cómo viene cada uno.
 */
import { motion, useReducedMotion } from 'framer-motion'
import { Logo } from '@/components/tropero/logo'
import { cn } from '@/lib/utils'

const CURVA = [0.22, 1, 0.36, 1] as const
const TRAZO = { fill: 'none', stroke: 'currentColor', strokeLinecap: 'round', strokeLinejoin: 'round' } as const

/** Se dibuja solo: lo hecho, hecho. */
export function Tilde({ className, espera = 0.15 }: { className?: string; espera?: number }) {
  const quieto = !!useReducedMotion()
  return (
    <svg aria-hidden viewBox="0 0 24 24" className={className} strokeWidth="3" {...TRAZO}>
      <motion.path d="m5 12.500 4.500 4.500L19 7.500" initial={quieto ? false : { pathLength: 0 }} animate={{ pathLength: 1 }} transition={{ duration: 0.5, delay: espera, ease: CURVA }} />
    </svg>
  )
}

type Tipo = 'hecho' | 'mal' | 'corte' | 'hoy' | 'revisando' | 'pausa' | 'dia' | 'renueva' | 'marca'
export type Estacion = { tipo: Tipo; titulo: string; texto?: string }

/** Los que ya son un hecho tienen cuerpo; lo que falta queda claro y plano. */
const ALTO = 'shadow-[inset_0_1px_0_rgb(255_255_255/.28),0_8px_14px_-7px_rgb(42_20_10/.55)]'
const FONDO: Record<Tipo, string> = {
  hecho: 'bg-[linear-gradient(180deg,#5f9158,#44703f)] text-white ' + ALTO,
  mal: 'bg-[linear-gradient(180deg,#c4483a,#a02d20)] text-white ' + ALTO,
  corte: 'bg-[linear-gradient(180deg,#7a6857,#5a4a3c)] text-white ' + ALTO,
  hoy: 'bg-[linear-gradient(180deg,#cc6d3f,#a94d1c)] text-white ' + ALTO,
  revisando: 'bg-[#fbe6d8] text-[#8f3d14]',
  pausa: 'bg-[linear-gradient(180deg,#452517,#2a140a)] text-[#fff3e6] ' + ALTO,
  dia: 'bg-[#fbe6d8] text-[#8f3d14]',
  renueva: 'bg-[#fbe6d8] text-[#8f3d14]',
  marca: 'bg-[#f3eadb]',
}

function Dibujo({ tipo }: { tipo: Tipo }) {
  if (tipo === 'hecho') return <Tilde className="size-6" />
  if (tipo === 'marca') return <Logo soloIsotipo alto={19} />
  return (
    <svg aria-hidden viewBox="0 0 24 24" className="size-[22px]" strokeWidth="2.2" {...TRAZO}>
      {(tipo === 'mal' || tipo === 'corte') && <path d="M7 7l10 10M17 7 7 17" strokeWidth="2.8" />}
      {tipo === 'hoy' && <circle cx="12" cy="12" r="4.500" fill="currentColor" stroke="none" />}
      {tipo === 'pausa' && <path d="M9 7v10M15 7v10" strokeWidth="3" />}
      {tipo === 'dia' && <path d="M6 5h12a2 2 0 0 1 2 2v11a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2ZM4 10h16M8.500 3v3.500M15.500 3v3.500" strokeWidth="1.8" />}
      {tipo === 'renueva' && <path d="M4.500 11a7.600 7.600 0 0 1 13.400-4L20 9.200M20 4.800v4.400h-4.400M19.500 13a7.600 7.600 0 0 1-13.400 4L4 14.800M4 19.200v-4.400h4.400" strokeWidth="1.8" />}
      {tipo === 'revisando' && <path d="M6 3.500h12v17l-2-1.500-2 1.500-2-1.500-2 1.500-2-1.500-2 1.500zM9.500 8.500h5M9.500 12.500h5" strokeWidth="1.7" />}
    </svg>
  )
}

export function Estaciones({ pasos, etiqueta, className }: { pasos: Estacion[]; etiqueta: string; className?: string }) {
  const quieto = !!useReducedMotion()
  // Hasta dónde llegó: ese tramo va pintado y el que falta, punteado.
  const aca = pasos.findIndex((p) => p.tipo === 'hoy' || p.tipo === 'revisando')
  return (
    <ol aria-label={etiqueta} className={cn('flex', className)}>
      {pasos.map((p, i) => (
        <li key={p.titulo} aria-current={i === aca ? 'step' : undefined} className="relative flex min-w-0 flex-1 flex-col items-center px-0.5 text-[14px] leading-[1.25] font-medium text-[#5c4636] max-[340px]:text-[12.5px]">
          <motion.span className={cn('relative z-10 grid size-12 place-items-center rounded-full', FONDO[p.tipo])} initial={quieto ? false : { scale: 0.6, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} transition={{ duration: 0.4, delay: i * 0.18, ease: CURVA }}>
            <Dibujo tipo={p.tipo} />
            {p.tipo === 'revisando' && (
              <motion.svg aria-hidden viewBox="0 0 48 48" className="absolute inset-0" fill="none" animate={quieto ? undefined : { rotate: 360 }} transition={{ duration: 3.2, repeat: Infinity, ease: 'linear' }}>
                <circle cx="24" cy="24" r="22.500" stroke="#b4521f" strokeWidth="3" strokeLinecap="round" strokeDasharray="46 200" />
              </motion.svg>
            )}
          </motion.span>
          {i < pasos.length - 1 && (
            <span aria-hidden className={cn('absolute top-[23px] left-[calc(50%+29px)] h-[3px] w-[calc(100%-58px)]', i >= aca ? 'bg-[radial-gradient(circle,#c9a88c_1.5px,transparent_1.7px)] bg-[length:9px_3px] bg-repeat-x' : 'overflow-hidden rounded-full bg-[#eadfce]')}>
              {i < aca && <motion.i className={cn('block h-full rounded-full', p.tipo === 'hecho' ? 'bg-estado-bien' : 'bg-[#b4521f]')} initial={quieto ? false : { width: 0 }} animate={{ width: '100%' }} transition={{ duration: 0.7, delay: 0.35, ease: CURVA }} />}
            </span>
          )}
          <b className="mt-2.5 text-[15px] font-extrabold text-[#2a140a] max-[340px]:text-[13.5px]">{p.titulo}</b>
          {p.texto && <span className="text-balance">{p.texto}</span>}
        </li>
      ))}
    </ol>
  )
}
