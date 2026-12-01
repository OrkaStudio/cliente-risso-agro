// Cuánto tarda cada etapa de un mensaje (TASK-077, 1.9). En la prueba del 30/11 un «Ver mapa», que no usa el
// modelo y se dibuja en 0,1 s, tardó 13 s: 9 se iban entre tomar el mensaje y mandar la imagen. Esto lo deja
// medido en los logs, una línea por mensaje: `wa-tiempos {"mensaje":…,"total":…,"etapas":{"leido":…,…}}`.
// Sólo tiempos y nombres de etapa: nunca el contenido del mensaje.
type Reloj = { inicio: number; ultimo: number; etapas: Record<string, number> }
const relojes = new Map<string, Reloj>()

export function iniciarReloj(mensajeId: string): void {
  const ahora = performance.now()
  relojes.set(mensajeId, { inicio: ahora, ultimo: ahora, etapas: {} })
}

/** Cierra la etapa en curso con este nombre (ms desde la marca anterior). Si se repite, suma. */
export function marcar(mensajeId: string, etapa: string): void {
  const r = relojes.get(mensajeId)
  if (!r) return
  const ahora = performance.now()
  r.etapas[etapa] = (r.etapas[etapa] ?? 0) + Math.round(ahora - r.ultimo)
  r.ultimo = ahora
}

export function cerrarReloj(mensajeId: string, extra: Record<string, unknown> = {}): void {
  const r = relojes.get(mensajeId)
  if (!r) return
  relojes.delete(mensajeId)
  console.log('wa-tiempos', JSON.stringify({ mensaje: mensajeId, total: Math.round(performance.now() - r.inicio), etapas: r.etapas, ...extra }))
}
