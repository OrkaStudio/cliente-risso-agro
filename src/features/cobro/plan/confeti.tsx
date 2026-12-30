/** Festejo al entrar el pago (Lau, 30/12): una sola tirada de papelitos con los colores de Troppero, y se limpia sola. */
import { useReducedMotion } from 'framer-motion'
import { useEffect, useRef } from 'react'
import { createPortal } from 'react-dom'

const COLORES = ['#b8552a', '#e08a55', '#e6b957', '#4e7a4a', '#93a85a', '#f4c9a0']
const DURA = 4200

export function Confeti() {
  const quieto = useReducedMotion()
  const lienzo = useRef<HTMLCanvasElement>(null)
  useEffect(() => {
    const c = lienzo.current
    const g = c?.getContext('2d')
    if (quieto || !c || !g) return
    const ancho = window.innerWidth
    const alto = window.innerHeight
    const dpr = Math.min(window.devicePixelRatio || 1, 2)
    c.width = ancho * dpr
    c.height = alto * dpr
    g.scale(dpr, dpr)
    const al = (a: number, b: number) => a + Math.random() * (b - a)
    // Dos tiros desde los costados, hacia el medio.
    const fuerza = Math.min(alto, 900)
    const papeles = Array.from({ length: ancho < 700 ? 90 : 150 }, (_, i) => {
      const lado = i % 2 ? 1 : -1
      return {
        x: lado < 0 ? -10 : ancho + 10,
        y: alto * 0.62,
        vx: -lado * al(0.25, 1.3) * Math.min(ancho, 1100),
        vy: -al(0.75, 1.75) * fuerza,
        sale: al(0, 0.22),
        w: al(6, 11),
        h: al(9, 15),
        giro: al(0, 6.28),
        vg: al(-5, 5),
        vuelta: al(0, 6.28),
        vv: al(5, 11),
        redondo: Math.random() < 0.22,
        color: COLORES[i % COLORES.length],
      }
    })
    let cuadro = 0
    const inicio = performance.now()
    const dibujar = (ahora: number) => {
      const t = ahora - inicio
      g.clearRect(0, 0, ancho, alto)
      if (t >= DURA) return
      g.globalAlpha = Math.min(1, (DURA - t) / 900)
      for (const p of papeles) {
        const s = t / 1000 - p.sale
        if (s < 0) continue
        // El aire los frena y después caen parejo.
        const freno = (1 - Math.exp(-1.9 * s)) / 1.9
        const x = p.x + p.vx * freno + Math.sin(s * 2.4 + p.giro) * 14
        const y = p.y + p.vy * freno + 175 * s * s * (1 / (1 + 0.32 * s))
        g.save()
        g.translate(x, y)
        g.rotate(p.giro + p.vg * freno)
        g.scale(1, Math.cos(p.vuelta + p.vv * s))
        g.fillStyle = p.color
        g.beginPath()
        if (p.redondo) g.arc(0, 0, p.w / 2, 0, 6.3)
        else g.rect(-p.w / 2, -p.h / 2, p.w, p.h)
        g.fill()
        g.restore()
      }
      cuadro = requestAnimationFrame(dibujar)
    }
    cuadro = requestAnimationFrame(dibujar)
    return () => cancelAnimationFrame(cuadro)
  }, [quieto])
  if (quieto) return null
  return createPortal(<canvas ref={lienzo} aria-hidden data-confeti className="pointer-events-none fixed inset-0 z-[90] size-full" />, document.body)
}
