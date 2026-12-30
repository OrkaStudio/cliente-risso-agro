import { useSyncExternalStore } from 'react'
import { env } from '@/lib/env'

/**
 * ¿Hay señal? El único lugar que lo decide.
 *
 * `navigator.onLine` a veces dice que no aunque haya (Lau, 24/12 y 26/12: con internet salía «Sin
 * señal» y no dejaba entrar). Cuando dice que sí, se le cree; cuando dice que no, se prueba llegar
 * al servidor antes de creerle.
 */

/** Cada cuánto se vuelve a probar mientras el navegador dice que no hay. */
const REINTENTO = 10_000

/** El navegador dice que no hay, pero se llegó al servidor. */
let llegaIgual = false
/** Se probó y no se llega: recién ahí se puede decir «Sin señal» en la pantalla. */
let confirmado = false
let espera: ReturnType<typeof setTimeout> | undefined
let vuelta = 0
const oyentes = new Set<() => void>()

const navegadorDiceQueSi = () => typeof navigator === 'undefined' || navigator.onLine !== false

export const haySenal = () => navegadorDiceQueSi() || llegaIgual

/** Cualquier respuesta alcanza, aunque sea un error: hubo conexión. */
async function llega(): Promise<boolean> {
  try {
    await fetch(`${env.supabaseUrl}/auth/v1/health`, { mode: 'no-cors', cache: 'no-store', signal: AbortSignal.timeout(6000) })
    return true
  } catch {
    return false
  }
}

async function mirar() {
  clearTimeout(espera)
  const esta = ++vuelta
  if (navegadorDiceQueSi()) {
    llegaIgual = confirmado = false
  } else {
    const si = await llega()
    // Mientras probaba cambió algo: vale la última.
    if (esta !== vuelta) return
    llegaIgual = si
    confirmado = !si
    espera = setTimeout(() => void mirar(), REINTENTO)
  }
  oyentes.forEach((o) => o())
}

/** Avisa cuando la señal vuelve o se pierde. Devuelve con qué dejar de escuchar. */
export function alCambiarSenal(avisar: () => void): () => void {
  oyentes.add(avisar)
  return () => void oyentes.delete(avisar)
}

if (typeof window !== 'undefined') {
  window.addEventListener('online', () => void mirar())
  window.addEventListener('offline', () => {
    // Hasta comprobarlo no se manda nada: lo que se cargue queda en el teléfono y sube después.
    llegaIgual = confirmado = false
    oyentes.forEach((o) => o())
    void mirar()
  })
  if (!navegadorDiceQueSi()) void mirar()
}

/** Si hay señal, para subir y bajar. */
export const useHaySenal = () => useSyncExternalStore(alCambiarSenal, haySenal, () => true)

/** Si está comprobado que no hay, para decirlo en la pantalla. */
export const useSinSenal = () => useSyncExternalStore(alCambiarSenal, () => !haySenal() && confirmado, () => false)
