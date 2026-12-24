// Los animales por cuenta, campo, potrero o categoría, y lo sembrado (ronda 9, D2: «¿en qué potreros tengo más
// animales?» se contestaba por campo y los cultivos cargados no se veían). Módulo puro.
import { listaY, recorte } from './consulta-plata.ts'
import type { Boton, Mensaje } from './tipos.ts'

export type FilaAnimales = { campo_id: string | null; campo: string | null; potrero_id: string | null; potrero: string | null; categoria: string; n: number }
export type OpcionesHacienda = { variosCampos: boolean; campos: { id: string; nombre: string }[]; campo?: { id: string; nombre: string } | null; puedeCargar: boolean }
const OVINOS = new Set(['oveja', 'cordero', 'cordera', 'carnero', 'capon', 'borrego', 'borrega']), EQUINOS = new Set(['yegua', 'caballo', 'potro', 'potranca', 'potrillo', 'padrillo'])
const IRREGULARES: Record<string, string> = { capon: 'capones' }
export const pluralAnimal = (c: string, n: number) => n === 1 ? (c === 'capon' ? 'capón' : c) : IRREGULARES[c] ?? `${c}s`
const num = (n: number) => n.toLocaleString('es-AR')
const total = (fs: FilaAnimales[]) => fs.reduce((a, f) => a + f.n, 0)
function sumar<T extends string>(fs: FilaAnimales[], k: (f: FilaAnimales) => T) { const m = new Map<T, FilaAnimales[]>(); for (const f of fs) m.set(k(f), [...(m.get(k(f)) ?? []), f]); return [...m.values()].map((x) => ({ f: x[0], n: total(x) })).sort((a, b) => b.n - a.n || (a.f.potrero ?? '').localeCompare(b.f.potrero ?? '', 'es', { numeric: true })) }
const especies = (fs: FilaAnimales[]) => {
  const e = (c: string) => OVINOS.has(c) ? 'ovinos' : EQUINOS.has(c) ? 'equinos' : 'vacunos', m = new Map<string, number>()
  for (const f of fs) m.set(e(f.categoria), (m.get(e(f.categoria)) ?? 0) + f.n)
  return [...m].sort((a, b) => b[1] - a[1]).map(([x, n]) => `${num(n)} ${n === 1 ? x.slice(0, -1) : x}`)
}
const SIN: (o: OpcionesHacienda, en: string) => Mensaje = (o, en) => ({ texto: `🐄 *Todavía no hay animales cargados${en}*`, ...(o.puedeCargar ? { botones: [{ id: `waop|Quiero cargar hacienda${en}`, titulo: 'Cargar hacienda' }] } : {}) })

