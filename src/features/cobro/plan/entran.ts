/** Los fundadores entran de a uno: la grilla los llena y el número baja al mismo tiempo (Lau, 28/12). */
const ESPERA = 0.5
/** Con pocos no se apura ni se estira: a lo sumo dos segundos. */
const dura = (ocupados: number) => Math.min(2, 0.35 + ocupados * 0.05)

/** Cuántos ya entraron a los `s` segundos, con decimales: la parte es el que está entrando. */
export function cuantosEntraron(ocupados: number, s: number): number {
  const x = Math.min(1, Math.max(0, (s - ESPERA) / dura(ocupados)))
  return ocupados * (1 - (1 - x) ** 2)
}
export const terminanDeEntrar = (ocupados: number) => ESPERA + dura(ocupados)
