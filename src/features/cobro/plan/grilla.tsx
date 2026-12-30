import { useEffect, useRef } from 'react'
import { cn } from '@/lib/utils'
import { cuantosEntraron, terminanDeEntrar } from './entran'

/** Una persona: la cabeza y los hombros. */
function persona(L: CanvasRenderingContext2D, x: number, y: number, u: number, color: string, linea: number) {
  L.beginPath()
  L.arc(x, y + u * 0.27, u * 0.27, 0, 7)
  L.moveTo(x + u * 0.55, y + u * 1.24)
  L.ellipse(x, y + u * 1.24, u * 0.55, u * 0.56, 0, 0, Math.PI, true)
  L.closePath()
  if (linea) {
    L.strokeStyle = color
    L.lineWidth = linea
    L.stroke()
  } else {
    L.fillStyle = color
    L.fill()
  }
}

const tono = (i: number) => {
  const m = (((i * 37) % 11) / 10) * 0.42
  return `rgb(${[74, 28, 10].map((a, j) => Math.round(a + ([128, 54, 20][j]! - a) * m)).join()})`
}

/**
 * Los cien lugares de fundador: llenos los ocupados, en contorno los libres y, en su círculo,
 * el del productor (`tuyo`: ya es suyo; si no, el que le toca). Los ocupados son los reales.
 */
export function Grilla({ lugar, ocupados, tuyo, etiqueta, alto = 112 }: { /** «llena»: lo que le deje la tarjeta. */ alto?: number | 'llena'; lugar: number; ocupados: number; tuyo: boolean; etiqueta: string }) {
  const ref = useRef<HTMLCanvasElement>(null)
  useEffect(() => {
    const c = ref.current
    const L = c?.getContext('2d')
    if (!c || !L) return
    const quieto = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    const n = Math.min(99, Math.max(0, lugar - 1))
    const suave = (x: number) => 1 - (1 - Math.min(1, Math.max(0, x))) ** 3
    const t0 = performance.now()
    // `ocupados` cuenta el lugar propio sólo si ya es suyo.
    const total = tuyo && n >= ocupados ? ocupados - 1 : ocupados
    const fin = terminanDeEntrar(total)
    let cuadro = 0
    let visible = true
    let relleno = 18
    const medir = () => (relleno = -parseFloat(getComputedStyle(c).marginLeft) || 18)
    medir()

    const dibujar = (t: number) => {
      const d = Math.min(3, window.devicePixelRatio || 1)
      const w = c.clientWidth
      const ALTO = c.clientHeight
      // Todavía no tiene tamaño (recién aparece o se está yendo): se espera, si no el radio da negativo y se corta el dibujo.
      if (w <= relleno * 2 || ALTO <= 16) {
        if (!quieto && visible) cuadro = requestAnimationFrame(dibujar)
        return
      }
      const W = Math.round(w * d)
      const H = Math.round(ALTO * d)
      if (c.width !== W || c.height !== H) {
        c.width = W
        c.height = H
      }
      L.setTransform(d, 0, 0, d, 0, 0)
      L.clearRect(0, 0, w, ALTO)
      const s = (t - t0) / 1000
      const entraron = cuantosEntraron(total, s)
      // El lienzo se sale del relleno de la tarjeta: la grilla queda alineada con el texto.
      const margen = relleno
      const paso = (w - margen * 2 + 4) / 20
      const fila = (ALTO - 16) / 5
      const u = Math.min(paso * 0.7, fila * 0.68)
      const centro = (i: number): [number, number] => [margen - 2 + ((i % 20) + 0.5) * paso, 8 + Math.floor(i / 20) * fila + (fila - u * 1.24) / 2]
      for (let i = 0; i < 100; i++) {
        if (i === n) continue
        const e = quieto ? 1 : suave(s * 1.6 - ((i % 20) + Math.floor(i / 20) * 3) / 36)
        if (e <= 0) continue
        const [x, y] = centro(i)
        // Cuánto se llenó este lugar: entran en orden, con un saltito.
        const va = quieto ? 1 : Math.min(1, Math.max(0, entraron - i))
        const lleno = i < total && va > 0
        // Cada tanto pasa una onda suave por los que ya están.
        const onda = quieto || s < fin + 1 || i >= total ? 0 : 2.4 * Math.exp(-((((s - fin - 1) % 7) * 22 - (i % 20) - Math.floor(i / 20) * 2) ** 2) / 5)
        const alLado = Math.abs(i - n) === 1 || Math.abs(i - n) === 20
        L.globalAlpha = e * (alLado ? 0.55 : 1) * (lleno ? 1 : 0.3)
        if (lleno) persona(L, x, y - Math.sin(va * Math.PI) * 5 - onda, u * (0.7 + 0.3 * va), tono(i), 0)
        else persona(L, x, y + 0.5 + (1 - e) * 5, u * 0.92, 'rgb(120,52,22)', 1)
      }
      const e = quieto ? 1 : suave((s - fin + 0.2) * 1.8)
      if (e > 0) {
        const [x0, y0] = centro(n)
        const y = y0 + u * 0.62
        const radio = Math.min(paso * 0.72, fila * 0.68) * (0.6 + 0.4 * e)
        const x = Math.max(margen + radio, Math.min(w - margen - radio, x0))
        const late = quieto ? 0.5 : 0.5 + 0.5 * Math.sin(s * 1.5)
        L.save()
        L.globalAlpha = e
        L.shadowColor = 'rgba(90,36,12,.35)'
        L.shadowBlur = 10 * d
        L.shadowOffsetY = 2 * d
        L.fillStyle = '#fffaf2'
        L.beginPath()
        L.arc(x, y, radio, 0, 7)
        L.fill()
        L.restore()
        L.globalAlpha = e * (0.55 - 0.35 * late)
        L.strokeStyle = '#fffaf2'
        L.lineWidth = 1.5
        L.beginPath()
        L.arc(x, y, radio + 2.5 + 2.5 * late, 0, 7)
        L.stroke()
        L.globalAlpha = e
        persona(L, x, y - radio * 0.62, radio * 1.02, '#b4521f', tuyo ? 0 : 1.4)
      }
      L.globalAlpha = 1
      if (!quieto && visible) cuadro = requestAnimationFrame(dibujar)
    }
    // Fuera de la vista no gasta batería; con «reducir movimiento» se dibuja una vez por tamaño.
    const io = new IntersectionObserver(([x]) => {
      const antes = visible
      visible = !!x?.isIntersecting
      if (visible && !antes && !quieto) cuadro = requestAnimationFrame(dibujar)
    })
    const ro = new ResizeObserver(() => {
      medir()
      if (quieto) dibujar(performance.now())
    })
    io.observe(c)
    ro.observe(c)
    cuadro = requestAnimationFrame(dibujar)
    return () => {
      visible = false
      cancelAnimationFrame(cuadro)
      io.disconnect()
      ro.disconnect()
    }
  }, [lugar, ocupados, tuyo, alto])
  return <canvas ref={ref} role="img" aria-label={etiqueta} className={cn('-mx-[var(--pa)] block w-[calc(100%+2*var(--pa))] max-w-none', alto === 'llena' && 'absolute inset-y-0 h-full')} style={alto === 'llena' ? undefined : { height: alto }} />
}
