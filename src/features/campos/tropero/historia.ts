// Campos · «Lo que pasó en el 11B» (Figma 900:9563) y el descanso antes de
// que entrara la hacienda (Figma 900:9217, «Descansó 25 días»). Puro.

import type { Observacion } from './panorama'

export type MovimientoPotrero = { animalId: string; fecha: string; origen: string | null; destino: string | null; origenNombre: string | null; destinoNombre: string | null }
export type Labor = { potreroId: string; fecha: string; tipo: 'laboreo' | 'siembra' | 'fertilizacion' | 'fumigacion' | 'corte_forraje' | 'cosecha'; cultivo: string | null; nota: string | null; kg: number | null; createdBy?: string | null; canal?: string }
/** `createdBy`/`canal`/`createdAt`: quién lo cargó, por dónde y a qué hora (permisos, entrega 4; ronda 7). */
export type Hecho = { fecha: string; tipo: 'recorrida' | 'hacienda' | 'labor'; titulo: string; detalle: string | null; createdBy?: string | null; canal?: string; createdAt?: string | null }
/** Un alta, una baja o un alta deshecha de un animal de ese potrero (ronda 7: «no aparece en el historial la carga»). */
export type EventoHacienda = { potreroId: string; tipo: 'alta' | 'baja' | 'deshecha'; categoria: string; motivo: string | null; fecha: string; createdAt: string; createdBy: string | null; canal: string }

const PLURAL: Record<string, string> = { vaca: 'vacas', vaquillona: 'vaquillonas', ternero: 'terneros', ternera: 'terneras', novillo: 'novillos', novillito: 'novillitos', toro: 'toros', oveja: 'ovejas', cordero: 'corderos', cordera: 'corderas', carnero: 'carneros', capon: 'capones' }
const cuantos = (n: number, c: string) => `${n} ${n === 1 ? c : (PLURAL[c] ?? `${c}s`)}`

/** Las altas y bajas de una misma carga (misma hora, mismo tipo) van juntas: «Entraron 3 terneros». */
function hechosDeHacienda(potreroId: string, evs: EventoHacienda[]): Hecho[] {
  const grupos = new Map<string, { e: EventoHacienda; n: number }>()
  for (const e of evs.filter((x) => x.potreroId === potreroId)) {
    const k = [e.createdAt, e.tipo, e.categoria, e.motivo].join('|')
    const g = grupos.get(k)
    if (g) g.n++
    else grupos.set(k, { e, n: 1 })
  }
  return [...grupos.values()].map(({ e, n }) => {
    const a = cuantos(n, e.categoria)
    const titulo = e.tipo === 'alta' ? (n === 1 ? `Entró ${a}` : `Entraron ${a}`)
      : e.tipo === 'deshecha' ? `Se deshizo: ${a}`
      : e.motivo === 'venta' || e.motivo === 'vendido' ? (n === 1 ? `Se vendió ${a}` : `Se vendieron ${a}`)
      : e.motivo === 'muerte' || e.motivo === 'muerto' ? (n === 1 ? `Murió ${a}` : `Murieron ${a}`)
      : n === 1 ? `Salió ${a}` : `Salieron ${a}`
    const detalle = e.tipo === 'deshecha' ? 'Se había cargado de más: ya no cuenta en el rodeo' : null
    return { fecha: e.fecha, tipo: 'hacienda' as const, titulo, detalle, createdBy: e.createdBy, canal: e.canal, createdAt: e.createdAt }
  })
}

export const LABOR: Record<Labor['tipo'], string> = { laboreo: 'Laboreo', siembra: 'Siembra', fertilizacion: 'Fertilización', fumigacion: 'Fumigación', corte_forraje: 'Corte de forraje', cosecha: 'Cosecha' }
const PASTO = { abundante: 'abundante', normal: 'normal', escaso: 'escaso', pelado: 'pelado' }
const AGUA = { llena: 'llena', normal: 'normal', baja: 'baja', seca: 'seca' }
const dias = (a: string, b: string) => Math.max(0, Math.round((Date.parse(b.slice(0, 10)) - Date.parse(a.slice(0, 10))) / 86_400_000))

/** Cuántos días descansó antes de la entrada (desde la última salida anterior). Sin salida antes: null. */
export function descansoPrevio(potreroId: string, entrada: string, movs: MovimientoPotrero[]): number | null {
  const salidas = movs.filter((m) => m.origen === potreroId && m.fecha < entrada).map((m) => m.fecha).sort()
  const ultima = salidas.at(-1)
  return ultima ? dias(ultima, entrada) : null
}

/** Lo que pasó en un potrero, de lo nuevo a lo viejo: recorridas, entradas y salidas de hacienda (agrupadas por día) y labores. */
export function historiaDelPotrero(potreroId: string, obs: Observacion[], movs: MovimientoPotrero[], labores: Labor[], hacienda: EventoHacienda[] = []): Hecho[] {
  const r: Hecho[] = [...hechosDeHacienda(potreroId, hacienda)]
  for (const o of obs.filter((x) => x.potreroId === potreroId)) {
    const partes = [o.pasto && `pasto ${PASTO[o.pasto]}`, o.agua && `agua ${AGUA[o.agua]}`, o.electrico === 'cortado' && 'eléctrico cortado'].filter(Boolean) as string[]
    r.push({ fecha: o.fecha, tipo: 'recorrida', titulo: 'Recorrida', detalle: [partes.join(', '), o.novedad && `«${o.novedad}»`].filter(Boolean).join('. ') || null, createdBy: o.createdBy, canal: o.canal, createdAt: o.createdAt ?? null })
  }
  const grupos = new Map<string, { n: number; otro: string | null; entra: boolean }>()
  for (const m of movs) {
    const entra = m.destino === potreroId
    if (!entra && m.origen !== potreroId) continue
    const k = `${m.fecha}|${entra ? 'e' : 's'}|${entra ? m.origenNombre : m.destinoNombre}`
    const g = grupos.get(k) ?? { n: 0, otro: entra ? m.origenNombre : m.destinoNombre, entra }
    g.n++
    grupos.set(k, g)
  }
  for (const [k, g] of grupos) {
    const una = g.n === 1
    r.push({
      fecha: k.split('|')[0]!,
      tipo: 'hacienda',
      titulo: g.entra ? (una ? 'Entró 1 animal' : `Entraron ${g.n} animales`) : una ? 'Salió 1 animal' : `Salieron ${g.n} animales`,
      detalle: g.otro ? (g.entra ? `Desde el ${g.otro}` : `Al ${g.otro}`) : null,
    })
  }
  for (const l of labores.filter((x) => x.potreroId === potreroId)) {
    r.push({ fecha: l.fecha, tipo: 'labor', titulo: LABOR[l.tipo], detalle: [l.cultivo, l.kg != null && `${l.kg.toLocaleString('es-AR')} kg`, l.nota].filter(Boolean).join(' · ') || null, createdBy: l.createdBy, canal: l.canal })
  }
  // Lo más nuevo arriba; en el mismo día, por hora.
  return r.sort((a, b) => b.fecha.localeCompare(a.fecha) || (b.createdAt ?? '').localeCompare(a.createdAt ?? ''))
}
