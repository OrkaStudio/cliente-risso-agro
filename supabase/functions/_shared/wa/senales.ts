// Lo que la app («Para atender», Agenda) y el bot («¿qué hay de nuevo?») tienen que entender igual de una recorrida: si
// faltan animales y qué tan urgente es lo que alguien escribió. Estaba escrito dos veces y no decía lo mismo (30/12:
// «Vacas abortadas» no llegaba al Inicio, y «Faltan 158» salía en los dos lados sin que faltara ninguno). Módulo puro.
import { CATEGORIAS_MORTANDAD } from './tipos.ts'

/** Días que vale un conteo. */
export const CONTEO_VIGENTE = 3

/**
 * Cuántos faltan. Se compara contra los que había AL CONTAR (`conteo_de`, lo guarda la base), de la categoría que se contó:
 * lo que entra o sale después no cambia lo que se vio. Sin ese dato no se puede saber, y no se dice nada.
 */
export function faltantesDelConteo(o: { conteo: number | null; conteo_de: number | null; cabezas: number | null; hace: number }): { faltan: number; de: number } | null {
  if (!o.conteo || o.conteo < 0 || o.conteo_de == null || !o.cabezas || o.hace > CONTEO_VIGENTE || o.conteo >= o.conteo_de) return null
  return { faltan: o.conteo_de - o.conteo, de: o.conteo_de }
}

/** Qué se contó: lo que entendió el modelo o, si no lo dijo, la única categoría que nombra el texto. null: todos. */
export function categoriaContada(categoria: string | null, texto: string): (typeof CATEGORIAS_MORTANDAD)[number] | null {
  if (categoria) return CATEGORIAS_MORTANDAD.find((c) => c === categoria) ?? null
  const dichas = CATEGORIAS_MORTANDAD.filter((c) => new RegExp(`\\b${c}(?:s|es)?\\b`, 'i').test(texto))
  return dichas.length === 1 ? dichas[0] : null
}

const ANIMALES = /\bmuri|\bmuert|ca[ií]d[ao]|herid|lastimad|empantan|\babort|enferm|\bbichera|embichad|diarrea/gi
const SIN_AGUA = /sin agua|falta(?:n)? (?:el )?agua/i
const ARREGLAR = /\brot[oa]|cortad|alambr|tranquer|bebedero|molino|tanque|aguada|bomba|\breng|coje/i
const DE_AGUA = /agua|bebedero|tanque|bomba/i, DE_ELECTRICO = /el[eé]ctric|boyero/i
/** «Sin animales enfermos», «no vi ninguna vaca caída»: no pasó. */
const NEGADO = /\b(?:sin|no (?:hay|hubo|vi|vimos|tiene|tienen)|ning[uú]n[ao]?)\s+(?:[a-záéíóúñü]+\s+){0,2}$/i
/** «Alambrado caído», «pasto muerto»: lo caído o muerto es una cosa, no un animal. */
const DE_UNA_COSA = /(?:^|[^a-záéíóúñü])(?:alambr|tranquer|[aá]rbol|rama|poste|palo|varilla|hilo|cable|torre|techo|chapa|galp|manga|corral|cerco|molino|tanque|bebedero|bomba|cartel|antena|se[ñn]al|pasto|pastura|verdeo|ma[ií]z|soja|trigo|avena|cultivo|planta|monte)[a-záéíóúñü]*\s+(?:(?:que|est[aá]n?|qued[oó]|quedaron|medio|media|muy|casi|todo|toda|todos|todas|del|de|la|el|fondo|entrada)\s+){0,4}$/i
const CAIDO = /^ca[ií]d/i

/**
 * La urgencia de lo que alguien escribió: 2 (hoy) si es la salud de un animal o falta agua, 5 (esta semana) si hay algo
 * para arreglar, 9 si es una nota. Lo que sólo repite el agua o el eléctrico ya marcados se saca: es el mismo aviso.
 */
export function urgenciaDeNovedad(novedad: string, o: { agua: string | null; electrico: string | null }): { texto: string; urgencia: 2 | 5 | 9; deAnimales: boolean } {
  const repetida = (x: string) => ((o.agua === 'seca' || o.agua === 'baja') && DE_AGUA.test(x)) || (o.electrico === 'cortado' && DE_ELECTRICO.test(x))
  const texto = novedad.split(' · ').map((x) => x.trim()).filter((x) => x && !repetida(x)).join(' · ')
  const pasos = [...texto.matchAll(ANIMALES)].filter((m) => !NEGADO.test(texto.slice(0, m.index)))
  const deCosas = pasos.filter((m) => DE_UNA_COSA.test(texto.slice(0, m.index)))
  const deAnimales = pasos.length > deCosas.length
  const arreglar = ARREGLAR.test(texto) || deCosas.some((m) => CAIDO.test(m[0]))
  return { texto, urgencia: deAnimales || SIN_AGUA.test(texto) ? 2 : arreglar ? 5 : 9, deAnimales }
}
