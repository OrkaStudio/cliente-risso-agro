// «¿Qué hay de nuevo?» y «¿cómo está el 9B?» (ronda 9, 22/12). La misma regla que la app (para-atender-api.ts): vale la
// última observación de cada potrero, lo que se marcó «resuelto» no aparece y la urgencia mira cuántos animales hay. Lo
// que tiene más de 30 días no cuenta. Si pasaron días no se afirma que siga: se pregunta. Módulo puro.
import { diasEntre } from './texto.ts'
import { cuandoEs, listaY, recorte } from './consulta-plata.ts'
import { pluralAnimal } from './consulta-hacienda.ts'
import { faltantesDelConteo, urgenciaDeNovedad } from './senales.ts'
import type { Boton, Mensaje } from './tipos.ts'

export type TipoSenal = 'agua' | 'pasto' | 'electrico' | 'cultivo' | 'conteo' | 'tratamiento' | 'novedad'
export type Observacion = {
  id: string; potrero_id: string; potrero: string; campo_id: string; campo: string; fecha: string
  agua: string | null; pasto: string | null; electrico: string | null; cultivo: string | null; en_tratamiento: boolean; conteo: number | null; novedad: string | null
  /** Cuántos había al contar y de qué categoría (null: todos). */
  conteo_de: number | null; conteo_categoria: string | null
  /** null: la persona no ve Hacienda. */
  cabezas: number | null
  marcas: { tipo: TipoSenal; estado: 'resuelto' | 'sigue'; fecha: string; quien: string | null }[]
}
export type Senal = { tipos: TipoSenal[]; texto: string; urgencia: number; sigue: string | null }
export type AvisoPotrero = { obs: Observacion; senales: Senal[]; urgencia: number; hace: number }
export type OpcionesAvisos = { hoy: string; variosCampos: boolean; puedeCargar: boolean; puedeTarea: boolean }

const VIGENTE = 30, SIN_ANIMALES = 10
const DE_AGUA = /agua|bebedero|tanque|bomba/i, DE_ELECTRICO = /el[eé]ctric|boyero/i
const minus = (s: string) => /^[A-ZÁÉÍÓÚÑ][a-záéíóúñ]/.test(s) ? s.charAt(0).toLowerCase() + s.slice(1) : s
const mayus = (s: string) => s.charAt(0).toUpperCase() + s.slice(1)

