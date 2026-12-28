import { ArrowUpRight } from 'lucide-react'
import grano from '@/assets/tropero/grano.png'
import { Logo } from '@/components/tropero/logo'

/**
 * El acceso como la landing (Lau, 30/11: «dejá el formulario solo, agregale detalles al
 * fondo y centralo»). Una sola columna: la barra con el logo y «Ver cómo funciona» en
 * los bordes, el formulario centrado y, detrás, el fondo de troppero.com: la aurora,
 * las líneas de los potreros y el grano.
 */

/** El fondo de la landing: aurora, potreros dibujados con una línea fina y grano. */
export function FondoLanding() {
  return (
    <div aria-hidden className="pointer-events-none fixed inset-0 -z-10 overflow-hidden bg-[#fff1da]">
      <div className="absolute inset-0 bg-[radial-gradient(48%_62%_at_92%_4%,#ff9d57_0,transparent_72%),radial-gradient(46%_60%_at_2%_100%,#9fd39b_0,transparent_72%),radial-gradient(44%_56%_at_58%_108%,#ffd25e_0,transparent_74%),radial-gradient(36%_40%_at_30%_0,#ffe3b8_0,transparent_75%)] opacity-80" />
      {/* Los alambrados: una grilla de potreros torcida, como se ven desde arriba. */}
      <svg className="absolute inset-0 size-full" viewBox="0 0 1440 900" preserveAspectRatio="xMidYMid slice">
        <g fill="none" stroke="#8a6a4a" strokeOpacity=".14" strokeWidth="1.2" vectorEffect="non-scaling-stroke">
          <path d="M-40 170 L320 90 L700 200 L1080 120 L1480 210" />
          <path d="M-40 480 L280 410 L640 520 L1040 430 L1480 520" />
          <path d="M-40 780 L360 700 L720 820 L1100 740 L1480 830" />
          <path d="M320 -40 L320 90 L280 410 L360 700 L330 940" />
          <path d="M700 -40 L700 200 L640 520 L720 820 L700 940" />
          <path d="M1080 -40 L1080 120 L1040 430 L1100 740 L1080 940" />
        </g>
      </svg>
      {/* Un claro detrás del formulario (en la compu lo cubre la card). */}
      <div className="absolute top-1/2 md:hidden left-1/2 h-[min(820px,120vh)] w-[min(820px,140vw)] -translate-x-1/2 -translate-y-1/2 rounded-full bg-[radial-gradient(closest-side,rgb(255_248_236/.92),rgb(255_248_236/.6)_55%,transparent)]" />
      <div className="absolute inset-0 opacity-45 mix-blend-multiply" style={{ backgroundImage: `url(${grano})`, backgroundSize: '160px' }} />
    </div>
  )
}

/** Arriba, a todo el ancho: el logo a la izquierda y, a la derecha, un botón que dice a dónde lleva. */
export function BarraAcceso({ conSalida = true }: { conSalida?: boolean }) {
  return (
    <header className="mx-auto flex w-full max-w-[1200px] items-center justify-between gap-3">
      <a href="https://troppero.com" aria-label="Troppero" className="inline-flex h-11 items-center">
        <Logo alto={22} className="md:hidden" />
        <Logo alto={26} className="hidden md:block" />
      </a>
      {/* En una invitación no se ofrece salir a la landing (Lau, 05/12): lo único que tiene que hacer es entrar. Tampoco al crear o cambiar la contraseña: ya es cliente (28/12). */}
      {conSalida && <a
        href="https://troppero.com"
        className="inline-flex h-10 items-center gap-1.5 rounded-full bg-white/80 pr-3 pl-4 text-[14px] font-medium text-[#33261a] shadow-[0_6px_18px_-10px_rgb(120_60_10/.5),inset_0_0_0_1px_rgb(51_38_26/.1)] backdrop-blur-sm transition-colors hover:bg-white md:h-11 md:text-[14.5px]"
      >
        Ver cómo funciona
        <ArrowUpRight className="size-4" strokeWidth={2.2} aria-hidden />
      </a>}
    </header>
  )
}
