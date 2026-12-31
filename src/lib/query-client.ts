import { MutationCache, onlineManager, QueryCache, QueryClient } from '@tanstack/react-query'
import { avisarError } from './errores'
import { alCambiarSenal, haySenal } from './senal'

// Sin señal, las consultas esperan: que lo decida la comprobación de la app, no sólo el navegador.
onlineManager.setEventListener((ponerEnLinea) => alCambiarSenal(() => ponerEnLinea(haySenal())))

/**
 * Cliente de TanStack Query — capa de datos de la app.
 *
 * Para Track 1 es solo cache en memoria. La persistencia offline
 * (persistQueryClient) y el motor de sync de escritura (PowerSync vs outbox)
 * se deciden al construir el Modo Campo / recorrida. Ver
 * [[decisiones/agro-stack-vite-spa]] (sección "Motor de sync offline").
 */
export const queryClient = new QueryClient({
  // Recién cuando se cansó de reintentar.
  queryCache: new QueryCache({ onError: (e) => avisarError('carga', e) }),
  mutationCache: new MutationCache({ onError: (e) => avisarError('accion', e) }),
  defaultOptions: {
    queries: {
      staleTime: 30_000,
      retry: 1,
      refetchOnWindowFocus: false,
    },
  },
})