/** Los avisos abiertos de una observación, el más urgente primero. */
export function senalesDe(o: Observacion, hoy: string): Senal[] {
  const hace = diasEntre(o.fecha, hoy)
  if (hace > VIGENTE || hace < 0) return []
  const marca = (t: TipoSenal) => o.marcas.filter((m) => m.tipo === t).at(-1)
  const partes = (o.novedad ?? '').split(' · ').map((x) => x.trim()).filter(Boolean)
  const xs: Senal[] = [], vacio = o.cabezas === 0
  const sumar = (tipo: TipoSenal, texto: string, urgencia: number, deRodeo: boolean) => {
    const m = marca(tipo)
    if (m?.estado !== 'resuelto') xs.push({ tipos: [tipo], texto, urgencia: urgencia + (vacio && deRodeo ? SIN_ANIMALES : 0), sigue: m?.estado === 'sigue' ? m.fecha : null })
  }
  const dicho = (r: RegExp) => partes.find((x) => r.test(x) && x.length <= 60)
  if (o.agua === 'seca') sumar('agua', minus(dicho(DE_AGUA) ?? 'sin agua'), 1, true)
  else if (o.agua === 'baja') sumar('agua', minus(dicho(DE_AGUA) ?? 'agua baja'), 4, true)
  if (o.electrico === 'cortado') sumar('electrico', minus(dicho(DE_ELECTRICO) ?? 'eléctrico cortado'), 1, false)
  if (o.pasto === 'pelado') sumar('pasto', 'sin pasto', 3, true)
  else if (o.pasto === 'escaso') sumar('pasto', 'pasto justo', 5, true)
  if (o.en_tratamiento) sumar('tratamiento', 'animales en tratamiento', 5, true)
  if (o.cultivo === 'mal') sumar('cultivo', 'cultivo en problemas', 6, false)
  else if (o.cultivo === 'regular') sumar('cultivo', 'cultivo regular', 7, false)
  const falta = faltantesDelConteo({ ...o, hace })
  if (falta) sumar('conteo', `faltan ${falta.faltan}, se contaron ${o.conteo} de ${falta.de}${o.conteo_categoria ? ` ${pluralAnimal(o.conteo_categoria, falta.de)}` : ''}`, 2, true)
  // La nota que sólo repite el agua o el eléctrico es el mismo aviso: se cierra junto.
  const nota = marca('novedad'), n = urgenciaDeNovedad(partes.join(' · '), o)
  if (partes.length && nota?.estado !== 'resuelto') {
    if (n.texto) {
      const t = n.texto.split(' · ').map(minus).join('; ')
      // Un animal caído o que abortó no espera porque el potrero figure vacío: alguien lo vio ahí (30/12).
      xs.push({ tipos: ['novedad'], texto: recorte(minus(t), 90), urgencia: n.urgencia + (vacio && n.urgencia < 9 && !n.deAnimales ? SIN_ANIMALES : 0), sigue: nota?.estado === 'sigue' ? nota.fecha : null })
    } else xs.filter((s) => s.tipos[0] === 'agua' || s.tipos[0] === 'electrico').forEach((s) => s.tipos.push('novedad'))
  }
  return xs.sort((a, b) => a.urgencia - b.urgencia)
}
/** Un aviso por potrero (es un solo viaje), ordenados: urgencia, más animales, más días. `obs`: la última de cada potrero. */
export function avisosAbiertos(obs: Observacion[], hoy: string): AvisoPotrero[] {
  return obs.map((o) => ({ obs: o, senales: senalesDe(o, hoy), hace: diasEntre(o.fecha, hoy) })).filter((a) => a.senales.length)
    .map((a) => ({ ...a, urgencia: a.senales[0].urgencia }))
    .sort((a, b) => a.urgencia - b.urgencia || (b.obs.cabezas ?? 0) - (a.obs.cabezas ?? 0) || b.hace - a.hace || a.obs.potrero.localeCompare(b.obs.potrero))
}
const animales = (n: number | null) => n == null ? '' : n === 0 ? 'sin animales' : n === 1 ? '1 animal' : `${n.toLocaleString('es-AR')} animales`
const lugar = (o: Pick<Observacion, 'potrero' | 'campo'>, varios: boolean) => `${o.potrero}${varios ? ` de ${o.campo}` : ''}`
export const haceTexto = (n: number) => n <= 0 ? 'hoy' : n === 1 ? 'ayer' : `hace ${n} días`
const queDicen = (a: AvisoPotrero) => a.senales.map((s) => s.texto).join('; ')
const mapa = (campoId: string, potreroId: string, nombre: string): Boton => ({ id: `wamapa|${campoId}|${potreroId}`, titulo: recorte(`Mapa del ${nombre}`, 20) })

