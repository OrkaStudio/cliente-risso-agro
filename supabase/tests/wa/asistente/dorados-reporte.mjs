// Reporte del banco de conversaciones doradas (plan del 01/12): por grupo, cuántos controles pasan y la nota del juez.
// Uso: node supabase/tests/wa/asistente/dorados-reporte.mjs output/wa-asistente/base.json [output/wa-asistente/despues.json]
// Con dos archivos compara: un cambio se acepta sólo si ningún grupo empeora.
import { readFileSync } from 'node:fs'

const rutas = process.argv.slice(2)
if (!rutas.length) throw Error('Uso: node dorados-reporte.mjs corrida.json [otra.json]')
const CRITERIOS = ['usa_lo_que_sabe', 'sin_suposiciones', 'servicial', 'claro_y_breve', 'correcto']
const prom = (xs) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : null)

function porGrupo(r) {
  const grupos = {}
  for (const d of r.dorados ?? []) {
    const g = (grupos[d.grupo] ??= { controles: [], casos: [], juez: Object.fromEntries(CRITERIOS.map((k) => [k, []])) })
    g.controles.push(...d.controles.map((c) => (c.ok ? 1 : 0)))
    g.casos.push(d.controles.every((c) => c.ok) && !d.error ? 1 : 0)
    for (const k of CRITERIOS) if (d.juez?.[k]) g.juez[k].push(d.juez[k].nota)
  }
  return Object.fromEntries(Object.entries(grupos).map(([nombre, g]) => [nombre, {
    'casos que pasan %': Math.round(100 * prom(g.casos)),
    'controles %': Math.round(100 * prom(g.controles)),
    ...Object.fromEntries(CRITERIOS.map((k) => [k, prom(g.juez[k]) == null ? '-' : +prom(g.juez[k]).toFixed(1)])),
  }]))
}

const corridas = rutas.map((r) => JSON.parse(readFileSync(r, 'utf8')))
const tablas = corridas.map(porGrupo)
for (const [i, t] of tablas.entries()) {
  console.log(`\n${corridas[i].etiqueta ?? rutas[i]} · modelo ${corridas[i].modelo}`)
  console.table(t)
}
if (tablas.length === 2) {
  const [a, b] = tablas
  const empeoran = []
  for (const g of Object.keys(a)) {
    if (!b[g]) continue
    for (const k of ['casos que pasan %', 'controles %', ...CRITERIOS]) {
      if (typeof a[g][k] === 'number' && typeof b[g][k] === 'number' && b[g][k] < a[g][k]) empeoran.push(`${g} · ${k}: ${a[g][k]} → ${b[g][k]}`)
    }
  }
  console.log(empeoran.length ? `\nEMPEORA:\n${empeoran.join('\n')}` : '\nNingún grupo empeora.')
  // Los casos que cambiaron de resultado, para leer la charla.
  const clave = (d) => `${d.id}#${d.repeticion}`
  const antes = new Map((corridas[0].dorados ?? []).map((d) => [clave(d), d]))
  for (const d of corridas[1].dorados ?? []) {
    const x = antes.get(clave(d)), ok = (y) => y && y.controles.every((c) => c.ok) && !y.error
    if (x && ok(x) !== ok(d)) console.log(`${ok(d) ? 'MEJORA' : 'EMPEORA'} ${d.id} (${d.grupo}) rep ${d.repeticion}`)
  }
}
// Los controles que más fallan en la última corrida: por dónde seguir.
const ultima = corridas.at(-1).dorados ?? []
const fallos = {}
for (const d of ultima) for (const c of d.controles) if (!c.ok) fallos[`${d.id} · ${c.nombre}`] = (fallos[`${d.id} · ${c.nombre}`] ?? 0) + 1
console.log('\nControles que fallan (veces):')
for (const [k, n] of Object.entries(fallos).sort((a, b) => b[1] - a[1])) console.log(`  ${n}× ${k}`)
