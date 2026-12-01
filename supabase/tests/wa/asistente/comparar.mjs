// Compara dos corridas del asistente (TASK-077): ¿el cambio mejoró o empeoró?
// Uso: node supabase/tests/wa/asistente/comparar.mjs output/wa-asistente/antes.json output/wa-asistente/despues.json
// Con un solo archivo muestra esa corrida sola.
import { readFileSync } from 'node:fs'

const [antesRuta, despuesRuta] = process.argv.slice(2)
if (!antesRuta) throw Error('Uso: node comparar.mjs antes.json [despues.json]')
const leer = ruta => JSON.parse(readFileSync(ruta, 'utf8'))

const pct = (xs, q) => {
  if (!xs.length) return null
  const o = [...xs].sort((a, b) => a - b)
  return o[Math.min(o.length - 1, Math.floor(q * o.length))]
}
const prom = xs => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : null)

function resumen(r) {
  const turnos = r.mediciones.flatMap(m => m.turnos ?? [])
  const firmes = r.mediciones.filter(m => !m.objetivo)
  const objetivos = r.mediciones.filter(m => m.objetivo)
  return {
    etiqueta: r.etiqueta ?? r.fecha,
    turnos: turnos.length,
    'seg p50': pct(turnos.map(t => t.ms), 0.5) / 1000,
    'seg p90': pct(turnos.map(t => t.ms), 0.9) / 1000,
    'tokens entrada (prom)': Math.round(prom(turnos.map(t => t.entrada)) ?? 0),
    'rondas (prom)': +(prom(turnos.map(t => t.rondas)) ?? 0).toFixed(1),
    'respuestas rehechas': turnos.filter(t => t.rehechas).length,
    'largo p50': pct(turnos.map(t => t.largo), 0.5),
    'largo máx': Math.max(0, ...turnos.map(t => t.largo)),
    'con **markdown**': turnos.filter(t => t.markdown).length,
    'turnos con error': turnos.filter(t => t.estado !== 'respondido').length,
    'casos firmes que pasan': `${firmes.filter(m => m.ok).length}/${firmes.length}`,
    'objetivos cumplidos': `${objetivos.filter(m => m.ok).length}/${objetivos.length}`,
  }
}

// Menos es mejor en todo salvo en los conteos de casos.
const mejorSiBaja = k => !k.startsWith('casos') && !k.startsWith('objetivos') && k !== 'turnos' && k !== 'etiqueta'

const a = leer(antesRuta), ra = resumen(a)
if (!despuesRuta) {
  console.table(ra)
} else {
  const b = leer(despuesRuta), rb = resumen(b)
  const filas = {}
  for (const k of Object.keys(ra)) {
    let marca = ''
    if (typeof ra[k] === 'number' && typeof rb[k] === 'number' && mejorSiBaja(k) && ra[k] !== rb[k])
      marca = (rb[k] < ra[k]) ? 'mejor' : 'peor'
    if (typeof ra[k] === 'string' && k !== 'etiqueta' && ra[k] !== rb[k])
      marca = Number(rb[k].split('/')[0]) > Number(ra[k].split('/')[0]) ? 'mejor' : 'peor'
    filas[k] = { antes: ra[k], después: rb[k], '': marca }
  }
  console.table(filas)
  // Caso por caso: qué cambió de estado.
  const estado = r => Object.fromEntries(r.mediciones.map(m => [`${m.caso} #${m.repeticion}`, m.ok]))
  const ea = estado(a), eb = estado(b)
  const cambios = Object.keys({ ...ea, ...eb }).filter(k => ea[k] !== eb[k])
  if (cambios.length) {
    console.log('\nCasos que cambiaron:')
    for (const k of cambios) console.log(` ${eb[k] ? '✔ ahora pasa ' : '✘ ahora falla'}  ${k}`)
  }
}
