import { useState } from 'react'
import { LogoWhatsapp } from '@/components/tropero/audio-whatsapp'
import { useAuth } from '@/features/auth/auth-context'
import { useEmpresa } from '@/features/empresa/use-empresa'
import { nombreDe } from '@/features/guia/nombre-usuario'
import { linkWhatsapp } from '@/features/guia/whatsapp'
import { cn } from '@/lib/utils'
import { pedirCopiaDeDatos } from './api'

/**
 * «Pedir la copia de mis datos» (COB-10, TRO-103). Guarda el pedido con su número de trámite
 * y abre WhatsApp con el pedido escrito, para que le llegue a Orka. Anda con la cuenta pausada.
 */
export function PedirCopia({ className, seccion }: { className?: string; seccion: string }) {
  const { user } = useAuth()
  const { data: membresia } = useEmpresa()
  const [yendo, setYendo] = useState(false)
  const [tramite, setTramite] = useState<number | null>(null)
  const [motivo, setMotivo] = useState<string | null>(null)

  const pedir = async () => {
    // La ventana se abre ya, con el toque: si se abre después de esperar a la base, el navegador la bloquea.
    const ventana = window.open('', '_blank', 'noopener')
    setYendo(true)
    setMotivo(null)
    try {
      const id = await pedirCopiaDeDatos()
      setTramite(id)
      const href = linkWhatsapp({ nombre: nombreDe(user?.user_metadata), empresa: membresia?.empresa?.nombre ?? null, seccion, consulta: `Pedí la copia de mis datos. Trámite ${id}.` })
      if (href && ventana) ventana.location.href = href
      else ventana?.close()
    } catch (e) {
      ventana?.close()
      setMotivo(e instanceof Error && (e as { code?: string }).code === 'P0001' ? e.message : 'No salió. Probá de nuevo en un rato.')
    } finally {
      setYendo(false)
    }
  }

  return (
    <div className="flex flex-col gap-1.5">
      <button type="button" disabled={yendo} onClick={() => void pedir()} className={cn('inline-flex h-14 items-center justify-center gap-2.5 rounded-full bg-superficie px-6 text-[16px] font-bold text-texto shadow-[inset_0_0_0_1.5px_var(--borde)] disabled:opacity-70', className)}>
        <LogoWhatsapp className="size-[20px] text-[#1fae55]" />
        {yendo ? 'Pidiendo…' : 'Pedir la copia de mis datos'}
      </button>
      {tramite && <p role="status" className="text-[14px] text-texto-suave">Pedido guardado. Número de trámite: {tramite}. Te la mandamos en un Excel.</p>}
      {motivo && <p role="alert" className="text-[14px] font-semibold text-estado-problema-texto">{motivo}</p>}
    </div>
  )
}
