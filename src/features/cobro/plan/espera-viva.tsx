/** Volvió de Mercado Pago y todavía no confirmó: la espera, a la vista (Lau, 29/12: «algo vivo», no un cartel quieto). */
import { motion, useReducedMotion } from 'framer-motion'
import mercadoPago from '@/assets/tropero/mercado-pago.svg'
import { Logo } from '@/components/tropero/logo'

/** De Mercado Pago a Troppero. */
export function EsperaPago() {
  const quieto = !!useReducedMotion()
  const lado = 'grid size-[68px] shrink-0 place-items-center rounded-full bg-[#fffaf2] shadow-[0_10px_22px_-12px_rgb(90_36_12/.5)]'
  return (
    <div aria-hidden className="mx-auto flex w-full max-w-[300px] items-center gap-3">
      <span className={lado}><span className="block w-[44px] overflow-hidden"><img src={mercadoPago} alt="" className="h-[30px] max-w-none" /></span></span>
      <span className="relative h-[3px] flex-1 rounded-full bg-[#5a2410]/18">
        {!quieto && <motion.i className="absolute top-1/2 -mt-[7px] size-3.5 rounded-full bg-[#b4521f]" initial={{ left: '0%', opacity: 0, x: '-50%' }} animate={{ left: ['0%', '15%', '85%', '100%'], opacity: [0, 1, 1, 0] }} transition={{ duration: 2.2, ease: 'easeInOut', repeat: Infinity, repeatDelay: 0.5 }} />}
      </span>
      <span className={lado}><Logo soloIsotipo alto={27} /></span>
    </div>
  )
}
