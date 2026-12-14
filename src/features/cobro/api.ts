import { useQuery } from '@tanstack/react-query'
import { useLiveQuery } from 'dexie-react-hooks'
import { supabase } from '@/lib/supabase/client'
import { errorDeBase } from '@/lib/error-de-base'
import { platadb } from '@/features/campo/plata/db'
import { useEmpresa } from '@/features/empresa/use-empresa'
import type { EstadoCuenta } from './reglas'

/**
 * El estado de la cuenta con la que se trabaja (COB-01). Lo decide la base:
 * `estado_cuenta`. Sin red o con error no se sabe, y no se bloquea (la base
 * igual frena lo que se quiera cargar, COB-02).
 */
export function useEstadoCuenta() {
  const { data: membresia } = useEmpresa()
  const empresaId = membresia?.empresa_id
  return useQuery({
    queryKey: ['estado-cuenta', empresaId],
    enabled: !!empresaId,
    staleTime: 5 * 60_000,
    refetchOnWindowFocus: true,
    queryFn: async (): Promise<EstadoCuenta | null> => {
      const { data, error } = await supabase.rpc('estado_cuenta', { p_empresa: empresaId! })
      if (error) throw error
      return data
    },
  })
}

/** La suscripción de la cuenta (sólo la ve el dueño). */
export function useSuscripcion() {
  const { data: membresia } = useEmpresa()
  const empresaId = membresia?.empresa_id
  const dueno = membresia?.rol === 'dueno'
  return useQuery({
    queryKey: ['suscripcion', empresaId],
    enabled: !!empresaId && dueno,
    staleTime: 5 * 60_000,
    queryFn: async () => {
      const { data, error } = await supabase.from('suscripcion').select('*').eq('empresa_id', empresaId!).maybeSingle()
      if (error) throw error
      return data
    },
  })
}

/** Lo cargado en el celular sin señal que todavía no subió (Plata). */
export function useSinSubir(): number {
  return useLiveQuery(() => platadb.outbox.where('estado').notEqual('sincronizada').count(), [], 0) ?? 0
}

/** El nombre del dueño de la cuenta, para decirle a un invitado a quién avisarle. */
export function useNombreDelDueno(): string | null {
  const { data: membresia } = useEmpresa()
  const q = useQuery({
    queryKey: ['nombre-del-dueno', membresia?.empresa_id],
    enabled: !!membresia?.empresa_id && membresia.rol !== 'dueno',
    staleTime: 10 * 60_000,
    queryFn: async () => {
      const { data, error } = await supabase.rpc('nombres_de_empresa')
      if (error) throw error
      return (data ?? []).find((p) => p.rol === 'dueno')?.nombre?.trim() || null
    },
  })
  return q.data ?? null
}

/** El plan de la cuenta propia (sólo el dueño): estado, precio con descuento y fechas (COB-05). */
export function useMiPlan() {
  const { data: membresia } = useEmpresa()
  const dueno = membresia?.rol === 'dueno'
  return useQuery({
    queryKey: ['mi-plan', membresia?.empresa_id],
    enabled: !!membresia?.empresa_id && dueno,
    staleTime: 60_000,
    queryFn: async () => {
      const { data, error } = await supabase.rpc('mi_plan')
      if (error) throw error
      return data?.[0] ?? null
    },
  })
}

/**
 * Crea la suscripción en Mercado Pago y devuelve el link donde se pone la
 * tarjeta (mp-suscribir). Si falta el mail, el error lo dice con `falta`.
 */
export async function suscribirme(email?: string): Promise<{ url: string } | { error: string; falta?: 'email' }> {
  const { data, error } = await supabase.functions.invoke('mp-suscribir', { body: email ? { email } : {} })
  if (error) {
    // La función contesta el motivo en el cuerpo, en castellano.
    const cuerpo = await (error as { context?: Response }).context?.json?.().catch(() => null)
    return { error: cuerpo?.error ?? 'No salió. Probá de nuevo en un rato.', falta: cuerpo?.falta }
  }
  return data as { url: string }
}

/** Los cobros de la suscripción, del más nuevo al más viejo (sólo el dueño, COB-06). */
export function usePagos(abierto: boolean) {
  const { data: membresia } = useEmpresa()
  return useQuery({
    queryKey: ['pagos', membresia?.empresa_id],
    enabled: abierto && !!membresia?.empresa_id && membresia.rol === 'dueno',
    queryFn: async () => {
      const { data, error } = await supabase.from('pago').select('id, estado, monto, fecha, created_at')
        .eq('empresa_id', membresia!.empresa_id).order('fecha', { ascending: false, nullsFirst: false }).limit(36)
      if (error) throw error
      return data ?? []
    },
  })
}

/**
 * Cancela la suscripción de la cuenta propia en Mercado Pago (mp-cancelar, COB-08). Sigue
 * andando hasta el final del mes pagado. Si no hay suscripción, no hace nada.
 */
export async function cancelarSuscripcion(): Promise<{ ok: true } | { error: string }> {
  const { error } = await supabase.functions.invoke('mp-cancelar', { body: {} })
  if (error) {
    const cuerpo = await (error as { context?: Response }).context?.json?.().catch(() => null)
    return { error: cuerpo?.error ?? 'No salió. Probá de nuevo en un rato.' }
  }
  return { ok: true }
}

/** Pide la copia de los datos de la cuenta propia (COB-10). Devuelve el número de trámite. */
export async function pedirCopiaDeDatos(): Promise<number> {
  const { data, error } = await supabase.rpc('pedir_copia_de_datos')
  if (error) throw errorDeBase(error)
  return data.id
}
