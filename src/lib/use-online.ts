import { useSyncExternalStore } from 'react'

function suscribir(f: () => void) {
  window.addEventListener('online', f)
  window.addEventListener('offline', f)
  return () => {
    window.removeEventListener('online', f)
    window.removeEventListener('offline', f)
  }
}

/** Si el teléfono sabe que hay señal (en vivo). */
export const useOnline = () => useSyncExternalStore(suscribir, () => navigator.onLine, () => true)
