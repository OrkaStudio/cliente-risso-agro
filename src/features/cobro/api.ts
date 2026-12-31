import { useQuery } from '@tanstack/react-query'
import { useLiveQuery } from 'dexie-react-hooks'
import { supabase } from '@/lib/supabase/client'
import { errorDeBase } from '@/lib/error-de-base'
import { platadb } from '@/features/campo/plata/db'
import { useEmpresa } from '@/features/empresa/use-empresa'
import type { EstadoCuenta } from './reglas'

/** Sólo en desarrollo: `?muestra=al_dia_mes` muestra la pantalla de ese momento sin tocar la base. */
const planDeMuestra = async () => (await import('./plan/muestra')).planDeMuestra()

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
      const muestra = import.meta.env.DEV ? await planDeMuestra() : null
      if (muestra) return muestra.estado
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
      // «Alguien» es lo que dice la base cuando no dejó su nombre.
      return (data ?? []).filter((p) => p.rol === 'dueno').map((p) => p.nombre?.trim()).find((n) => n && n !== 'Alguien') || null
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
      const muestra = import.meta.env.DEV ? await planDeMuestra() : null
      if (muestra) return muestra
      const { data, error } = await supabase.rpc('mi_plan')
      if (error) throw error
      return data?.[0] ?? null
    },
  })
}

/**
 * El link de Mercado Pago donde pone la tarjeta para pagar por mes, o para
 * cambiarla (mp-suscribir). Hasta que la pone no cambia nada.
 */
export async function suscribirme(cambiarTarjeta = false): Promise<{ url: string } | { error: string }> {
  const { data, error } = await supabase.functions.invoke('mp-suscribir', { body: { cambiarTarjeta } })
  if (error) {
    // La función contesta el motivo en el cuerpo, en castellano.
    const cuerpo = await (error as { context?: Response }).context?.json?.().catch(() => null)
    return { error: cuerpo?.error ?? 'No salió. Probá de nuevo en un rato.' }
  }
  return data as { url: string }
}

export type Pago = { id: number; estado: string; monto: number | null; /** Cuántos dólares fue. Null: no se sabe. */ usd: number | null; fecha: string | null; created_at: string; origen: string; plan: string; orden_pago: { comprobante: string | null } | null }

/** Los cobros de la suscripción, del más nuevo al más viejo (sólo el dueño, COB-06). */
export function usePagos(abierto: boolean) {
  const { data: membresia } = useEmpresa()
  return useQuery({
    queryKey: ['pagos', membresia?.empresa_id],
    enabled: abierto && !!membresia?.empresa_id && membresia.rol === 'dueno',
    queryFn: async (): Promise<Pago[]> => {
      if (import.meta.env.DEV && (await planDeMuestra())) return (await import('./plan/muestra')).pagosDeMuestra()
      const { data, error } = await supabase.from('pago').select('id, estado, monto, usd, fecha, created_at, origen, plan, orden_pago(comprobante)')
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

/** El pago del año, de una vez, en Mercado Pago. Devuelve el link (mp-pagar-anio). */
export async function pagarElAnio(): Promise<{ url: string } | { error: string }> {
  const { data, error } = await supabase.functions.invoke('mp-pagar-anio', { body: {} })
  if (error) {
    const cuerpo = await (error as { context?: Response }).context?.json?.().catch(() => null)
    return { error: cuerpo?.error ?? 'No salió. Probá de nuevo en un rato.' }
  }
  return data as { url: string }
}

/** A dónde transferir y cuánto (todo, o la diferencia si ya llegó una parte): el monto queda fijo hasta `vence_at` (48 h). Pedirlo de nuevo trae el mismo. */
export function useTransferencia(abierto: boolean) {
  const { data: membresia } = useEmpresa()
  return useQuery({
    queryKey: ['transferencia', membresia?.empresa_id],
    enabled: abierto && !!membresia?.empresa_id,
    staleTime: 60_000,
    retry: false,
    queryFn: async () => {
      if (import.meta.env.DEV && (await planDeMuestra())) return (await import('./plan/muestra')).transferenciaDeMuestra()
      const { data, error } = await supabase.rpc('pagar_por_transferencia')
      if (error) throw errorDeBase(error)
      return data?.[0] ?? null
    },
  })
}

/** La última transferencia con comprobante: para verlo, o para saber por qué no se confirmó. */
export function useUltimaTransferencia() {
  const { data: membresia } = useEmpresa()
  return useQuery({
    queryKey: ['ultima-transferencia', membresia?.empresa_id],
    enabled: !!membresia?.empresa_id && membresia.rol === 'dueno',
    queryFn: async () => {
      if (import.meta.env.DEV && (await planDeMuestra())) return (await import('./plan/muestra')).ultimaTransferencia()
      const { data, error } = await supabase.from('orden_pago').select('id, estado, monto, usd, monto_recibido, motivo, comprobante, enviada_at, resuelta_at')
        .eq('empresa_id', membresia!.empresa_id).eq('medio', 'transferencia').order('created_at', { ascending: false }).limit(1).maybeSingle()
      if (error) throw error
      return data
    },
  })
}

const BUCKET = 'comprobantes-plan'
export const TOPE_COMPROBANTE_MB = 10

/** Sube el comprobante y deja la transferencia en revisión. */
export async function mandarComprobante(p: { empresaId: string; ordenId: string; archivo: File }): Promise<void> {
  const ext = /\.([a-z0-9]{2,5})$/i.exec(p.archivo.name)?.[1]?.toLowerCase() ?? (p.archivo.type === 'application/pdf' ? 'pdf' : 'jpg')
  const ruta = `${p.empresaId}/${crypto.randomUUID()}.${ext}`
  const subida = await supabase.storage.from(BUCKET).upload(ruta, p.archivo, { contentType: p.archivo.type || undefined })
  if (subida.error) throw new Error('No pudimos subir el archivo. Probá de nuevo.')
  const { error } = await supabase.rpc('mandar_comprobante', { p_orden: p.ordenId, p_archivo: ruta })
  if (error) throw errorDeBase(error)
}

/** Un link que dura un minuto para ver el comprobante propio. */
export async function linkDelComprobante(ruta: string): Promise<string | null> {
  if (import.meta.env.DEV && ruta === 'muestra') return (await import('./plan/muestra')).comprobanteDeMuestra
  const { data } = await supabase.storage.from(BUCKET).createSignedUrl(ruta, 60)
  return data?.signedUrl ?? null
}
