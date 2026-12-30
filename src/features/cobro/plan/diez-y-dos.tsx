/**
 * Lo que da el año, con un solo dibujo en todas las pantallas (Lau, 29/12: «debemos unificar»): los doce
 * meses, diez que paga y dos de regalo. En proporción: cada mes ocupa lo mismo.
 */
import { motion, useReducedMotion } from 'framer-motion'
import { cn } from '@/lib/utils'

const SUAVE = [0.22, 1, 0.36, 1] as const

export function DiezYDos({ className }: { className?: string }) {
  const quieto = useReducedMotion()
  return (
    <div role="img" aria-label="Pagás 10 meses y 2 son gratis" className={cn('@container', className)}>
      <div aria-hidden className="grid h-10 grid-cols-12 gap-[3px]">
        {Array.from({ length: 12 }, (_, i) => {
          const gratis = i > 9
          return (
            <motion.span
              key={i}
              className={cn('grid place-items-center rounded-[6px] shadow-[inset_0_1px_0_rgb(255_255_255/.25)] first:rounded-l-[16px] last:rounded-r-[16px]', gratis ? 'bg-[linear-gradient(180deg,#5f9158,#44703f)] text-white' : 'bg-[linear-gradient(180deg,#c9683a,#a94d1c)]')}
              initial={quieto ? false : gratis ? { scale: 0 } : { opacity: 0, scaleY: 0.3 }}
              whileInView={gratis ? { scale: 1 } : { opacity: 1, scaleY: 1 }}
              viewport={{ once: true, amount: 0.6 }}
              transition={quieto ? { duration: 0 } : gratis ? { type: 'spring', visualDuration: 0.4, bounce: 0.35, delay: 0.55 + (i - 10) * 0.12 } : { duration: 0.35, delay: i * 0.04, ease: SUAVE }}
            >
              {gratis && (
                <svg viewBox="0 0 20 20" className="size-[clamp(15px,5cqw,20px)]" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinejoin="round" strokeLinecap="round">
                  <path d="M3 7.500h14v3H3zM4.300 10.500v6h11.400v-6M10 7.500v9M10 7.500C8 7.500 5.800 6.600 6.200 4.700 6.600 3 9.200 3.400 10 7.500ZM10 7.500c2 0 4.200-.9 3.800-2.800C13.400 3 10.800 3.400 10 7.500Z" />
                </svg>
              )}
            </motion.span>
          )
        })}
      </div>
      <p aria-hidden className="mt-2 flex justify-between gap-2 text-[14.5px] leading-tight font-bold whitespace-nowrap">
        <span>Pagás 10 meses</span>
        <span className="text-estado-bien-texto">2 gratis</span>
      </p>
    </div>
  )
}
