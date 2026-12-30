/**
 * El fondo del plan del que no es fundador (Lau, 29/12: «quiero cosas abstractas»; eligió las lomas). Nada que titile.
 */
import { motion, useReducedMotion } from 'framer-motion'
import grano from '@/assets/tropero/grano.png'

const Grano = () => <span className="absolute inset-0 opacity-50 mix-blend-soft-light [background-size:120px_120px]" style={{ backgroundImage: `url(${grano})` }} />
const n1 = (v: number) => v.toFixed(1)

/** Lomas: capas que se superponen, de la luz a la tierra. */
const LOMAS = [
  { y: 150, a: 46, f: 0.3, c: ['#f7d9b8', '#efb68a'] },
  { y: 255, a: 52, f: 2.2, c: ['#f2bd90', '#dd8a56'] },
  { y: 350, a: 44, f: 4.1, c: ['#e69a66', '#c9693a'] },
  { y: 440, a: 38, f: 5.6, c: ['#d67d4a', '#ad4e22'] },
  { y: 520, a: 30, f: 1.2, c: ['#bd5d2d', '#8d3a17'] },
]
const loma = ({ y, a, f }: { y: number; a: number; f: number }) => {
  const p = Array.from({ length: 27 }, (_, i) => {
    const x = -60 + i * 20
    return `${x} ${n1(y + Math.sin(x / 92 + f) * a + Math.sin(x / 41 + f * 1.7) * a * 0.22)}`
  })
  return `M${p.join('L')}L460 640L-60 640Z`
}
function Lomas() {
  const quieto = useReducedMotion()
  return (
    <svg viewBox="0 0 400 600" preserveAspectRatio="none" className="absolute inset-0 size-full">
      <defs>
        {LOMAS.map((l, i) => <linearGradient key={i} id={`loma${i}`} x1="0" y1="0" x2=".9" y2="1"><stop offset="0" stopColor={l.c[0]} /><stop offset=".75" stopColor={l.c[1]} /></linearGradient>)}
      </defs>
      <rect width="400" height="600" fill="#fbeedd" />
      {LOMAS.map((l, i) => (
        <motion.path key={i} d={loma(l)} fill={`url(#loma${i})`} style={{ filter: 'drop-shadow(0 -6px 14px rgb(110 45 15 / .22))' }} animate={quieto ? undefined : { x: i % 2 ? [-16, 16] : [16, -16] }} transition={{ duration: 17 + i * 3, repeat: Infinity, repeatType: 'reverse', ease: 'easeInOut' }} />
      ))}
    </svg>
  )
}

export function FondoAbstracto() {
  return (
    <span aria-hidden className="absolute inset-0 -z-10 overflow-hidden">
      <Lomas />
      <Grano />
    </span>
  )
}
