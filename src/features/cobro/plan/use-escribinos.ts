import { useAuth } from '@/features/auth/auth-context'
import { useEmpresa } from '@/features/empresa/use-empresa'
import { nombreDe } from '@/features/guia/nombre-usuario'
import { linkWhatsapp } from '@/features/guia/whatsapp'

/** «Escribinos»: abre WhatsApp con el equipo, con `consulta` ya escrita. Null si no hay número cargado. */
export function useEscribinos(consulta = ''): (() => void) | null {
  const { user } = useAuth()
  const { data: membresia } = useEmpresa()
  const link = linkWhatsapp({ nombre: nombreDe(user?.user_metadata), empresa: membresia?.empresa?.nombre ?? null, seccion: 'Configuración, el plan', consulta })
  return link ? () => window.open(link, '_blank', 'noopener') : null
}
