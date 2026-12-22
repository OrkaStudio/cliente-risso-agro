/** «Malujaje», «Malujaje y Ferretti», «Malujaje, Ferretti y 3 más». */
export function lista(nombres: string[]): string {
  if (nombres.length <= 3) return nombres.length < 2 ? nombres.join('') : `${nombres.slice(0, -1).join(', ')} y ${nombres.at(-1)}`
  return `${nombres.slice(0, 2).join(', ')} y ${nombres.length - 2} más`
}
