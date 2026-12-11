import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import {
  listVencimientos,
  liquidarMovimiento,
  revertirLiquidacion,
  type Vencimiento,
} from '@/features/agenda/api'
import { anularMovimiento } from '@/features/analitica/api'

export const useVencimientos = () =>
  useQuery({ queryKey: ['vencimientos'], queryFn: listVencimientos })

/** Invalida todo lo que depende del estado de los movimientos. */
export function useInvalidarMovimientos() {
  const qc = useQueryClient()
  return () => {
    qc.invalidateQueries({ queryKey: ['vencimientos'] })
    qc.invalidateQueries({ queryKey: ['movimientos'] })
    qc.invalidateQueries({ queryKey: ['pendientes'] })
    qc.invalidateQueries({ queryKey: ['panorama-inicio'] })
  }
}

export function useLiquidar() {
  const invalidar = useInvalidarMovimientos()
  return useMutation({
    mutationFn: ({ id, fecha, monto, extra }: { id: string; fecha: string; monto?: number; extra?: Parameters<typeof liquidarMovimiento>[3] }) =>
      liquidarMovimiento(id, fecha, monto, extra),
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
    mutationFn: (v: Pick<Vencimiento, 'id' | 'fechaVencimiento' | 'fechaCobroPago'>) =>
      revertirLiquidacion(v.id, v),
    onSuccess: invalidar,
  })
}