/** Los tres cierres de un aviso: se arregló, sigue igual o tarea. A quien sólo mira, ninguno. */
export function botonesAviso(a: AvisoPotrero, o: OpcionesAvisos): Boton[] {
  if (!o.puedeCargar) return [mapa(a.obs.campo_id, a.obs.potrero_id, a.obs.potrero)]
  const seco = a.obs.agua === 'seca' && a.senales[0].tipos.includes('agua')
  return [{ id: `wac|listo|${a.obs.id}`, titulo: seco && a.senales.length === 1 ? 'Ya tiene agua' : 'Ya se arregló' }, { id: `wac|sigue|${a.obs.id}`, titulo: 'Sigue igual' },
    o.puedeTarea ? { id: `wac|tarea|${a.obs.id}`, titulo: 'Hacer una tarea' } : mapa(a.obs.campo_id, a.obs.potrero_id, a.obs.potrero)]
}
/** «¿Qué hay de nuevo?»: lo primero, lo que sigue y la salida para cerrarlo. */
export function textoNovedades(as: AvisoPotrero[], o: OpcionesAvisos, ultima: { campo: string; fecha: string } | null, campo?: string | null): Mensaje {
  const en = campo && o.variosCampos ? ` en ${campo}` : '', varios = o.variosCampos && !campo
  if (!as.length) return { texto: `✅ *No quedó ningún aviso abierto${en}*\n${ultima ? `La última recorrida fue${varios ? ` en ${ultima.campo},` : ''} ${cuandoRecorrida(ultima.fecha, o.hoy)}.` : 'Todavía no hay recorridas anotadas.'}`,
    botones: [...(o.puedeCargar ? [{ id: 'waop|Quiero avisar algo del campo', titulo: 'Avisar algo' }] : []), { id: 'wac|lluvia|viene', titulo: '¿Va a llover?' }] }
  const [p, ...resto] = as, n = p.obs.cabezas
  const primero = `⚠️ *Lo primero: el ${lugar(p.obs, o.variosCampos)}*\n${mayus(queDicen(p))}. Se anotó ${haceTexto(p.hace)}${n == null ? '' : n ? ` y hay ${animales(n)}` : ' y no tiene animales'}.`
  if (!resto.length) return { texto: `${primero}${o.puedeCargar ? '\n\n¿Cómo quedó?' : ''}`, botones: botonesAviso(p, o) }
  const conAnimales = resto.filter((a) => a.obs.cabezas !== 0), vis = (conAnimales.length ? conAnimales : resto).slice(0, 3), quedan = resto.filter((a) => !vis.includes(a))
  const vacios = quedan.filter((a) => a.obs.cabezas === 0).length
  return { texto: [primero, `*También se anotó*\n${vis.map((a) => `• ${lugar(a.obs, varios)}: ${recorte(queDicen(a), 60)}${a.obs.cabezas ? `, ${animales(a.obs.cabezas)}` : ''}`).join('\n')}`,
    [quedan.length ? `Hay ${quedan.length} ${quedan.length === 1 ? 'aviso' : 'avisos'} más${vacios === quedan.length ? `, en ${vacios === 1 ? 'un potrero' : 'potreros'} sin animales` : vacios ? `, ${vacios} en potreros sin animales` : ''}.` : '', o.puedeCargar ? '¿Algo ya se arregló?' : ''].filter(Boolean).join(' ')].filter(Boolean).join('\n\n'),
    botones: [...(o.puedeCargar ? [{ id: 'wac|marcar|0', titulo: 'Marcar lo arreglado' }] : []), { id: 'wac|avisos|0', titulo: 'Ver todos los avisos' }] }
}
const cuandoRecorrida = (f: string, hoy: string) => { const n = diasEntre(f, hoy); return n < 2 ? haceTexto(n) : n < 7 ? cuandoSemana(f) : `el ${f.slice(8, 10)}/${f.slice(5, 7)}` }
const cuandoSemana = (f: string) => `el ${['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado'][new Date(f + 'T12:00:00Z').getUTCDay()]}`
/** Todos, por campo. */
export function textoTodosLosAvisos(as: AvisoPotrero[], o: OpcionesAvisos, desde = 0): Mensaje {
  if (!as.length) return textoNovedades(as, o, null)
  const N = 12, vis = as.slice(desde, desde + N), resto = as.length - desde - vis.length, campos = [...new Set(vis.map((a) => a.obs.campo))]
  const linea = (a: AvisoPotrero) => `• ${a.obs.potrero}: ${recorte(queDicen(a), 70)}, ${haceTexto(a.hace)}${a.obs.cabezas == null ? '' : ` (${animales(a.obs.cabezas)})`}`
  return { texto: `⚠️ *${as.length === 1 ? 'Hay 1 aviso' : `Hay ${as.length} avisos`} sin cerrar*\n\n${campos.map((c) => `${o.variosCampos ? `*${c}*\n` : ''}${vis.filter((a) => a.obs.campo === c).map(linea).join('\n')}`).join('\n\n')}${resto > 0 ? `\n\nQuedan ${resto} más.` : ''}`,
    botones: [...(resto > 0 ? [{ id: `wac|avisos|${desde + N}`, titulo: 'Ver más' }] : []), ...(o.puedeCargar ? [{ id: 'wac|marcar|0', titulo: 'Marcar lo arreglado' }] : [])] }
}
export function listaMarcar(as: AvisoPotrero[], o: OpcionesAvisos, desde = 0): Mensaje {
  if (!as.length) return { texto: '✅ No quedó ningún aviso abierto.' }
  const mas = as.length - desde > 10, vis = as.slice(desde, desde + (mas ? 9 : 10))
  return { texto: '¿Cuál se arregló? Tocalo y lo cierro. También se cierra en la app.', lista: { boton: 'Elegir potrero', filas: [
    ...vis.map((a) => ({ id: `wac|listo|${a.obs.id}`, titulo: recorte(lugar(a.obs, o.variosCampos), 24), detalle: recorte(mayus(queDicen(a)), 72) })),
    ...(mas ? [{ id: `wac|marcar|${desde + 9}`, titulo: 'Ver más avisos', detalle: `Quedan ${as.length - desde - 9}` }] : [])] } }
}

