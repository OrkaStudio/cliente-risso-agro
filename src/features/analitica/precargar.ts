import type { QueryClient } from '@tanstack/react-query'
import * as api from '@/features/analitica/api'
import { consultaDolarHistorico } from '@/features/analitica/tropero/dolar'

/** Deja en caché lo que Plata espera para mostrarse (mismas claves que sus hooks), así entrar es instantáneo. */
export const precargarPlata = (qc: QueryClient) => () =>
  Promise.all([
    qc.prefetchQuery({ queryKey: ['movimientos'], queryFn: api.listMovimientos }),
    qc.prefetchQuery({ queryKey: ['pendientes'], queryFn: api.listPendientes }),
    qc.prefetchQuery(consultaDolarHistorico()),
  ])
