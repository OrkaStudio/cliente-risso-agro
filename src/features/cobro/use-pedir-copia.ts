import { useState } from 'react'
import { useAuth } from '@/features/auth/auth-context'
import { useEmpresa } from '@/features/empresa/use-empresa'
import { nombreDe } from '@/features/guia/nombre-usuario'
import { linkWhatsapp } from '@/features/guia/whatsapp'
import { pedirCopiaDeDatos } from './api'

/**
 * «Pedir la copia de mis datos» (COB-10, TRO-103). Guarda el pedido con su número de trámite
 * y abre WhatsApp con el pedido escrito, para que le llegue a Orka. Anda con la cuenta pausada.
 */
export function usePedirCopia(seccion: string) {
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

  return { pedir: () => void pedir(), yendo, tramite, motivo }
}
