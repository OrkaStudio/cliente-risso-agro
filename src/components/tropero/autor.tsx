import { LogoWhatsapp } from '@/components/tropero/audio-whatsapp'
import { cn } from '@/lib/utils'
import type { DatosAutor } from './autor-datos'


/**
 * El sello de autoría, igual en toda la app: la inicial con el globito de WhatsApp si entró por ahí, el nombre y,
 * si se sabe, la fecha y la hora. Lo que entró desde la app no lleva globito.
 */
export function Autor({ nombre, whatsapp, cuando = null, className }: DatosAutor & { cuando?: string | null; className?: string }) {
  return (
    <span className={cn('inline-flex min-w-0 items-center gap-1.5', className)}>
      <span className="relative grid size-[18px] shrink-0 place-items-center rounded-full bg-acento text-[10px] font-extrabold text-acento-texto">
        {nombre.charAt(0).toUpperCase()}
        {whatsapp && (
          <span className="absolute -right-1 -bottom-1 grid size-3 place-items-center rounded-full bg-[#25d366] text-white ring-[1.5px] ring-superficie" aria-hidden>
            <LogoWhatsapp className="size-2" />
          </span>
        )}
      </span>
      <span className="truncate">
        {nombre}
        <span className="sr-only">{whatsapp ? ', por WhatsApp' : ', desde la app'}</span>
        {cuando && <span className="text-texto-suave"> · {cuando}</span>}
      </span>
    </span>
  )
}
