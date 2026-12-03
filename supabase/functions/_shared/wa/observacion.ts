// Los campos de una observación (agua, eléctrico, pasto) a partir de lo que dijo la persona (03/12).
// La app arma «Para atender hoy» con estos campos (src/features/inicio/para-atender-api.ts: agua 'seca' → «Sin agua»,
// eléctrico 'cortado' → urgente). El bot guardaba sólo el texto («1C sin agua») con el agua vacía, así que la app no lo
// veía como urgente. Si el modelo no los completó, se completan acá, de forma conservadora: ante una negación
// («no falta agua», «el eléctrico anda bien») no se marca un problema.
import type { AGUA, ELECTRICO, PASTO } from './tipos.ts'

type Campos = { agua?: (typeof AGUA)[number]; electrico?: (typeof ELECTRICO)[number]; pasto?: (typeof PASTO)[number] }

const normal = (s: string) => s.toLowerCase().normalize('NFD').replace(/\p{Diacritic}/gu, '').replace(/\s+/g, ' ')

/** Una frase negada no marca problema: «no falta agua», «ya no está cortado». */
const negada = (t: string, i: number) => /\b(no|ya no|nunca|tampoco)\s+(\S+\s+){0,2}$/.test(t.slice(Math.max(0, i - 25), i))

function busca(t: string, re: RegExp): boolean {
  for (const m of t.matchAll(new RegExp(re.source, 'g'))) if (!negada(t, m.index ?? 0)) return true
  return false
}

export function camposDeLaObservacion(texto: string): Campos {
  const t = normal(texto)
  const r: Campos = {}
  if (busca(t, /\b(sin agua|falta(n)? (de )?agua|no (hay|tiene|tienen) agua|(aguada|bebedero|tanque|represa) (esta |estaba )?(seca|seco|vacia|vacio)|se seco (la aguada|el bebedero|el tanque))\b/)) r.agua = 'seca'
  else if (busca(t, /\b((bebedero|tanque|aguada|agua)( \S+){0,3} (esta |estaba )?(bajo|baja|abajo|con poca agua)|poca agua|agua baja|le falta agua al (bebedero|tanque))\b/)) r.agua = 'baja'
  if (busca(t, /\b((electrico|boyero|hilo|alambrado electrico)( \S+){0,3} (esta |estaba )?(cortado|caido|sin corriente|tirado)|se corto el (electrico|boyero|hilo)|corte (del|de) electrico|el (electrico|boyero) no (anda|tira|funciona)|sin corriente)\b/)) r.electrico = 'cortado'
  if (busca(t, /\b(pelado|sin pasto)\b/)) r.pasto = 'pelado'
  else if (busca(t, /\b(poco pasto|pasto (escaso|corto|justo))\b/)) r.pasto = 'escaso'
  else if (busca(t, /\b(mucho pasto|pasto (alto|abundante|de sobra)|sobra pasto)\b/)) r.pasto = 'abundante'
  return r
}
