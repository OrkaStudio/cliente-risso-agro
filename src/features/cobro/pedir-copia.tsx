import { LogoWhatsapp } from '@/components/tropero/audio-whatsapp'
import { cn } from '@/lib/utils'
import { usePedirCopia } from './use-pedir-copia'

/** Lo que pasó con el pedido: el número de trámite o por qué no salió. */
export function ResultadoCopia({ tramite, motivo, className }: { tramite: number | null; motivo: string | null; className?: string }) {
  if (motivo) return <p role="alert" className={cn('text-[14px] font-semibold text-estado-problema-texto', className)}>{motivo}</p>
  if (tramite) return <p role="status" className={cn('text-[14px] text-texto-suave', className)}>Pedido guardado. Número de trámite: {tramite}. Te la mandamos en un Excel.</p>
  return null
}

export function PedirCopia({ className, seccion }: { className?: string; seccion: string }) {
  const { pedir, yendo, tramite, motivo } = usePedirCopia(seccion)
  return (
    <div className="flex flex-col gap-1.5">
      <button type="button" disabled={yendo} onClick={pedir} className={cn('inline-flex h-14 items-center justify-center gap-2.5 rounded-full bg-superficie px-6 text-[16px] font-bold text-texto shadow-[inset_0_0_0_1.5px_var(--borde)] disabled:opacity-70', className)}>
        <LogoWhatsapp className="size-[20px] text-[#1fae55]" />
        {yendo ? 'Pidiendo…' : 'Pedir la copia de mis datos'}
      </button>
      <ResultadoCopia tramite={tramite} motivo={motivo} />
    </div>
  )
}
