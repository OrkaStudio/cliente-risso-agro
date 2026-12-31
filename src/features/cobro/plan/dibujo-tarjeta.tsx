import mercadoPago from '@/assets/tropero/mercado-pago.svg'
import { cn } from '@/lib/utils'
import type { ConQuePaga } from './tarjeta'

/** La tarjeta con la que paga, para reconocerla de un vistazo (Lau, 31/12: en un renglón «pasa muy desapercibido»). */
export function DibujoTarjeta({ paga, }: { paga: ConQuePaga | null }) {
  const dice = !paga ? 'Tu tarjeta' : paga.sale === 'saldo' ? 'Saldo en cuenta' : paga.nombre
  return (
    <div
      role="img"
      aria-label={`${dice}${paga?.final ? `, termina en ${paga.final}` : ''}, por Mercado Pago`}
      className={cn('relative flex shrink-0 flex-col justify-between overflow-hidden bg-[radial-gradient(130%_150%_at_10%_0%,#6b4530_0%,#452517_48%,#2a140a_100%)] text-left text-[#fff3e6] shadow-[inset_0_1px_0_rgb(255_255_255/.18),0_12px_22px_-12px_rgb(42_20_10/.7)]', 'h-[82px] w-[128px] rounded-[11px] p-2.5 max-[340px]:w-[116px]')}
    >
      <span className="flex items-center justify-between">
        <span className="h-[14px] w-[20px] rounded-[4px] bg-[linear-gradient(135deg,#f0d59a,#c99a4b)]" />
        <span className="rounded-full bg-white px-1.5 py-[3px]"><img src={mercadoPago} alt="" className="h-[11px]" /></span>
      </span>
      <span>
        {/* Antes del primer cobro no se sabe el número: va la marca sola, más grande. */}
        {paga?.final && <span className="block text-[15px] leading-none font-bold tracking-[.06em] tabular-nums">•••• {paga.final}</span>}
        <span className={cn('mt-1 block leading-none', paga?.final ? 'text-[12px] font-medium' : 'text-[14px] font-bold')}>{dice}</span>
      </span>
    </div>
  )
}
