// Lo que hay que pagar, lo que se pagó, lo que deben y los pagos repetidos, armado por el servidor (ronda 9, 22/12).
// El bot decía que La Porteña debía $70.980.000 y eran $48.100.800: la consulta traía 15 pagos y el modelo los sumaba.
// Reglas: los totales salen de TODOS los movimientos; vencido, por vencer y pagado nunca se suman juntos; lo que no tiene
// precio se dice aparte y no se estima; con varios campos, todo número dice de dónde es. Módulo puro.
import { ddmm, diaSemana, diasEntre, montoTexto, nombreMes, norm, pesos, sumarDias } from './texto.ts'
import type { Boton, Mensaje } from './tipos.ts'

export type MovPlata = {
  id: string; tipo: 'gasto' | 'ingreso'; estado: 'pendiente' | 'liquidado'; monto: number
  descripcion: string | null; contraparte: string | null; categoria: string | null
  campo: string | null; campo_id: string | null
  /** Vencimiento, o la fecha del movimiento si no tiene. */
  vence: string
  /** La fecha del gasto o de la venta (devengo). */
  fecha: string
  pagado: string | null
  serie: string | null
}
export type OpcionesPlata = { hoy: string; campo?: { id: string; nombre: string } | null; variosCampos: boolean; puedeCargar: boolean; duplicados?: Duplicado[] }

