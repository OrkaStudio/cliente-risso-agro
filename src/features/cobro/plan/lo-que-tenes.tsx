/**
 * El que no es ni puede ser fundador: por qué seguir (Lau, 29/12: la lista de «no» no le gustaba nada).
 * Su campo visto de arriba con lo que ya cargó, y lo que se cierra si se pausa. Todo es cierto: en pausa
 * no se ve ni se carga nada, el bot no contesta y los datos quedan guardados.
 */
import { Lock } from 'lucide-react'
import { LogoWhatsapp } from '@/components/tropero/aviso-partes'
import { Icono } from '@/components/tropero/icono'
import { cn } from '@/lib/utils'
import { Aurora } from './piezas'
import { SECCIONES_DEL_PLAN } from './secciones-del-plan'
import { SuCampo } from './su-campo'

export function LoQueTenes({ pie, grande = false, apura = false }: { pie?: React.ReactNode; /** Al lado del pago, en la compu: ocupa todo el alto. */ grande?: boolean; /** Está por pausarse. Con semanas por delante no se amenaza: se cuenta qué tiene. */ apura?: boolean }) {
  return (
    <section aria-label="Por qué seguir" className={cn('relative isolate flex flex-col overflow-hidden rounded-[20px] bg-[#f3d9c2] px-[18px] pt-[18px] pb-4 text-center text-[#2a140a] md:rounded-[24px] md:px-[26px] md:pt-6 md:pb-5', grande && 'h-full')}>
      <Aurora />
      <h2 className="titulo-display text-[29px] leading-[1.04] text-balance max-[375px]:text-[25px] md:text-[34px]">No pierdas de vista tu campo</h2>
      <SuCampo llena={grande} className="mt-4" />
      <p className="mt-4 text-[15.5px] font-bold md:text-[16px]">{apura ? 'Si se pausa, se cierra todo' : 'Con tu plan seguís usando todo'}</p>
      <SeCierra abierto={!apura} className={cn('mt-2.5', pie && 'mb-4')} />
      {pie}
    </section>
  )
}

/** Lo que no se puede usar con la cuenta en pausa, con su candado. */
export function SeCierra({ className, abierto = false }: { className?: string; /** Lo está usando: sin candado. */ abierto?: boolean }) {
  return (
    // Angosto, en dos renglones: los cinco nombres en uno se tocaban.
    <div className={cn('@container', className)}>
      <ul className="flex flex-wrap justify-center gap-y-2.5">
        {[...SECCIONES_DEL_PLAN, null].map((x) => (
          <li key={x?.titulo ?? 'WhatsApp'} className="flex w-1/3 min-w-0 flex-col items-center gap-1.5 text-[13px] font-bold @min-[303px]:w-1/5">
            <span className="relative grid size-11 place-items-center rounded-full bg-[#fffaf2] text-[#8f3d14] shadow-[0_6px_14px_-8px_rgb(90_36_12/.45)]">
              {x ? <Icono nombre={x.icono} tamano={24} className="size-5" /> : <LogoWhatsapp className="size-[21px] text-[#1a9a4b]" />}
              {!abierto && <span aria-hidden className="absolute -right-1 -bottom-0.5 grid size-[18px] place-items-center rounded-full bg-[#2a140a] text-[#fff3e6]"><Lock className="size-2.5" strokeWidth={3} /></span>}
            </span>
            {x?.titulo ?? 'WhatsApp'}
          </li>
        ))}
      </ul>
      </div>
  )
}
