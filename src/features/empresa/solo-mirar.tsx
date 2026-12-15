// Los invitados cargan sólo por WhatsApp y en la app miran (Lau, 15/12). Arriba de
// cada sección se les dice una vez, con el atajo al chat de Troppero.
import { LogoWhatsapp } from '@/components/tropero/audio-whatsapp'
import { Icono } from '@/components/tropero/icono'
import { WHATSAPP_TROPERO } from '@/features/acceso/reglas'
import { cn } from '@/lib/utils'
import { esDueno } from './secciones'
import { useEmpresa } from './use-empresa'

export function SoloMirar({ className }: { className?: string }) {
  const { data: m } = useEmpresa()
  if (!m || esDueno(m) || !m.niveles) return null
  return (
    <div role="note" className={cn('flex items-center gap-3 rounded-[16px] bg-superficie px-4 py-2.5 shadow-[inset_0_0_0_1px_var(--borde)]', className)}>
      <Icono nombre="Ver" tamano={16} className="shrink-0 text-texto-suave" />
      <p className="min-w-0 flex-1 text-[14px] leading-snug text-texto">
        <b className="font-semibold">Acá mirás.</b> <span className="text-texto-suave">Lo nuevo mandáselo a Troppero por WhatsApp.</span>
      </p>
      <a
        href={`https://wa.me/${WHATSAPP_TROPERO}`}
        target="_blank"
        rel="noreferrer"
        className="inline-flex h-9 shrink-0 items-center gap-1.5 rounded-full bg-[#dcf8c6] px-3.5 text-[13.5px] font-bold text-[#128c46] transition-colors duration-300 hover:bg-[#c9f2ad]"
      >
        <LogoWhatsapp className="size-4" />
        Mandar
      </a>
    </div>
  )
}