/** «¿Cuántos animales tengo?» */
export function textoTotal(fs: FilaAnimales[], o: OpcionesHacienda): Mensaje {
  const xs = o.campo ? fs.filter((f) => f.campo_id === o.campo!.id) : fs, en = o.campo && o.variosCampos ? ` en ${o.campo.nombre}` : '', n = total(xs)
  if (!n) return SIN(o, en)
  const esp = especies(xs), cab = `🐄 *Tenés ${num(n)} ${n === 1 ? 'animal' : 'animales'}${en}*${esp.length > 1 ? `\nSon ${listaY(esp)}.` : ''}`
  if (!o.campo && o.variosCampos) {
    const c = sumar(xs, (f) => f.campo_id ?? ''), con = new Set(c.map((x) => x.f.campo_id)), sin = o.campos.filter((x) => !con.has(x.id))
    return { texto: `${cab}\n\n${c.slice(0, 10).map((x) => `• ${x.f.campo ?? 'Sin potrero'}: ${num(x.n)}`).join('\n')}${c.length > 10 ? `\n• Y ${num(c.slice(10).reduce((a, x) => a + x.n, 0))} en ${c.length - 10} campos más` : ''}${sin.length && sin.length <= 4 ? `\n\nEn ${listaY(sin.map((x) => x.nombre))} no hay.` : ''}`,
      botones: [{ id: 'wac|animales|categorias|todos', titulo: 'Ver por categoría' }, { id: 'wac|animales|elegir', titulo: 'Ver un campo' }] }
  }
  return { texto: `${cab}\n\n${categorias(xs)}`, botones: [{ id: `wac|animales|potreros|${o.campo?.id ?? 'todos'}`, titulo: 'Ver por potrero' }, ...(o.campo && o.variosCampos ? [{ id: 'wac|animales|elegir', titulo: 'Ver otro campo' }] : [])] }
}
const categorias = (xs: FilaAnimales[]) => sumar(xs, (f) => f.categoria).map((x) => `• ${pluralAnimal(x.f.categoria, 2).replace(/^./, (l) => l.toUpperCase())}: ${num(x.n)}`).join('\n')
export function textoCategorias(fs: FilaAnimales[], o: OpcionesHacienda): Mensaje {
  const n = total(fs)
  return n ? { texto: `🐄 *${num(n)} animales, por categoría*\n\n${categorias(fs)}`, botones: [{ id: 'wac|animales|potreros|todos', titulo: 'Ver por potrero' }] } : SIN(o, '')
}
/** «¿En qué potreros tengo más animales?», «¿dónde están los terneros?» Los empatados, juntos. */
export function textoPotreros(fs: FilaAnimales[], o: OpcionesHacienda, op: { categoria?: string | null; todos?: boolean; total?: boolean } = {}): Mensaje {
  const cat = op.categoria ?? null, xs = fs.filter((f) => (!o.campo || f.campo_id === o.campo.id) && (!cat || f.categoria === cat))
  const en = o.campo && o.variosCampos ? ` en ${o.campo.nombre}` : '', de = o.variosCampos && !o.campo
  if (!total(xs)) return cat ? { texto: `🐄 *No hay ${pluralAnimal(cat, 2)} cargad${/a$/.test(cat) ? 'as' : 'os'}${en}*`, botones: [{ id: 'wac|animales|total|todos', titulo: 'Ver qué hay' }] } : SIN(o, en)
  const ps = sumar(xs.filter((f) => f.potrero_id), (f) => f.potrero_id!), sueltos = total(xs.filter((f) => !f.potrero_id)), [p, ...resto] = ps
  const nombre = (x: { f: FilaAnimales }) => `${x.f.potrero}${de ? ` de ${x.f.campo}` : ''}`
  const colaSueltos = sueltos ? `\n\n${sueltos === 1 ? 'Hay 1 animal' : `Hay ${num(sueltos)}`} sin potrero asignado.` : ''
  if (!p) return { texto: `🐄 *${num(sueltos)} sin potrero asignado${en}*` }
  if (op.todos) return { texto: `🐄 *${cat ? pluralAnimal(cat, 2).replace(/^./, (l) => l.toUpperCase()) : 'Animales'} por potrero${en}: ${num(total(xs))}*\n\n${ps.slice(0, 25).map((x) => `• ${nombre(x)}: ${num(x.n)}`).join('\n')}${ps.length > 25 ? `\n• Y ${ps.length - 25} potreros más: ${num(ps.slice(25).reduce((a, x) => a + x.n, 0))}` : ''}${colaSueltos}` }
  const cantidad = `${num(p.n)}${cat ? ` ${pluralAnimal(cat, p.n)}` : ''}`
  const grupos: { n: number; xs: typeof ps }[] = []
  for (const x of resto) { const g = grupos.find((y) => y.n === x.n); if (g) g.xs.push(x); else grupos.push({ n: x.n, xs: [x] }) }
  let visibles = 0
  const lineas = grupos.slice(0, 4).filter((g) => (visibles + g.xs.length <= 6) && (visibles += g.xs.length)).map((g) => {
    const porCampo = new Map<string, string[]>(); for (const x of g.xs) porCampo.set(x.f.campo ?? '', [...(porCampo.get(x.f.campo ?? '') ?? []), x.f.potrero!])
    return `• ${listaY([...porCampo].map(([c, ns]) => `${listaY(ns)}${de ? ` de ${c}` : ''}`))}: ${num(g.n)}${g.xs.length > 1 ? ' cada uno' : ''}`
  })
  const quedan = resto.length - visibles
  // «¿Cuántos terneros tengo?»: primero cuántos, después dónde.
  if (op.total && cat) {
    const n = total(xs), uno = ps.length === 1 && !sueltos
    return { texto: `🐄 *Tenés ${num(n)} ${pluralAnimal(cat, n)}${en}*${uno ? `\nEstá${n === 1 ? '' : 'n'} en el ${nombre(p)}.` : `\n\n• ${nombre(p)}: ${num(p.n)}\n${lineas.join('\n')}`.trimEnd()}${quedan > 0 ? `\n\nHay más en ${quedan === 1 ? 'otro potrero' : `otros ${quedan} potreros`}.` : ''}${colaSueltos}`,
      botones: quedan > 0 ? [{ id: `wac|animales|lista|${o.campo?.id ?? 'todos'}|${cat}`, titulo: 'Ver todos' }] : [{ id: `wamapa|${p.f.campo_id}|${p.f.potrero_id}`, titulo: recorte(`Mapa del ${p.f.potrero}`, 20) }] }
  }
  const botones: Boton[] = [...(quedan > 0 ? [{ id: `wac|animales|lista|${o.campo?.id ?? 'todos'}${cat ? `|${cat}` : ''}`, titulo: 'Ver todos' }] : []), { id: `wamapa|${p.f.campo_id}|${p.f.potrero_id}`, titulo: recorte(`Mapa del ${p.f.potrero}`, 20) }]
  return { texto: `🐄 *El ${nombre(p)} tiene ${cantidad}*${lineas.length ? `\n\n${lineas.join('\n')}` : ''}${quedan > 0 ? `\n\nHay ${num(resto.reduce((a, x) => a + x.n, 0) - grupos.slice(0, 4).filter((_, i) => i < lineas.length).reduce((a, g) => a + g.n * g.xs.length, 0))} más en ${quedan === 1 ? 'otro potrero' : `otros ${quedan} potreros`}.` : ''}${colaSueltos}`, botones }
}

