import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import {
  getVencimiento,
  listVencimientos,
  liquidarMovimiento,
  ponerInicioContrato,
  ponerMonto,
  revertirLiquidacion,
  volverMontos,
  type Vencimiento,
} from '@/features/agenda/api'
import { anularMovimiento } from '@/features/analitica/api'

export const useVencimientos = () =>
  useQuery({ queryKey: ['vencimientos'], queryFn: listVencimientos })

/** Uno solo, recién cuando se abre su fila (Lau, 15/12: «no hay ningún tipo de información»). */
export const useVencimiento = (id: string | null) =>
  useQuery({ queryKey: ['vencimientos', 'uno', id], queryFn: () => getVencimiento(id!), enabled: !!id, staleTime: 60_000 })

/** Invalida todo lo que depende del estado de los movimientos. */
export function useInvalidarMovimientos() {
  const qc = useQueryClient()
  return () => {
    qc.invalidateQueries({ queryKey: ['vencimientos'] })
    qc.invalidateQueries({ queryKey: ['movimientos'] })
    qc.invalidateQueries({ queryKey: ['pendientes'] })
    qc.invalidateQueries({ queryKey: ['panorama-inicio'] })
    // «Falta cargar el alquiler de…» sale de acá: al guardarlo o anularlo, se actualiza en el momento.
    qc.invalidateQueries({ queryKey: ['asistente-checklist'] })
  }
}

export function useLiquidar() {
  const invalidar = useInvalidarMovimientos()
  return useMutation({
    mutationFn: async ({ id, fecha, monto, extra, siguen }: { id: string; fecha: string; monto?: number; extra?: Parameters<typeof liquidarMovimiento>[3]; siguen?: { v: Vencimiento; pagos: Vencimiento[] } }) => {
      if (!siguen || monto === undefined) return liquidarMovimiento(id, fecha, monto, extra)
      // El alquiler que cambió: primero los que siguen y después el pago. Si el pago no sale, vuelven como estaban.
      await ponerMonto({ monto, serieId: siguen.v.serieId!, desde: siguen.v.fechaVencimiento!, incluye: false })
      try {
        await liquidarMovimiento(id, fecha, monto, extra)
      } catch (e) {
        await volverMontos(siguen.pagos, monto)
        throw e
      }
    },
    onSuccess: invalidar,
  })
}

/**
 * Anular lo pendiente desde la Agenda (AGE-02). Usa el mismo `anularMovimiento` de Plata:
 * pasa a `anulado`, no se borra. Refresca también lo que refresca Plata al anular.
 */
export function useAnularPendiente() {
  const qc = useQueryClient()
  const invalidar = useInvalidarMovimientos()
  return useMutation({
    mutationFn: (id: string) => anularMovimiento(id),
    onSuccess: () => {
      invalidar()
      qc.invalidateQueries({ queryKey: ['cheques'] })
      qc.invalidateQueries({ queryKey: ['plata-nuevos'] })
    },
  })
}

export function useRevertirLiquidacion() {
  const invalidar = useInvalidarMovimientos()
  return useMutation({
    mutationFn: async (v: Pick<Vencimiento, 'id' | 'fechaVencimiento' | 'fechaCobroPago'> & { sinMonto?: boolean; montoAnterior?: number; siguen?: { pagos: Vencimiento[]; monto: number } }) => {
      await revertirLiquidacion(v.id, v, v.sinMonto, v.montoAnterior)
      if (v.siguen) await volverMontos(v.siguen.pagos, v.siguen.monto)
    },
    onSuccess: invalidar,
  })
}

/** El alquiler cambió y todavía no se paga: el monto nuevo para éste, o para éste y los que siguen. */
export function useCambiarMonto() {
  const invalidar = useInvalidarMovimientos()
  return useMutation({
    mutationFn: ({ v, monto, todos }: { v: Vencimiento; monto: number; todos: boolean }) =>
      ponerMonto(todos ? { monto, serieId: v.serieId!, desde: v.fechaVencimiento!, incluye: true } : { monto, id: v.id }),
    onSuccess: invalidar,
  })
}

export function useVolverMontos() {
  const invalidar = useInvalidarMovimientos()
  return useMutation({
    mutationFn: ({ antes, monto }: { antes: Vencimiento[]; monto: number }) => volverMontos(antes, monto),
    onSuccess: invalidar,
  })
}

export function useInicioContrato() {
  const invalidar = useInvalidarMovimientos()
  return useMutation({
    mutationFn: ({ serieId, inicio }: { serieId: string; inicio: string | null }) => ponerInicioContrato(serieId, inicio),
    onSuccess: invalidar,
  })
}
