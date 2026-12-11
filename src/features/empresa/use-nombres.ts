import { cuandoAR, type DatosAutor } from '@/components/tropero/autor-datos'
import { useQuery } from '@tanstack/react-query'
import { useAuth } from '@/features/auth/auth-context'
import { supabase } from '@/lib/supabase/client'
import { nombreRol } from './secciones'

/**
 * Quién es quién en la empresa, para decir quién cargó cada cosa (permisos,
 * entrega 4): «Cargó Juan · por WhatsApp». Lo de uno mismo no se marca.
 */
export function useNombres() {
  const { user } = useAuth()
  const q = useQuery({
    queryKey: ['nombres-empresa'],
    enabled: !!user,
    staleTime: 5 * 60_000,
    queryFn: async () => {
      const { data, error } = await supabase.rpc('nombres_de_empresa')
      if (error) throw error
      return new Map((data ?? []).map((p) => [p.user_id, { nombre: p.nombre, rol: p.rol }]))
    },
  })
  const nombres = q.data
  // Mientras no llega la lista de la empresa, el nombre propio sale de la cuenta.
  const meta = (user?.user_metadata ?? {}) as { nombre?: string; apellido?: string }
  const miNombre = [meta.nombre, meta.apellido].filter(Boolean).join(' ').trim() || null
  const propio = miNombre ?? 'Vos'
  /** «Cargó Juan Pérez · por WhatsApp», o null si lo cargó uno mismo o no se sabe quién. */
  const quienCargo = (createdBy: string | null | undefined, canal?: string | null): string | null => {
    if (!createdBy || createdBy === user?.id) return canal === 'whatsapp' ? 'Por WhatsApp' : null
    const p = nombres?.get(createdBy)
    const quien = p ? `${p.nombre}${p.rol !== 'dueno' ? ` (${nombreRol(p.rol).toLowerCase()})` : ''}` : 'Alguien de tu equipo'
    return `Cargó ${quien}${canal === 'whatsapp' ? ' · por WhatsApp' : ''}`
  }
  /**
   * Ronda 7 (A1, A4, B3): «deberíamos aclarar quién lo cargó y desde dónde, y la fecha». En las historias se dice
   * siempre, también lo propio: «Vos, por WhatsApp · 17:08», «Fran (encargado), desde la app · 09:12».
   */
  const autoria = (createdBy: string | null | undefined, canal?: string | null, createdAt?: string | null, conDia = false): string => {
    // Lo que no tiene autor ni vino por WhatsApp (datos de antes, la carga inicial) no dice nada.
    if (!createdBy && canal !== 'whatsapp') return ''
    const p = createdBy ? nombres?.get(createdBy) : undefined
    const quien = !createdBy ? null : createdBy === user?.id ? 'Vos' : p ? `${p.nombre}${p.rol !== 'dueno' ? ` (${nombreRol(p.rol).toLowerCase()})` : ''}` : 'Alguien de tu equipo'
    const donde = canal === 'whatsapp' ? 'por WhatsApp' : 'desde la app'
    const ar = createdAt ? new Date(Date.parse(createdAt) - 3 * 3600_000).toISOString() : null
    const hora = ar ? `${conDia ? `${ar.slice(8, 10)}/${ar.slice(5, 7)} ` : ''}${ar.slice(11, 16)}` : null
    return [quien ? `${quien}, ${donde}` : donde.charAt(0).toUpperCase() + donde.slice(1), hora].filter(Boolean).join(' · ')
  }
  /** Lo mismo que `autoria`, para el sello `<Autor>`: nombre corto, si entró por WhatsApp y «dd/mm hh:mm». */
  const autor = (createdBy: string | null | undefined, canal?: string | null, createdAt?: string | null): DatosAutor | null => {
    if (!createdBy && canal !== 'whatsapp') return null
    // Siempre el nombre, también lo propio (Lau, 09/12: «evitar decir Vos»).
    const nombre = !createdBy ? 'Alguien' : (nombres?.get(createdBy)?.nombre ?? (createdBy === user?.id ? propio : 'Alguien de tu equipo'))
    return { nombre, whatsapp: canal === 'whatsapp', cuando: cuandoAR(createdAt) }
  }
  /** Nombre corto de quien cargó (para filtrar). */
  const nombreDe = (createdBy: string): string => nombres?.get(createdBy)?.nombre ?? (createdBy === user?.id ? propio : 'Alguien')
  /** Las personas de la cuenta, para elegir a quién le toca algo (AGE-01). Vacía mientras carga. */
  const personas = nombres ? [...nombres].map(([id, p]) => ({ id, nombre: p.nombre, rol: p.rol })) : []
  return { quienCargo, autoria, autor, nombreDe, personas, cargandoPersonas: q.isLoading, yo: user?.id ?? null, miNombre }
}