export type FilaCultivo = { id: string; potrero: string; campo_id: string; campo: string; estado: string; cultivo: string | null; hectareas: number | null }
const ESTADO: Record<string, string> = { siembra: 'en siembra', cosecha: 'en cosecha', rastrojo: 'en rastrojo', preparacion: 'en preparación' }
/** Los cultivos que se ofrecen cuando falta decir cuál (los de la app). */
export const CULTIVOS = ['Trigo', 'Maíz', 'Soja', 'Girasol', 'Pastura', 'Verdeo', 'Raigrás', 'Avena']
/** «¿Qué tengo sembrado?»: lo cargado en la app; si a uno le falta el cultivo, se pregunta por ese. */
export function textoSembrado(fs: FilaCultivo[], o: OpcionesHacienda): Mensaje {
  const xs = fs.filter((f) => !o.campo || f.campo_id === o.campo.id), de = o.variosCampos && !o.campo
  const con = xs.filter((f) => f.cultivo?.trim()), sin = xs.filter((f) => !f.cultivo?.trim() && ['cultivo', 'siembra', 'cosecha'].includes(f.estado))
  if (!con.length && !sin.length) return { texto: `${o.campo && o.variosCampos ? `En ${o.campo.nombre} no` : 'No'} hay nada sembrado en la app.\n\nSi sembraste algo, contame qué y en qué potrero.`,
    ...(o.campo && o.variosCampos && fs.some((f) => f.cultivo) ? { botones: [{ id: 'wac|sembrado|todos', titulo: 'Ver los otros campos' }] } : {}) }
  const linea = (f: FilaCultivo) => `• ${f.potrero}${de ? ` de ${f.campo}` : ''}${[f.hectareas ? `${num(Math.round(f.hectareas))} ha` : '', ESTADO[f.estado] ?? ''].filter(Boolean).map((x, i) => (i ? ', ' : ': ') + x).join('')}`
  const cultivos = [...new Set(con.map((f) => f.cultivo!.trim()))], b: string[] = []
  if (cultivos.length === 1) b.push(`🌱 *${cultivos[0]} en ${con.length === 1 ? '1 potrero' : `${con.length} potreros`}*\n\n${con.slice(0, 12).map(linea).join('\n')}`)
  else if (cultivos.length) b.push(`🌱 *Hay ${cultivos.length} cultivos en ${con.length} potreros*\n\n${cultivos.slice(0, 6).map((c) => `*${c}*\n${con.filter((f) => f.cultivo!.trim() === c).slice(0, 8).map(linea).join('\n')}`).join('\n\n')}`)
  const s = sin[0], el = s && `El ${s.potrero}${de ? ` de ${s.campo}` : ''}`
  if (s) b.push(`${con.length ? '' : '🌱 '}${el} figura en ${s.estado}, sin decir cuál.${o.puedeCargar ? cultivos.length === 1 ? ` ¿También es ${cultivos[0].toLowerCase()}?` : ' ¿Qué hay sembrado?' : ''}`)
  if (!s || !o.puedeCargar) return { texto: b.join('\n\n') }
  const uno = cultivos.length === 1 && [...`Sí, ${cultivos[0].toLowerCase()}`].length <= 20
  return { texto: b.join('\n\n'), botones: [...(uno ? [{ id: `wac|cultivo|${s.id}|${cultivos[0]}`, titulo: `Sí, ${cultivos[0].toLowerCase()}` }] : []), { id: `wac|cultivos|${s.id}`, titulo: uno ? 'Es otro' : 'Elegir cultivo' }, { id: `wac|cultivo|${s.id}|-`, titulo: 'No hay cultivo' }] }
}
