/** Lo que se mueve al pasar de «Por mes» a «Por año»: los números cuentan y las palabras se cruzan (Lau, 23/12). */
import { useEffect, useRef, useState } from 'react'
import { animate, AnimatePresence, motion, useReducedMotion } from 'framer-motion'
import { CURVA } from '@/lib/animacion'
import { cuantosEntraron, terminanDeEntrar } from './entran'
import { cn } from '@/lib/utils'

/** Un número que va del que estaba al nuevo contando, sin parpadear ni mover lo de al lado. */
export function Cuenta({ valor, formato }: { valor: number; formato: (n: number) => string }) {
  const ref = useRef<HTMLSpanElement>(null)
  const visto = useRef(valor)
  const quieto = useReducedMotion()
  const dar = useRef(formato)
  useEffect(() => {
    dar.current = formato
  })
  useEffect(() => {
    const el = ref.current
    if (!el || visto.current === valor) return
    if (quieto) {
      visto.current = valor
      el.textContent = dar.current(valor)
      return
    }
    // Si se toca de nuevo a mitad de camino, sigue desde donde iba.
    const viaje = animate(visto.current, valor, {
      duration: 0.7,
      ease: CURVA,
      onUpdate: (n) => {
        visto.current = n
        el.textContent = dar.current(n === valor ? n : Math.round(n))
      },
    })
    return () => viaje.stop()
  }, [valor, quieto])
  // El texto lo escribe la animación; quien usa lector de pantalla oye sólo el valor final.
  const [inicial] = useState(() => formato(valor))
  return (
    <>
      <span ref={ref} aria-hidden className="tabular-nums">{inicial}</span>
      <span className="sr-only">{formato(valor)}</span>
    </>
  )
}

/** Un texto que cambia: el viejo sube y se va mientras el nuevo entra, en el mismo lugar. */
export function Cruce({ k, className, children }: { k: string; className?: string; children: React.ReactNode }) {
  const quieto = useReducedMotion()
  return (
    <span className={cn('grid', className)}>
      <AnimatePresence initial={false}>
        <motion.span
          key={k}
          className="block [grid-area:1/1]"
          initial={quieto ? false : { opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0, transition: { duration: 0.4, ease: CURVA, delay: 0.08 } }}
          exit={quieto ? undefined : { opacity: 0, y: -8, transition: { duration: 0.16, ease: 'easeOut' } }}
        >
          {children}
        </motion.span>
      </AnimatePresence>
    </span>
  )
}

/** Los lugares que quedan: baja de 100 al número de verdad mientras la grilla se llena. */
export function LugaresQueQuedan({ libres }: { libres: number }) {
  const ref = useRef<HTMLSpanElement>(null)
  const quieto = useReducedMotion()
  useEffect(() => {
    const el = ref.current
    if (!el || quieto) return
    const ocupados = 100 - libres
    const t0 = performance.now()
    let cuadro = 0
    const paso = (t: number) => {
      const s = Math.max(0, t - t0) / 1000
      el.textContent = String(100 - Math.floor(cuantosEntraron(ocupados, s) + 1e-6))
      if (s < terminanDeEntrar(ocupados)) cuadro = requestAnimationFrame(paso)
    }
    cuadro = requestAnimationFrame(paso)
    return () => {
      cancelAnimationFrame(cuadro)
      el.textContent = String(libres)
    }
  }, [libres, quieto])
  return <span ref={ref} aria-hidden>{libres}</span>
}
