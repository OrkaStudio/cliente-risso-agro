// ¿Esto ya se anotó? (ronda 7, B1 y B2: «ayer y hoy cargamos lo mismo del molino y el bot no preguntó si era lo mismo»,
// «debería haber preguntado si es lo mismo que se cargó ayer»). No depende de las palabras exactas: compara de qué
// habla cada hecho (el molino, el agua, el eléctrico, un animal y lo que le pasa), con o sin errores de tipeo.

const normal = (s: string) => s.toLowerCase().normalize('NFD').replace(/\p{Diacritic}/gu, '').replace(/[^a-z0-9ñ ]+/g, ' ').replace(/\s+/g, ' ').trim()

/** Las cosas del campo de las que se puede hablar. Cada una con las formas en que se dice (y se escribe mal). */
const OBJETOS: [string, RegExp][] = [
  ['molino', /\bmolin/],
  ['bebedero', /\b(bebeder|bebedor|vebeder|aguad|tanque|australiano|agua\b)/],
  ['electrico', /\b(electric|elctric|eletric|boyero|hilo|pastor|corriente)/],
  ['alambre', /\b(alambr|poste|varilla)/],
  ['tranquera', /\b(tranquer|porton|puerta)/],
  ['pasto', /\b(pasto|pastura|verdeo|rastrojo|forraje)/],
  ['manga', /\b(manga|corral|brete)/],
  ['camino', /\b(camino|huella|barro|anegad|inundad)/],
]
/** Lo que le pasa a un animal. */
const ESTADOS: [string, RegExp][] = [
  ['muerto', /\b(muri|muert|mortand)/],
  ['caido', /\b(caid|tirad|echad)/],
  ['rengo', /\b(reng|cojea|pata)/],
  ['flaco', /\b(flac|desnutr)/],
  ['parto', /\b(pari|naci|parto|parida)/],
  ['suelto', /\b(suelt|escapad|se paso|se pasaron|cruzad)/],
  ['enfermo', /\b(enferm|tos|diarrea|empast|hinchad|lastim|herid|bichad|miasis)/],
]
const ANIMALES = /\b(vaca|vaquillon|ternero|ternera|novill|toro|oveja|cordero|cordera|carnero|capon|yegua|caballo|potrill|animal)/

export type Hecho = { texto?: string | null; agua?: string | null; electrico?: string | null }

export function temas(h: Hecho): { objetos: Set<string>; estados: Set<string>; animal: string | null } {
  const t = normal(h.texto ?? '')
  const objetos = new Set(OBJETOS.filter(([, r]) => r.test(t)).map(([n]) => n))
  if (h.agua === 'seca' || h.agua === 'baja') objetos.add('bebedero')
  if (h.electrico === 'cortado') objetos.add('electrico')
  const estados = new Set(ESTADOS.filter(([, r]) => r.test(t)).map(([n]) => n))
  const animal = t.match(ANIMALES)?.[1] ?? null
  return { objetos, estados, animal }
}

/**
 * Dos avisos del mismo potrero hablan de lo mismo si comparten una cosa del campo (el molino, el agua…) o el mismo
 * animal con lo mismo (vaca caída / vaca tirada). Un aviso de pasto y otro de agua no son el mismo.
 */
export function mismoHecho(a: Hecho, b: Hecho): boolean {
  const x = temas(a), y = temas(b)
  const objeto = [...x.objetos].some((o) => y.objetos.has(o))
  const animal = !!x.animal && x.animal === y.animal && [...x.estados].some((e) => y.estados.has(e))
  // Un animal con un estado distinto («rengo» y «muerto») no es lo mismo aunque se hable del mismo potrero.
  if (x.estados.size && y.estados.size && ![...x.estados].some((e) => y.estados.has(e))) return false
  return objeto || animal
}

/** «hoy a las 17:15», «ayer a las 9:02» o «el 01/12», en hora argentina. */
export function cuandoFue(iso: string, hoy: string): string {
  const d = new Date(Date.parse(iso) - 3 * 3600_000).toISOString()
  const dia = d.slice(0, 10), hora = d.slice(11, 16)
  const ayer = new Date(Date.parse(hoy + 'T12:00:00Z') - 86_400_000).toISOString().slice(0, 10)
  return dia === hoy ? `hoy a las ${hora}` : dia === ayer ? `ayer a las ${hora}` : `el ${dia.slice(8, 10)}/${dia.slice(5, 7)}`
}
