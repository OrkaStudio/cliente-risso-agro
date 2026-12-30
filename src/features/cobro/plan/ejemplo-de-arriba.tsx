/**
 * Pagó y todavía no dibujó su campo: en vez de un recuadro vacío, cómo se va a ver (Lau, 30/12: «un ejemplo
 * genérico informándole»). La foto es la del ejemplo del tutorial y los colores, los del mapa de verdad.
 */
import { useId } from 'react'
import satelite from '@/assets/tropero/satelite-demo.webp'
import { COLOR_DE_USO } from './encuadre'

const C = Math.SQRT1_2
/** El campo de ejemplo, con los alambrados a 45° como los de la foto. */
const POTREROS = [
  { n: '1', uso: 'ganadero', u: [0, 120], v: [110, 220] },
  { n: '2', uso: 'agricola', u: [120, 230], v: [110, 220] },
  { n: '3', uso: 'descanso', u: [230, 350], v: [110, 220] },
  { n: '4', uso: 'agricola', u: [0, 170], v: [0, 110] },
  { n: '5', uso: 'ganadero', u: [170, 350], v: [0, 110] },
] as const

/** `x`, `y`: dónde va el centro del campo en la foto (900 × 890); lo demás se recorta. */
export function EjemploDeArriba({ compu }: { compu: boolean }) {
  const id = useId()
  const [w, h, x, y] = compu ? [860, 430, 590, 215] : [420, 640, 210, 300]
  const punto = (u: number, v: number) => [x + (u - 175) * C + (v - 110) * C, y + (u - 175) * C - (v - 110) * C] as const
  const rect = ([a, b]: readonly [number, number], [c, d]: readonly [number, number]) => [punto(a, c), punto(b, c), punto(b, d), punto(a, d)].map((p) => p.join(',')).join(' ')
  const escala = Math.max(w / 900, h / 890)
  return (
    <svg aria-hidden viewBox={`0 0 ${w} ${h}`} preserveAspectRatio={compu ? 'xMaxYMid slice' : 'xMidYMid slice'} className="absolute inset-0 -z-10 size-full">
      <mask id={id}>
        <rect width={w} height={h} fill="#fff" />
        <polygon points={rect([0, 350], [0, 220])} fill="#000" />
      </mask>
      <image href={satelite} width={900 * escala} height={890 * escala} x={(w - 900 * escala) / 2} y={(h - 890 * escala) / 2} />
      <rect width={w} height={h} fill="#1c1a0e" fillOpacity=".5" mask={`url(#${id})`} />
      {POTREROS.map((p) => {
        const [cx, cy] = punto((p.u[0] + p.u[1]) / 2, (p.v[0] + p.v[1]) / 2)
        return (
          <g key={p.n}>
            <polygon points={rect(p.u, p.v)} fill={COLOR_DE_USO[p.uso]} fillOpacity={p.uso === 'descanso' ? 0.6 : 0.42} stroke="#fff" strokeWidth="2.500" strokeLinejoin="round" />
            {compu && <text x={cx} y={cy + 6} textAnchor="middle" fontSize="18" fontWeight="700" fill="#fff" stroke="#1c1a0e" strokeOpacity=".45" strokeWidth="3" paintOrder="stroke">{p.n}</text>}
          </g>
        )
      })}
    </svg>
  )
}
