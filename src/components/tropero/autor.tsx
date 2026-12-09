import { LogoWhatsapp } from '@/components/tropero/audio-whatsapp'
import { Logo } from '@/components/tropero/logo'
import { cn } from '@/lib/utils'
import type { DatosAutor } from './autor-datos'


/**
 * El sello de autoría, igual en toda la app (Lau eligió la muestra A el 09/12, «con logos en vez de escribir»):
 * la inicial, el nombre (nunca «Vos»), el logo de por dónde entró —WhatsApp o Troppero— y la fecha con la hora.
 * El canal también va en texto para lectores de pantalla.
 */
export function Autor({ nombre, whatsapp, cuando = null, className }: DatosAutor & { cuando?: string | null; className?: string }) {
  return (
    <span className={cn('inline-flex min-w-0 items-center gap-1.5', className)}>
      <span aria-hidden className="grid size-[22px] shrink-0 place-items-center rounded-full bg-acento text-[11px] font-extrabold text-acento-texto">
        {nombre.charAt(0).toUpperCase()}
      </span>
      <span className="truncate font-bold text-texto">{nombre}</span>
      <span aria-hidden className="grid size-[18px] shrink-0 place-items-center" title={whatsapp ? 'Por WhatsApp' : 'Desde la app'}>
        {whatsapp ? <LogoWhatsapp className="size-[15px] text-[#25d366]" /> : <Logo soloIsotipo alto={12} />}
      </span>
      <span className="sr-only">{whatsapp ? ', por WhatsApp' : ', desde la app'}</span>
      {cuando && <span className="shrink-0 text-texto-suave">{cuando}</span>}
    </span>
  )
}
