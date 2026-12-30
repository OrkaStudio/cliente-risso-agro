import { claveDeCuenta } from '@/features/empresa/cuenta-activa'

/**
 * Cómo estaba una pantalla del celular cuando se salió de ella, para que «atrás» la encuentre igual
 * (búsqueda, filtros, lo desplegado y el lugar en la lista). Una por entrada del historial, como el
 * scroll de la Oficina (app-shell): entrar de nuevo por la barra arranca de cero. Sólo en memoria.
 */
const memoria = new Map<string, unknown>()
/** Alcanza para cualquier ida y vuelta; lo más viejo se va. */
export const MAXIMO = 30

const claveDe = (pantalla: string, entrada: string) => claveDeCuenta(`${pantalla}:${entrada}`)

export function recordar<T>(pantalla: string, entrada: string, estado: T) {
  const k = claveDe(pantalla, entrada)
  memoria.delete(k)
  memoria.set(k, estado)
  if (memoria.size > MAXIMO) memoria.delete(memoria.keys().next().value!)
}

export function recordado<T>(pantalla: string, entrada: string): T | undefined {
  return memoria.get(claveDe(pantalla, entrada)) as T | undefined
}