export type FichaPotrero = { id: string; nombre: string; campo_id: string; campo: string; estado: string | null; cultivo: string | null; descanso: string | null
  /** null: no ve Hacienda. */
  categorias: { categoria: string; n: number }[] | null; obs: Observacion | null }
/** «¿Cómo está el 9B?», «¿qué hay en el 1C?»: animales, cómo está el potrero y el aviso abierto con sus salidas. */
export function textoPotrero(f: FichaPotrero, o: OpcionesAvisos, plural: (c: string, n: number) => string): Mensaje {
  const n = f.categorias?.reduce((a, c) => a + c.n, 0) ?? null, l = lugar({ potrero: f.nombre, campo: f.campo }, o.variosCampos)
  const cab = n == null ? `📍 *${l}*` : n ? `📍 *${l}: ${animales(n)}*` : `📍 *El ${l} no tiene animales*`
  const lineas = [n ? mayus(listaY([...f.categorias!].sort((a, b) => b.n - a.n).map((c) => `${c.n} ${plural(c.categoria, c.n)}`))) + '.' : '',
    f.estado === 'descanso' ? `Está en descanso${f.descanso ? ` desde ${cuandoEs(f.descanso, o.hoy)}` : ''}.` : f.estado && f.estado !== 'ganadero' ? `Está en ${({ preparacion: 'preparación' } as Record<string, string>)[f.estado] ?? f.estado}${f.cultivo ? `: ${f.cultivo}` : ''}.` : ''].filter(Boolean)
  const senales = f.obs ? senalesDe(f.obs, o.hoy) : [], hace = f.obs ? diasEntre(f.obs.fecha, o.hoy) : 0
  const bloques = [[cab, ...lineas].join('\n')]
  const a = f.obs && senales.length ? { obs: f.obs, senales, urgencia: senales[0].urgencia, hace } : null
  if (a) {
    const sigue = senales.map((s) => s.sigue).filter(Boolean).sort().at(-1)
    bloques.push(`${mayus(haceTexto(hace))} se anotó: ${queDicen(a)}.${sigue ? ` ${mayus(cuandoEs(sigue, o.hoy))} seguía igual.` : ''}${n === 0 ? ' Conviene revisarlo antes de meter hacienda.' : ''}${o.puedeCargar ? ' ¿Cómo quedó?' : ''}`)
    return { texto: bloques.join('\n\n'), botones: botonesAviso(a, o) }
  }
  const cerrado = f.obs?.marcas.filter((m) => m.estado === 'resuelto').at(-1)
  if (cerrado && f.obs && hace <= VIGENTE) bloques.push(`✅ ${cerrado.quien ? `${cerrado.quien} lo marcó` : 'Se marcó'} arreglado ${cuandoEs(cerrado.fecha, o.hoy)}. No hay otros avisos.`)
  else if (f.obs) bloques.push(`Sin avisos. La última recorrida fue ${cuandoRecorrida(f.obs.fecha, o.hoy)}.`)
  return { texto: bloques.join('\n\n'), botones: [mapa(f.campo_id, f.id, f.nombre)] }
}