export const recorte = (s: string, n: number) => {
  const c = [...s]
  if (c.length <= n) return s
  const x = c.slice(0, n - 1).join(''), e = x.lastIndexOf(' ')
  return (e > n / 2 ? x.slice(0, e) : x).replace(/[\s,.;:(—-]+$/, '') + '…'
}
/** Los campos eliminados no tienen id: se distinguen por el nombre guardado, para no juntarlos en uno. */
const claveCampo = (m: MovPlata) => m.campo_id ?? m.campo ?? ''
export const listaY = (xs: string[]) => xs.length < 2 ? xs.join('') : `${xs.slice(0, -1).join(', ')} ${/^h?i(?!e)/i.test(xs.at(-1)!) ? 'e' : 'y'} ${xs.at(-1)}`
const mayus = (s: string) => s.charAt(0).toUpperCase() + s.slice(1)
const suma = (ms: { monto: number }[]) => ms.reduce((a, m) => a + Math.round(m.monto * 100), 0) / 100

const CUOTA = /\s*(?:[—–-]\s*|\(|,\s*)?cuota\s+(\d+)\s*(?:de|\/)\s*(\d+)\)?/i
const cuotaDe = (m: Pick<MovPlata, 'descripcion'>) => { const x = CUOTA.exec(m.descripcion ?? ''); return x ? { n: +x[1], de: +x[2] } : null }
const FACTURA = /\b(\d{4,5})\s*-\s*(\d{6,8})\b/
/** El número de la factura, sin ceros de más: «0004-00002217» y «4-2217» son la misma. */
export const facturaDe = (m: Pick<MovPlata, 'descripcion'>): string | null => { const x = FACTURA.exec(m.descripcion ?? ''); return x ? `${+x[1]}-${+x[2]}` : null }
const facturaTexto = (m: Pick<MovPlata, 'descripcion'>) => /(?:factura|fact\.?|ticket|recibo)?\s*(?:[abcm]\s+)?\d{4,5}\s*-\s*\d{6,8}/i.exec(m.descripcion ?? '')?.[0].trim() ?? ''

/** Cómo se nombra un pago: «Camioneta», «Alquiler Toimil», «Vacuna antiaftosa 138 dosis». Sin números de factura ni cuotas. */
export function nombreMov(m: Pick<MovPlata, 'descripcion' | 'contraparte' | 'categoria' | 'tipo'>, largo = 38): string {
  let d = (m.descripcion ?? '').split(' · ')[0].replace(CUOTA, '')
  d = d.replace(/^\s*(?:factura|fact\.?|ticket|recibo)?\s*(?:[abcm]\s+)?\d{4,5}\s*-\s*\d{6,8}\s*[:,.-]?\s*/i, '')
    .replace(/,?\s*(?:factura|fact\.?|ticket|recibo)\s*(?:[abcm]\s+)?\d{4,5}\s*-\s*\d{6,8}/i, '')
    .replace(/\s*\(\$?[\d.,]+\)/g, '').replace(/,?\s*(?:deuda )?(?:a pagar|pendiente)\s*$/i, '').replace(/[\s.,;:]+$/, '').trim()
  d = d || m.contraparte?.trim() || m.categoria?.trim() || (m.tipo === 'gasto' ? 'Pago' : 'Cobro')
  return recorte(mayus(d), largo)
}
const conCuota = (m: MovPlata, largo = 24) => { const c = cuotaDe(m); const cola = c ? ` ${c.n}/${c.de}` : ''; return recorte(nombreMov(m, 60), largo - cola.length) + cola }
const esAlquiler = (m: Pick<MovPlata, 'categoria' | 'descripcion'>) => norm(m.categoria) === 'alquiler de campo' || /^alquiler\b/i.test(m.descripcion ?? '')
/** «el alquiler de Toimil» o «Gasoil». */
const loQueEs = (m: MovPlata) => esAlquiler(m) && m.campo ? `el alquiler de ${m.campo}` : `«${nombreMov(m)}»`

export type Grupo = { nombre: string; movs: MovPlata[]; total: number }
/** Las cuotas de lo mismo van en un renglón («Camioneta, 4 cuotas»); lo demás, uno por uno. De mayor a menor. */
export function agrupar(ms: MovPlata[]): Grupo[] {
  const g = new Map<string, MovPlata[]>()
  for (const m of ms) {
    const k = m.serie ? `s|${m.serie}|${norm(nombreMov(m))}` : cuotaDe(m) ? `c|${norm(nombreMov(m))}|${norm(m.contraparte)}|${claveCampo(m)}` : m.id
    g.set(k, [...(g.get(k) ?? []), m])
  }
  return [...g.values()].map((movs) => ({ nombre: nombreMov(movs[0]), movs, total: suma(movs) })).sort((a, b) => b.total - a.total || a.nombre.localeCompare(b.nombre))
}
const renglon = (g: Grupo) => `• ${g.nombre}${g.movs.length > 1 ? `, ${g.movs.length} cuotas` : ''}: ${pesos(g.total)}`

/** «hoy», «mañana», «el domingo» (los próximos 6 días) o «el 27/12»; con el año si no es este. */
export function cuandoEs(f: string, hoy: string): string {
  const n = diasEntre(hoy, f)
  if (n === 0) return 'hoy'
  if (n === 1) return 'mañana'
  if (n === -1) return 'ayer'
  if (n > 1 && n <= 6) return `el ${diaSemana(f)}`
  return `el ${ddmm(f)}${Math.abs(n) > 300 ? `/${f.slice(0, 4)}` : ''}`
}

export type CuentasAPagar = { vencidos: MovPlata[]; semana: MovPlata[]; despues: MovPlata[]; sinPrecio: MovPlata[] }
/** Lo pendiente, separado. `sinPrecio`: lo que ya venció o vence en 7 días y no tiene pesos (el alquiler en kilos). */
export function separar(ms: MovPlata[], tipo: 'gasto' | 'ingreso', hoy: string, campoId?: string | null): CuentasAPagar {
  const p = ms.filter((m) => m.estado === 'pendiente' && m.tipo === tipo && (!campoId || m.campo_id === campoId)).sort((a, b) => a.vence.localeCompare(b.vence) || b.monto - a.monto)
  const con = p.filter((m) => m.monto > 0), tope = sumarDias(hoy, 6)
  return { vencidos: con.filter((m) => m.vence < hoy), semana: con.filter((m) => m.vence >= hoy && m.vence <= tope), despues: con.filter((m) => m.vence > tope),
    sinPrecio: p.filter((m) => !(m.monto > 0) && m.vence <= tope) }
}
function lineaSinPrecio(ms: MovPlata[], hoy: string): string {
  if (!ms.length) return ''
  if (ms.length === 1) return `Falta sumar ${loQueEs(ms[0])}, que ${ms[0].vence < hoy ? 'venció' : 'vence'} ${cuandoEs(ms[0].vence, hoy)} y no tiene precio.`
  return `Falta sumar ${ms.length} pagos sin precio:\n${ms.slice(0, 4).map((m) => `• ${mayus(loQueEs(m).replace(/^el /, ''))}, ${m.vence < hoy ? 'venció' : 'vence'} ${cuandoEs(m.vence, hoy)}`).join('\n')}${ms.length > 4 ? `\n• Y ${ms.length - 4} más` : ''}`
}
const ref = (o: OpcionesPlata) => o.campo?.id ?? 'todos'

/** «¿Qué tengo que pagar?», de toda la cuenta o de un campo. */
export function textoPagar(ms: MovPlata[], o: OpcionesPlata): Mensaje {
  const c = separar(ms, 'gasto', o.hoy, o.campo?.id), en = o.campo && o.variosCampos ? o.campo.nombre : null
  const dups = (o.duplicados ?? []).filter((d) => d.movs[0].tipo === 'gasto' && (!o.campo || d.movs.some((m) => m.campo_id === o.campo!.id)))
  const alquiler = c.sinPrecio[0], b: string[] = [], botones: Boton[] = []
  const abiertos = c.vencidos.length + c.semana.length + c.despues.length
  if (!abiertos && !c.sinPrecio.length) return { texto: `✅ *No hay nada para pagar${en ? ` en ${en}` : ''}*\nSi te llega una boleta, mandame la foto y la anoto.`,
    ...(en ? { botones: [{ id: 'wac|pagar|todos', titulo: 'Ver los otros campos' }] } : {}) }
  const campos = [...new Set(c.vencidos.map(claveCampo))]
  if (c.vencidos.length) {
    const uno = c.vencidos.length === 1
    const t = `📅 *${en ? `En ${en} hay` : 'Tenés'} ${pesos(suma(c.vencidos))} vencidos*`
    if (!o.campo && o.variosCampos && campos.length > 1) {
      const filas = campos.map((k) => c.vencidos.filter((m) => claveCampo(m) === k)).map((x) => ({ campo: x[0].campo ?? 'Sin campo', total: suma(x) })).sort((a, z) => z.total - a.total)
      b.push(t, filas.slice(0, 8).map((f) => `• ${f.campo}: ${pesos(f.total)}`).join('\n') + (filas.length > 8 ? `\n• Y ${filas.length - 8} campos más: ${pesos(filas.slice(8).reduce((a, f) => a + f.total, 0))}` : ''))
    } else {
      const g = agrupar(c.vencidos), donde = !en && o.variosCampos && c.vencidos[0].campo ? ` de ${c.vencidos[0].campo}` : ''
      b.push(uno ? `${t}\nEs ${g[0].nombre}${donde}, que venció ${cuandoEs(c.vencidos[0].vence, o.hoy)}.` : `${t}\nSon ${c.vencidos.length} pagos${donde}. ${g.length > 3 ? 'Los más grandes:' : ''}`.trimEnd())
      if (!uno) b.push(g.slice(0, 3).map(renglon).join('\n'))
    }
  }
  if (c.semana.length) {
    const fechas = [...new Set(c.semana.map((m) => m.vence))], cuando = fechas.length === 1 ? cuandoEs(fechas[0], o.hoy) : 'en los próximos 7 días'
    const dup = dups.find((d) => d.tipo === 'misma' && d.movs.every((m) => c.semana.some((s) => s.id === m.id)))
    const nota = dup && dup.movs.length === c.semana.length ? `Son ${dup.movs.length} cargas de la misma factura. Puede sobrar una.`
      : agrupar(c.semana).slice(0, 3).map((g) => `${renglon(g)}${!en && !o.campo && o.variosCampos && g.movs[0].campo ? ` (${g.movs[0].campo})` : ''}`).join('\n') + (agrupar(c.semana).length > 3 ? `\n• Y ${agrupar(c.semana).length - 3} más` : '')
    b.push(`${c.vencidos.length ? '' : '📅 '}*${!c.vencidos.length && en ? `En ${en} vence${c.semana.length > 1 ? 'n' : ''}` : c.semana.length > 1 ? 'Vencen' : 'Vence'} ${cuando}: ${pesos(suma(c.semana))}*\n${nota}`)
  }
  if (c.despues.length) {
    const t = pesos(suma(c.despues)), prox = cuandoEs(c.despues[0].vence, o.hoy)
    b.push(c.vencidos.length || c.semana.length ? `Más adelante vencen ${t}.` : `📅 *${en ? `En ${en} no` : 'No'} hay nada vencido*\nLo próximo vence ${prox}: ${nombreMov(c.despues[0])}, ${pesos(c.despues[0].monto)}.${c.despues.length > 1 ? ` En total quedan ${t}.` : ''}`)
  }
  const falta = lineaSinPrecio(c.sinPrecio, o.hoy)
  if (falta) b.push(abiertos ? falta : `📅 *${mayus(falta.replace(/^Falta sumar /, '').replace(/, que .*$/s, ''))} está sin precio*\n${alquiler.vence < o.hoy ? 'Venció' : 'Vence'} ${cuandoEs(alquiler.vence, o.hoy)}. Son ${montoTexto(alquiler)}.`)
  const vistos = c.vencidos.length || c.semana.length + c.despues.length
  if (!o.campo && o.variosCampos && new Set([...c.vencidos, ...c.semana, ...c.despues].map(claveCampo)).size > 1) botones.push({ id: 'wac|pagar|elegir', titulo: 'Ver un campo' })
  else if (vistos > 1) botones.push({ id: `wac|pagos|${ref(o)}|0`, titulo: c.vencidos.length ? recorte(`Ver los ${c.vencidos.length} vencidos`, 20) : 'Ver todos' })
  if (o.puedeCargar && alquiler) botones.push({ id: `wac|alq|${alquiler.id}`, titulo: esAlquiler(alquiler) ? 'Poner el alquiler' : 'Poner el precio' })
  if (dups.length) botones.push({ id: `wac|dup|${dups[0].movs[0].id}`, titulo: dups[0].tipo === 'misma' ? 'Ver lo duplicado' : 'Ver si se repite' })
  if (o.puedeCargar && abiertos) botones.push({ id: `wac|pague|${ref(o)}|0`, titulo: 'Ya pagué uno' })
  // «Ya pagué uno» es lo que más se usa: si no entra, sale el del medio.
  const quedan = botones.length > 3 ? [...botones.slice(0, 2), botones.at(-1)!] : botones
  return { texto: b.join('\n\n'), ...(quedan.length ? { botones: quedan } : {}) }
}

/** Todos, uno por renglón: los vencidos o, si no hay, lo que viene. */
export function textoPagos(ms: MovPlata[], o: OpcionesPlata, desde = 0): Mensaje {
  const c = separar(ms, 'gasto', o.hoy, o.campo?.id), en = o.campo && o.variosCampos ? ` en ${o.campo.nombre}` : ''
  const xs = c.vencidos.length ? c.vencidos : [...c.semana, ...c.despues]
  if (!xs.length) return textoPagar(ms, o)
  const N = 12, vis = xs.slice(desde, desde + N), resto = xs.length - desde - vis.length
  const t = `📅 *${pesos(suma(xs))} ${c.vencidos.length ? 'vencidos' : 'por vencer'}${en}*`
  return { texto: `${t}\n\n${vis.map((m) => `• ${ddmm(m.vence)}, ${conCuota(m, 34)}: ${pesos(m.monto)}${!o.campo && o.variosCampos && m.campo ? ` (${m.campo})` : ''}`).join('\n')}${resto > 0 ? `\n\nQuedan ${resto} más.` : ''}`,
    botones: [...(resto > 0 ? [{ id: `wac|pagos|${ref(o)}|${desde + N}`, titulo: 'Ver más' }] : []), ...(o.puedeCargar ? [{ id: `wac|pague|${ref(o)}|0`, titulo: 'Ya pagué uno' }] : [])] }
}
/** «Ya pagué uno»: cada pago abierto, a un toque. De a 9 con «Ver más». */
export function listaPague(ms: MovPlata[], o: OpcionesPlata, desde = 0): Mensaje {
  const c = separar(ms, 'gasto', o.hoy, o.campo?.id)
  const xs = [...c.vencidos, ...c.sinPrecio, ...c.semana, ...c.despues].sort((a, b) => a.vence.localeCompare(b.vence))
  if (!xs.length) return { texto: '✅ No queda nada sin pagar.' }
  const corte = xs.length - desde > 10 ? 9 : 10, vis = xs.slice(desde, desde + corte)
  return { texto: '¿Cuál pagaste? Tocalo y lo marco con fecha de hoy.', lista: { boton: 'Elegir pago', filas: [
    ...vis.map((m) => ({ id: m.monto > 0 ? `wavence|ya|${m.id}` : `wac|alqsi|${m.id}`, titulo: conCuota(m),
      detalle: recorte(`${montoTexto(m)}, ${m.vence < o.hoy ? 'venció' : 'vence'} ${cuandoEs(m.vence, o.hoy)}${!o.campo && o.variosCampos && m.campo ? `, ${m.campo}` : ''}`, 72) })),
    ...(xs.length - desde > 10 ? [{ id: `wac|pague|${ref(o)}|${desde + corte}`, titulo: 'Ver más pagos', detalle: `Quedan ${xs.length - desde - corte}` }] : [])] } }
}

/** «¿Cuánto gasté este mes?»: lo pagado; lo que falta, aparte. Antes se sumaba todo como gastado. */
export function textoGasto(ms: MovPlata[], o: OpcionesPlata, detalle = false): Mensaje {
  const mes = o.hoy.slice(0, 7), g = ms.filter((m) => m.tipo === 'gasto' && (!o.campo || m.campo_id === o.campo.id))
  const pago = g.filter((m) => m.estado === 'liquidado' && (m.pagado ?? '').startsWith(mes)), falta = g.filter((m) => m.estado === 'pendiente' && m.fecha.startsWith(mes))
  const en = o.campo && o.variosCampos ? ` en ${o.campo.nombre}` : '', b: string[] = []
  b.push(pago.length ? `💵 *Pagaste ${pesos(suma(pago))} este mes${en}*` : `💵 *No hay pagos anotados este mes${en}*`)
  if (pago.length && detalle) {
    const x = [...pago].sort((a, z) => z.monto - a.monto)
    b.push(x.slice(0, 12).map((m) => `• ${nombreMov(m)}: ${pesos(m.monto)}${!o.campo && o.variosCampos && m.campo ? ` (${m.campo})` : ''}`).join('\n') + (x.length > 12 ? `\n• Y ${x.length - 12} más: ${pesos(suma(x.slice(12)))}` : ''))
  }
  const conMonto = falta.filter((m) => m.monto > 0), sin = falta.filter((m) => !(m.monto > 0) && m.vence <= o.hoy)
  if (conMonto.length) b.push(`Aparte, quedan ${pesos(suma(conMonto))} de este mes sin pagar.`)
  if (sin.length) b.push(lineaSinPrecio(sin, o.hoy).replace(/^Falta sumar/, 'No está sumado'))
  const botones: Boton[] = [...(pago.length > 0 && !detalle ? [{ id: `wac|gastado|${ref(o)}`, titulo: 'Ver lo pagado' }] : []),
    ...(conMonto.length ? [{ id: `wac|pagar|${ref(o)}`, titulo: 'Ver lo que falta' }] : [])]
  return { texto: b.join('\n\n'), ...(botones.length ? { botones } : {}) }
}

/** «¿Quién me debe?»: lo vencido con nombre primero. */
export function textoCobrar(ms: MovPlata[], o: OpcionesPlata, todo = false): Mensaje {
  const c = separar(ms, 'ingreso', o.hoy, o.campo?.id), futuro = [...c.semana, ...c.despues], xs = [...c.vencidos, ...futuro]
  const en = o.campo && o.variosCampos ? ` en ${o.campo.nombre}` : ''
  if (!xs.length && !c.sinPrecio.length) return { texto: `✅ *No hay cobros pendientes${en}*` }
  const quien = (m: MovPlata) => m.contraparte?.trim() || nombreMov(m)
  const que = (m: MovPlata) => [m.contraparte?.trim() ? nombreMov(m) : '', !o.campo && o.variosCampos ? m.campo ?? '' : ''].filter(Boolean).join(', ')
  const linea = (m: MovPlata) => `${quien(m)}: ${pesos(m.monto)}, ${m.vence < o.hoy ? 'venció' : 'vence'} ${cuandoEs(m.vence, o.hoy)}${que(m) ? ` (${que(m)})` : ''}`
  const b = [`💵 *Te deben ${pesos(suma(xs))}${en}*`]
  if (todo) b.push(xs.slice(0, 12).map((m) => `• ${linea(m)}`).join('\n') + (xs.length > 12 ? `\n• Y ${xs.length - 12} más` : ''))
  else {
    const v = c.vencidos
    if (v.length === 1) b.push(`⚠️ ${quien(v[0])} tenía que pagarte ${cuandoEs(v[0].vence, o.hoy)}: ${pesos(v[0].monto)}${que(v[0]) ? ` (${que(v[0])})` : ''}.`)
    else if (v.length) b.push(`⚠️ *Ya vencieron ${pesos(suma(v))}*\n${v.slice(0, 4).map((m) => `• ${linea(m)}`).join('\n')}${v.length > 4 ? `\n• Y ${v.length - 4} más` : ''}`)
    if (futuro.length) b.push(v.length ? 'El resto todavía no venció.' : `Todavía no venció nada. Lo próximo: ${linea(futuro[0])}.`)
  }
  const primero = c.vencidos[0] ?? futuro[0], botones: Boton[] = []
  if (o.puedeCargar && primero) botones.push(xs.length === 1 || c.vencidos.length === 1
    ? { id: `wavence|ya|${primero.id}`, titulo: [...`Ya me pagó ${quien(primero)}`].length <= 20 ? `Ya me pagó ${quien(primero)}` : 'Ya me pagó' } : { id: `wac|cobre|${ref(o)}`, titulo: 'Ya me pagaron uno' })
  if (!todo && xs.length > 1) botones.push({ id: `wac|cobrar|${ref(o)}|todo`, titulo: 'Ver todo' })
  return { texto: b.join('\n\n'), ...(botones.length ? { botones } : {}) }
}
export function listaCobre(ms: MovPlata[], o: OpcionesPlata): Mensaje {
  const c = separar(ms, 'ingreso', o.hoy, o.campo?.id), xs = [...c.vencidos, ...c.semana, ...c.despues].slice(0, 10)
  return xs.length ? { texto: '¿Quién te pagó? Tocalo y lo marco cobrado con fecha de hoy.', lista: { boton: 'Elegir cobro', filas: xs.map((m) => ({ id: `wavence|ya|${m.id}`,
    titulo: recorte(m.contraparte?.trim() || nombreMov(m), 24), detalle: recorte(`${pesos(m.monto)}, ${m.vence < o.hoy ? 'venció' : 'vence'} ${cuandoEs(m.vence, o.hoy)}`, 72) })) } } : { texto: '✅ No queda nada por cobrar.' }
}

// ── Pagos cargados dos veces ────────────────────────────────────────────────────────────────────────────────────
export type Duplicado = { tipo: 'misma' | 'parecido'; movs: MovPlata[]; pagada: MovPlata | null }
/** La marca de «son distintas»: los ids cortos, ordenados. */
export const claveDup = (ids: string[]) => ids.map((x) => x.slice(0, 8)).sort().join('.')
/**
 * `misma`: el mismo número de factura y el mismo monto. `parecido`: mismo monto, campo y categoría en 7 días, sin
 * facturas distintas. Las cuotas de una serie nunca cuentan, aunque tengan el mismo monto. Nunca se saca nada solo.
 */
export function duplicados(ms: MovPlata[], distintas: Set<string> = new Set()): Duplicado[] {
  const xs = ms.filter((m) => m.monto > 0 && !m.serie && !cuotaDe(m)), salida: Duplicado[] = [], usados = new Set<string>()
  const cerrar = (tipo: Duplicado['tipo'], g: MovPlata[]) => {
    const pend = g.filter((m) => m.estado === 'pendiente'), pagada = g.find((m) => m.estado === 'liquidado') ?? null
    if (!pend.length || g.length < 2 || distintas.has(claveDup(g.map((m) => m.id)))) return
    g.forEach((m) => usados.add(m.id))
    // La que se conserva va primera: la pagada; si no, la que tiene más detalle.
    salida.push({ tipo, pagada, movs: [...g].sort((a, b) => Number(b.estado === 'liquidado') - Number(a.estado === 'liquidado') || (b.descripcion ?? '').length - (a.descripcion ?? '').length || a.id.localeCompare(b.id)) })
  }
  const porFactura = new Map<string, MovPlata[]>()
  for (const m of xs) { const f = facturaDe(m); if (f) { const k = `${m.tipo}|${f}|${m.monto.toFixed(2)}`; porFactura.set(k, [...(porFactura.get(k) ?? []), m]) } }
  for (const g of porFactura.values()) {
    const quien = new Set(g.map((m) => norm(m.contraparte)).filter(Boolean))
    if (quien.size <= 1) cerrar('misma', g)
  }
  const porMonto = new Map<string, MovPlata[]>()
  for (const m of xs) if (!usados.has(m.id) && m.estado === 'pendiente') { const k = `${m.tipo}|${m.monto.toFixed(2)}|${claveCampo(m)}|${norm(m.categoria)}`; porMonto.set(k, [...(porMonto.get(k) ?? []), m]) }
  for (const g of porMonto.values()) {
    const orden = [...g].sort((a, b) => a.fecha.localeCompare(b.fecha)), cerca = orden.filter((m) => diasEntre(orden[0].fecha, m.fecha) <= 7)
    const quien = new Set(cerca.map((m) => norm(m.contraparte)).filter(Boolean)), facturas = cerca.map(facturaDe).filter(Boolean)
    if (cerca.length > 1 && quien.size <= 1 && new Set(facturas).size === facturas.length && facturas.length < 2) cerrar('parecido', cerca)
  }
  return salida.sort((a, b) => Number(b.tipo === 'misma') - Number(a.tipo === 'misma') || b.movs[0].monto - a.movs[0].monto)
}
export function textoDuplicado(d: Duplicado, o: OpcionesPlata): Mensaje {
  const [queda, ...resto] = d.movs, sacar = resto.filter((m) => m.estado === 'pendiente').slice(0, 4), n = d.movs.length
  const distintas: Boton = { id: `wac|distintas|${claveDup(d.movs.map((m) => m.id))}`, titulo: 'Son distintas' }
  const quitar = (k: number, titulo: string): Boton => ({ id: `wac|sacar|${queda.id}|${sacar.slice(0, k).map((m) => m.id).join(',')}`, titulo })
  const donde = o.variosCampos && queda.campo ? ` en ${queda.campo}` : ''
  if (d.pagada) return { texto: `*${d.tipo === 'misma' ? 'Esta factura' : 'Esto'} ya figura pagad${d.tipo === 'misma' ? 'a' : 'o'}*\n\n${nombreMov(queda)}${donde}, ${pesos(queda.monto)}.\nSe pagó ${cuandoEs(d.pagada.pagado ?? d.pagada.vence, o.hoy)} y quedó otra igual sin pagar.${o.puedeCargar ? ' ¿Saco la que está sin pagar?' : ''}`,
    ...(o.puedeCargar ? { botones: [quitar(sacar.length, 'Sí, sacarla'), distintas] } : {}) }
  if (d.tipo === 'misma') return { texto: `*Es la misma factura, cargada ${n === 2 ? 'dos' : n} veces*\n\n${[queda.contraparte, nombreMov(queda)].filter(Boolean).join(', ')}\n${mayus(facturaTexto(queda))}\n${pesos(queda.monto)}, ${queda.vence < o.hoy ? 'venció' : 'vence'} ${cuandoEs(queda.vence, o.hoy)}${o.puedeCargar ? '\n\nDejo la que tiene más detalle.' : ''}`,
    ...(o.puedeCargar ? { botones: [quitar(sacar.length, n === 2 ? 'Sacar la otra' : 'Dejar una sola'), distintas] } : {}) }
  const fechas = [...d.movs].sort((a, b) => a.fecha.localeCompare(b.fecha)).map((m) => ddmm(m.fecha))
  return { texto: `*¿Son ${n} pagos distintos?*\n\nHay ${n} cargas de ${pesos(queda.monto)} sin pagar${donde}: ${nombreMov(queda)}, del ${listaY(fechas)}.`,
    ...(o.puedeCargar ? { botones: [{ ...distintas, titulo: `Sí, fueron ${n}` }, quitar(sacar.length, 'Fue uno solo'), ...(n === 3 ? [quitar(1, 'Fueron 2')] : [])] } : {}) }
}

// ── El alquiler sin precio y lo que se pagó sin decir cuál ──────────────────────────────────────────────────────
export function textoSinPrecio(m: MovPlata, hoy: string): Mensaje {
  return { texto: `📅 *${mayus(loQueEs(m).replace(/[«»]/g, ''))} ${m.vence < hoy ? 'venció' : 'vence'} ${cuandoEs(m.vence, hoy)}*\nSon ${montoTexto(m)}. ¿Ya lo pagaste?`,
    botones: [{ id: `wac|alqsi|${m.id}`, titulo: 'Sí, ya lo pagué' }, { id: `wac|alqno|${m.id}`, titulo: 'Todavía no' }] }
}
export const preguntaMonto = (m: MovPlata) => `💵 *¿Cuánto pagaste por ${loQueEs(m)}?*\nEscribime el monto o mandame la foto de la factura.`

const VACIAS = new Set(['el', 'la', 'los', 'las', 'un', 'una', 'de', 'del', 'al', 'en', 'lo', 'mi', 'y', 'a', 'que', 'pago', 'cuota', 'cuotas', 'factura', 'ayer', 'hoy'])
/** «pagué la camioneta», sin monto: qué se nombró. null si dijo un monto o no es eso (lo sigue el modelo). */
export function leerPagoSinMonto(texto: string): string[] | null {
  const t = norm(texto).replace(/[¿?¡!.,;:]/g, ' ').replace(/\s+/g, ' ').trim()
  const x = /^(?:ya )?(?:pague|pagamos|pagaron|se pago|abone)(?: ya)? (.+)$/.exec(t)
  if (!x || /\d|\b(?:mil|lucas|palos?|millon|millones|usd|dolares)\b/.test(x[1])) return null
  const ps = x[1].split(' ').filter((p) => !VACIAS.has(p))
  return ps.length && ps.length <= 4 ? ps : null
}
/** Lo pendiente que coincide con todas las palabras dichas; null si no es una sola cosa. */
export function pagoNombrado(ms: MovPlata[], palabras: string[], hoy: string): Mensaje | null {
  const raiz = (p: string) => p.replace(/(?:es|s)$/, '')
  const pend = ms.filter((m) => m.estado === 'pendiente' && m.tipo === 'gasto')
  const si = pend.filter((m) => { const d = norm([m.descripcion, m.contraparte, m.categoria, m.campo].filter(Boolean).join(' ')); return palabras.every((p) => d.includes(raiz(p))) })
  const g = agrupar(si.filter((m) => m.monto > 0 || m.vence <= sumarDias(hoy, 30)))
  if (g.length !== 1) return null
  const xs = [...g[0].movs].sort((a, b) => a.vence.localeCompare(b.vence)), p = xs[0]
  if (!(p.monto > 0)) return { texto: preguntaMonto(p), botones: [] }
  if (xs.length === 1) return { texto: `💵 *${nombreMov(p)}: ${pesos(p.monto)}*\n${p.vence < hoy ? 'Venció' : 'Vence'} ${cuandoEs(p.vence, hoy)}. ¿Es este?`, botones: [{ id: `wavence|ya|${p.id}`, titulo: 'Sí, ya lo pagué' }, { id: 'wac|pague|todos|0', titulo: 'Es otro pago' }] }
  const iguales = xs.every((m) => m.monto === p.monto), meses = [...new Set(xs.map((m) => nombreMes(m.vence)))]
  const una = meses.length === xs.length ? `La de ${nombreMes(p.vence)}` : `La del ${ddmm(p.vence)}`
  return { texto: `🧾 *${nombreMov(p)}: hay ${xs.length} cuotas ${iguales ? `de ${pesos(p.monto)} ` : ''}sin pagar*\n${xs.every((m) => m.vence < hoy) ? 'Vencieron' : 'Son las'} ${meses.length === xs.length ? `${xs.every((m) => m.vence < hoy) ? 'en' : 'de'} ${listaY(meses)}` : `${xs.every((m) => m.vence < hoy) ? 'el' : 'del'} ${listaY(xs.map((m) => ddmm(m.vence)))}`}.\n\n¿Cuál pagaste?`,
    botones: [{ id: `wavence|ya|${p.id}`, titulo: una }, ...(xs.length <= 5 ? [{ id: `wac|varios|${xs.map((m) => m.id).join(',')}`, titulo: `Las ${xs.length}` }] : []), { id: `wac|cuotas|${p.id}`, titulo: 'Elegir otra' }] }
}
export const listaCuotas = (xs: MovPlata[], hoy: string): Mensaje => ({ texto: '¿Cuál pagaste? Tocala y la marco con fecha de hoy.', lista: { boton: 'Elegir cuota',
  filas: xs.slice(0, 10).map((m) => ({ id: `wavence|ya|${m.id}`, titulo: conCuota(m), detalle: `${pesos(m.monto)}, ${m.vence < hoy ? 'venció' : 'vence'} ${cuandoEs(m.vence, hoy)}` })) } })

/** «900 lucas», «$912.000», «fueron 900 mil», «1,2 palos»: el mensaje es sólo un monto. null si dice algo más. */
export function soloMonto(texto: string): number | null {
  const t = norm(texto).replace(/[¿?¡!]/g, '').replace(/[.,;]+$/, '').trim()
  const x = /^(?:(?:fue|fueron|eran|son|pague|pagamos|serian|unos|unas) )*\$? ?(\d{1,3}(?:\.\d{3})+(?:,\d{1,2})?|\d+(?:[.,]\d{1,2})?) ?(mil|k|lucas|luca|palos?|m|millon|millones)?(?: (?:de )?pesos)?$/.exec(t)
  if (!x) return null
  const n = Number(/^\d{1,3}(\.\d{3})+/.test(x[1]) ? x[1].replace(/\./g, '').replace(',', '.') : x[1].replace(',', '.')) * (!x[2] ? 1 : /^(mil|k|lucas?)$/.test(x[2]) ? 1e3 : 1e6)
  return Number.isFinite(n) && n > 0 && n <= 1e12 ? Math.round(n * 100) / 100 : null
}
