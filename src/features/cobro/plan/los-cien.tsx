/**
 * Los cien fundadores, cuando el suyo ya es suyo (Lau, 29/12). Llegan en orden, entra él, los de al lado le
 * hacen lugar y todos lo saludan una vez. Después, quietos: nada titila. Los de la prueba siguen en `grilla`.
 */
import { useRef } from 'react'
import { motion, useInView, useReducedMotion } from 'framer-motion'
import { ALTO, ANCHO, lugares, PERSONA } from './lugares'

const SUAVE = [0.22, 1, 0.36, 1] as const

export function LosCien({ lugar, ocupados, suyo, etiqueta }: { /** De 1 a 100. */ lugar: number; ocupados: number; /** Ya pagó; si no, el lugar lo espera. */ suyo: boolean; etiqueta: string }) {
  const ref = useRef<SVGSVGElement>(null)
  const llego = useInView(ref, { once: true, amount: 0.35 })
  const quieto = useReducedMotion()
  const ya = llego || !!quieto
  const propio = Math.min(99, Math.max(0, lugar - 1))
  const todos = lugares(propio)
  const llenos = suyo && propio >= ocupados ? ocupados - 1 : ocupados
  const entra = 0.25 + Math.min(1, llenos / 60) * 0.9
  const yo = todos[propio]!
  const dura = (duration: number, delay: number) => (quieto ? { duration: 0 } : { duration, delay, ease: SUAVE })
  return (
    <svg ref={ref} role="img" aria-label={etiqueta} viewBox={`0 0 ${ANCHO} ${ALTO}`} className="block w-full overflow-visible">
      {todos.map((p, i) => {
        if (i === propio) return null
        const lleno = i < llenos
        return (
          <motion.g key={i} initial={false} animate={ya ? { x: p.x + p.dx, y: p.y + p.dy } : { x: p.x, y: p.y }} transition={dura(0.55, entra)}>
            <path d={PERSONA} fill="#2a140a" opacity={0.17} />
            {lleno && (
              <motion.g initial={quieto ? false : { opacity: 0, scale: 0.3, y: 5 }} animate={ya ? { opacity: 1, scale: 1, y: 0 } : undefined} transition={dura(0.34, 0.1 + (i / Math.max(1, llenos)) * (entra - 0.25))}>
                {/* El saludo: un saltito que sale de él y se va perdiendo con la distancia. */}
                <motion.path d={PERSONA} fill="#2a140a" animate={ya && !quieto ? { y: [0, -5.5, 0] } : undefined} transition={{ duration: 0.42, delay: entra + 0.45 + p.lejos / 330, ease: 'easeInOut' }} />
              </motion.g>
            )}
          </motion.g>
        )
      })}
      <g transform={`translate(${yo.x + yo.dx} ${yo.y + yo.dy})`}>
        {!quieto && <motion.circle r="15" fill="none" stroke="#b4521f" strokeWidth="2" initial={{ opacity: 0, scale: 1 }} animate={ya ? { opacity: [0, 0.6, 0], scale: [1, 1.5, 3.4] } : undefined} transition={{ duration: 1.1, delay: entra + 0.32, ease: 'easeOut' }} />}
        <motion.g initial={quieto ? false : { scale: 0 }} animate={ya ? { scale: 1 } : undefined} transition={quieto ? { duration: 0 } : { type: 'spring', stiffness: 320, damping: 17, delay: entra }}>
          <circle r="16" fill="#b4521f" />
          <circle r="16" fill="none" stroke="#fffaf2" strokeWidth="2.4" />
          <path d={PERSONA} transform="translate(0 .6) scale(1.42)" fill={suyo ? '#fffaf2' : 'none'} stroke="#fffaf2" strokeWidth={suyo ? 0 : 1.2} />
        </motion.g>
      </g>
    </svg>
  )
}
