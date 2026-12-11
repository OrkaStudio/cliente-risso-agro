import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useAuth } from '@/features/auth/auth-context'
import { supabase } from '@/lib/supabase/client'

// Qué avisos le llegan a cada persona por WhatsApp y a qué hora (Lau, 09/12: «un apartado in-app donde el usuario
// elija qué avisos le llegan y cuáles no»). Cada uno ve y cambia sólo los suyos (RLS de aviso_preferencia); lo que
// nunca eligió sale con el valor por defecto (aviso_preferencias_de).

export type TipoAviso = 'pagos' | 'cobros' | 'tareas' | 'urgente' | 'repite' | 'resumen'
export type Preferencia = { tipo: TipoAviso; activo: boolean; hora: number }

/** Por ahora los avisos son un piloto (Lau, 10/12: sólo Lau y Fran): la base dice si a quien entra le corresponden. */
export function useAvisosHabilitados() {
  const { user } = useAuth()
  return useQuery({
    queryKey: ['avisos-habilitados', user?.id],
    enabled: !!user,
    staleTime: Infinity,
    queryFn: async (): Promise<boolean> => {
      const { data, error } = await supabase.rpc('avisos_habilitados')
      if (error) throw error
      return !!data
    },
  })
}

export function usePreferenciasAvisos(empresaId: string) {
  return useQuery({
    queryKey: ['avisos-preferencias', empresaId],
    enabled: !!empresaId,
    queryFn: async (): Promise<Preferencia[]> => {
      const { data, error } = await supabase.rpc('aviso_preferencias_de', { p_empresa: empresaId })
      if (error) throw error
      return (data ?? []).map((p) => ({ tipo: p.tipo as TipoAviso, activo: p.activo, hora: p.hora }))
    },
  })
}

/** Guarda una o varias preferencias de una vez (la hora va a todos los avisos del día). */
export function useGuardarAvisos(empresaId: string) {
  const { user } = useAuth()
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async (cambios: Preferencia[]) => {
      const { error } = await supabase.from('aviso_preferencia').upsert(
        cambios.map((c) => ({ user_id: user!.id, empresa_id: empresaId, tipo: c.tipo, activo: c.activo, hora: c.hora, updated_at: new Date().toISOString() })),
        { onConflict: 'user_id,empresa_id,tipo' },
      )
      if (error) throw error
    },
    onMutate: async (cambios) => {
      await qc.cancelQueries({ queryKey: ['avisos-preferencias', empresaId] })
      const antes = qc.getQueryData<Preferencia[]>(['avisos-preferencias', empresaId])
      qc.setQueryData<Preferencia[]>(['avisos-preferencias', empresaId], (xs) => (xs ?? []).map((x) => cambios.find((c) => c.tipo === x.tipo) ?? x))
      return { antes }
    },
    onError: (_e, _c, ctx) => {
      if (ctx?.antes) qc.setQueryData(['avisos-preferencias', empresaId], ctx.antes)
    },
    onSettled: () => qc.invalidateQueries({ queryKey: ['avisos-preferencias', empresaId] }),
  })
}
