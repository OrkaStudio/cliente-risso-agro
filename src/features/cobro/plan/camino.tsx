import { motion, useReducedMotion } from 'framer-motion'

/**
 * De un pago al otro, con «Hoy» parado donde va (Lau, 29/12: los cuadritos no decían qué medían).
 * También en la prueba, del día que empezó al que termina.
 */
export function Camino({ parte, desde, hasta, faltan }: { parte: number; /** Sin fecha si todavía no empezó: renovó antes. */ desde?: string; hasta: string; /** Sin esto, los días ya se dicen arriba. */ faltan?: string }) {
  const quieto = useReducedMotion()
  // El cartel no se sale por las puntas, ni recién pagado ni el último día.
  const donde = (p: number) => `clamp(25px, ${(p * 100).toFixed(1)}%, calc(100% - 25px))`
  const mover = quieto ? { duration: 0 } : { duration: 0.9, delay: 0.15, ease: [0.22, 1, 0.36, 1] as const }
  return (
    <div>
      <div aria-hidden className="relative h-3 rounded-full bg-[#eadfce] shadow-[inset_0_1px_2px_rgb(74_30_12/.16)]">
        <motion.i className="absolute inset-y-0 left-0 rounded-full bg-[linear-gradient(180deg,#cc6d3f,#a94d1c)]" initial={quieto ? false : { width: donde(0) }} animate={{ width: donde(parte) }} transition={mover} />
        <motion.b className="absolute top-1/2 rounded-full bg-[#2a140a] px-[11px] py-[7px] text-[14px] leading-none font-bold text-[#fffaf2] shadow-[0_0_0_3px_#fffaf2]" style={{ x: '-50%', y: '-50%' }} initial={quieto ? false : { left: donde(0) }} animate={{ left: donde(parte) }} transition={mover}>Hoy</motion.b>
      </div>
      <p className="mt-[15px] grid grid-cols-[1fr_auto_1fr] items-baseline gap-1.5 text-[14px] leading-tight font-semibold whitespace-nowrap text-[#5c4636] max-[340px]:gap-1 max-[340px]:text-[11.5px] max-[340px]:tracking-[-0.02em]">
        <span aria-hidden className="text-left">{desde}</span>
        <b className="text-[16px] font-extrabold text-[#2a140a] max-[340px]:text-[13.5px]">{faltan}</b>
        <span aria-hidden className="text-right">{hasta}</span>
      </p>
    </div>
  )
}
