import type { ElementoMapa, MapaCampo } from './mapa.ts'
import { hectareasDe, textoHa } from './mapa.ts'
type Pt = [number, number]
const xml = (s: string) => [...s].filter(c => { const n = c.codePointAt(0)!; return n >= 32 || n === 9 || n === 10 || n === 13 }).join('').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&apos;')
export function poligonoMapa(value: unknown): Pt[] | null {
  if (!Array.isArray(value) || value.length < 3 || value.length > 2000) return null
  if (value.some(p => !Array.isArray(p) || p.length !== 2 || !p.every(Number.isFinite) || Math.abs(p[0]) > 85 || Math.abs(p[1]) > 180)) return null
  const pts = value as Pt[]
  const base = pts[0]
  const area = pts.reduce((a, p, i) => { const q = pts[(i + 1) % pts.length]; return a + (p[0] - base[0]) * (q[1] - base[1]) - (q[0] - base[0]) * (p[1] - base[1]) }, 0)
  return Math.abs(area) > 1e-12 ? pts : null
}
/** Las partes separadas del campo (`campo.otras_partes`): sólo los polígonos válidos; el resto se ignora. */
export function otrasPartesMapa(value: unknown): Pt[][] {
  if (!Array.isArray(value)) return []
  return value.slice(0, 50).map(poligonoMapa).filter((p): p is Pt[] => p !== null)
}
function inside(p: Pt, polygon: Pt[]): boolean {
  let yes = false
  for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i++) {
    const a = polygon[i], b = polygon[j]
    if ((a[1] > p[1]) !== (b[1] > p[1]) && p[0] < (b[0] - a[0]) * (p[1] - a[1]) / (b[1] - a[1]) + a[0]) yes = !yes
  }
  return yes
}
function interior(poly: Pt[]): Pt {
  const xs = poly.map(p => p[0]), ys = poly.map(p => p[1])
  const left = Math.min(...xs), top = Math.min(...ys), width = Math.max(...xs) - left, height = Math.max(...ys) - top
  let best: Pt = poly[0], distance = -1
  for (let x = 0; x < 12; x++) for (let y = 0; y < 12; y++) {
    const p: Pt = [left + width * (x + .5) / 12, top + height * (y + .5) / 12]
    if (!inside(p, poly)) continue
    let nearest = Infinity
    for (let i = 0; i < poly.length; i++) {
      const a = poly[i], b = poly[(i + 1) % poly.length], dx = b[0] - a[0], dy = b[1] - a[1]
      const t = Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / (dx * dx + dy * dy || 1)))
      nearest = Math.min(nearest, Math.hypot(p[0] - a[0] - t * dx, p[1] - a[1] - t * dy))
    }
    if (nearest > distance) { distance = nearest; best = p }
  }
  return best
}
// Glifos en una caja de ±12, dibujados en el color del ícono.
const GLIFO: Record<ElementoMapa['tipo'], string> = {
  molino: '<path d="M0 0L-3.5-12h7ZM0 0L12-3.5v7ZM0 0L3.5 12h-7ZM0 0L-12 3.5v-7Z"/><circle r="2.5"/>',
  tanque: '<circle r="9.5" fill="none" stroke-width="3.2"/><circle r="3.6"/>',
  bebedero: '<rect x="-11.5" y="-5.5" width="23" height="11" rx="2.5" fill="none" stroke-width="3.2"/><path d="M-7 1h14" stroke-width="2.6"/>',
  energizador: '<rect x="-11.5" y="-11.5" width="23" height="23" rx="4" fill="none" stroke-width="2.8"/><path d="M1.8-8.5L-5.2 1.6h4.6l-2.1 7.4 7.3-10.4h-4.6z"/>',
  tranquera: '<path d="M-11-8v16M11-8v16M-11-5h22M-11 0h22M-11 5h22M-11 5L11-5" fill="none" stroke-width="2.4"/>',
  electrico: '<path d="M2.5-12.5L-7.5 2h6.5l-3 10.5 10.5-15h-6.5z"/>',
}
const TIPO: Record<ElementoMapa['tipo'], string> = { molino: 'Molino', tanque: 'Tanque', bebedero: 'Bebedero', energizador: 'Energizador', tranquera: 'Tranquera', electrico: 'Eléctrico' }
/** El potrero ya se lee en la imagen: el cartel lleva el tipo y, si hace falta, el apodo. */
const etiqueta = (e: ElementoMapa) => e.apodo ? `${TIPO[e.tipo]} ${e.apodo}` : TIPO[e.tipo]
type Caja = { x: number; y: number; w: number; h: number }
/** Puntos y líneas de infraestructura. Las fallas se marcan en rojo con su texto al lado: sin referencias numeradas. */
function capaInfraestructura(lista: ElementoMapa[], point: (p: Pt) => Pt, acercado: boolean, limites: Caja) {
  const lineas: string[] = [], sanos: string[] = [], destacados: string[] = [], cajas: Caja[] = []
  // Destacado: una falla (rojo) o lo que se está por cargar (terracota). Mismo tamaño, cartel y prioridad.
  const tono = (e: ElementoMapa) => e.falla ? DESTACADO.falla : e.nuevo ? DESTACADO.nuevo : null
  // En el teléfono el lienzo se ve a ~28%: el general prioriza lo destacado; los sanos van discretos.
  const radio = (e: ElementoMapa) => tono(e) ? (acercado ? 31 : 28) : (acercado ? 24 : 15)
  const visible = ([x, y]: Pt) => x >= limites.x && x <= limites.x + limites.w && y >= limites.y && y <= limites.y + limites.h
  const items = lista.slice(0, 150).map(e => {
    const linea = e.linea?.filter(p => Array.isArray(p) && p.every(Number.isFinite)).map(point)
    const at = linea && linea.length > 1 ? linea[Math.floor(linea.length / 2) - (linea.length % 2 ? 0 : 1)].map((v, i) => (v + linea[Math.floor(linea.length / 2)][i]) / 2) as Pt : e.punto ? point(e.punto) : null
    return { e, linea, at }
  }).filter((x): x is typeof x & { at: Pt } => x.at !== null && visible(x.at))
  // En el general, un eléctrico sano se reconoce por su línea: sin ícono que tape nombres.
  const conIcono = items.filter(({ e }) => acercado || tono(e) || e.tipo !== 'electrico')
  for (const { e, linea } of items) if (linea) {
    const pts = linea.map(p => p.map(n => n.toFixed(1)).join(',')).join(' '), t = tono(e)
    lineas.push(`<polyline points="${pts}" fill="none" stroke="#131b16" stroke-opacity=".8" stroke-width="${acercado ? 11 : 9}" stroke-linecap="round"/><polyline points="${pts}" fill="none" stroke="${t ? t.linea : '#2fd4ff'}" stroke-width="${acercado ? 6 : 5}" stroke-dasharray="${t ? '0' : '14 9'}" stroke-linecap="round"/>`)
  }
  for (const { e, at } of conIcono) { const r = radio(e); cajas.push({ x: at[0] - r - 4, y: at[1] - r - 4, w: 2 * r + 8, h: 2 * r + 8 }) }
  for (const { e, at } of conIcono) {
    const t = tono(e), r = radio(e), s = r / 19
    const capa = t ? destacados : sanos
    if (t) capa.push(`<circle cx="${at[0]}" cy="${at[1]}" r="${r + 10}" fill="${t.halo}" fill-opacity=".35"/>`)
    capa.push(`<circle cx="${at[0]}" cy="${at[1]}" r="${r}" fill="${t ? t.fondo : '#fbfaf6'}" stroke="${t ? '#fff' : '#131b16'}" stroke-width="${t ? 3 : 2}"/><g transform="translate(${at[0].toFixed(1)} ${at[1].toFixed(1)}) scale(${(s * .95).toFixed(3)})" fill="${t ? '#fff' : '#131b16'}" stroke="${t ? '#fff' : '#131b16'}" stroke-width="0">${GLIFO[e.tipo]}</g>`)
  }
  /** Los carteles van al final: esquivan nombres de potreros, íconos y otros carteles. */
  const textos = (ocupados: Caja[]) => conIcono.flatMap(({ e, at }) => {
    const t = tono(e), r = radio(e)
    if (!t && !acercado) return []
    const texto = e.falla ? `${etiqueta(e)}: ${e.falla}` : e.nuevo ? `Nuevo: ${etiqueta(e)}` : etiqueta(e)
    const size = t ? (acercado ? 30 : 28) : 22, filas = lines(texto, t ? 34 : 24)
    const w = Math.min(560, Math.max(...filas.map(f => f.length)) * size * .56 + 22), h = filas.length * (size + 4) + 12
    const cerca = [[r + 14, -h / 2], [-r - 14 - w, -h / 2], [-w / 2, r + 12], [-w / 2, -r - 12 - h], [r + 10, r + 6], [-r - 10 - w, -r - 6 - h], [r + 10, -r - 6 - h], [-r - 10 - w, r + 6]]
    // Si no hay lugar al lado, el cartel se aleja con una línea guía antes que tapar un nombre.
    const opciones = [...cerca, ...cerca.map(([dx, dy]) => [dx * 1.8 + (dx > 0 ? 30 : -30), dy * 1.8]), ...cerca.map(([dx, dy]) => [dx * 2.8 + (dx > 0 ? 60 : -60), dy * 2.8])]
      .map(([dx, dy]) => ({ x: Math.max(limites.x + 6, Math.min(limites.x + limites.w - w - 6, at[0] + dx)), y: Math.max(limites.y + 6, Math.min(limites.y + limites.h - h - 6, at[1] + dy)), w, h }))
    const libre = (a: Caja) => !ocupados.some(b => a.x < b.x + b.w + 6 && a.x + a.w + 6 > b.x && a.y < b.y + b.h + 6 && a.y + a.h + 6 > b.y)
    const caja = opciones.find(libre) ?? (t ? opciones[0] : null)
    if (!caja) return []
    ocupados.push(caja)
    const cx = Math.max(caja.x, Math.min(caja.x + w, at[0])), cy = Math.max(caja.y, Math.min(caja.y + h, at[1]))
    const guia = Math.hypot(cx - at[0], cy - at[1]) > r + 16 ? `<path d="M${at[0].toFixed(1)} ${at[1].toFixed(1)}L${cx.toFixed(1)} ${cy.toFixed(1)}" stroke="#131b16" stroke-width="6"/><path d="M${at[0].toFixed(1)} ${at[1].toFixed(1)}L${cx.toFixed(1)} ${cy.toFixed(1)}" stroke="${t ? t.linea : '#fff'}" stroke-width="3"/>` : ''
    return [`${guia}<rect x="${caja.x.toFixed(1)}" y="${caja.y.toFixed(1)}" width="${w.toFixed(1)}" height="${h}" rx="7" fill="#fbfaf6" stroke="${t ? t.fondo : '#131b16'}" stroke-width="${t ? 3.5 : 1}"/><text text-anchor="middle" font-size="${size}" font-weight="${t ? 700 : 600}" fill="${t ? t.texto : '#131b16'}">${filas.map((f, j) => `<tspan x="${(caja.x + w / 2).toFixed(1)}" y="${(caja.y + size + 3 + j * (size + 4)).toFixed(1)}">${xml(f)}</tspan>`).join('')}</text>`]
  })
  return { lineas, sanos, destacados, cajas, textos }
}
const DESTACADO = {
  falla: { halo: '#ff4b3a', fondo: '#d93a2b', linea: '#ff4b3a', texto: '#9d2318' },
  nuevo: { halo: '#b85c2e', fondo: '#b85c2e', linea: '#e07a3f', texto: '#7d3a17' },
}
function lines(s: string, limit: number): string[] {
  const words = s.replace(/\s+/g, ' ').trim().match(new RegExp(`.{1,${limit}}(?:\\s|$)|.{1,${limit}}`, 'g')) ?? []
  return words.map(w => w.trim())
}

export type FondoSatelital = { dataUri: string; atribucion: string; extent?: [number,number,number,number] }
const radio = 6378137
/** La misma proyección que el raster de Esri, para alinear foto y límites. */
export function proyectarMapa([lat, lng]: Pt): Pt {
  return [radio * lng * Math.PI / 180, radio * Math.log(Math.tan(Math.PI / 4 + lat * Math.PI / 360))]
}
const USO_MAPA = {
  ganadero: { color: '#b85c2e', nombre: 'Con hacienda' },
  agricola: { color: '#ecc46a', nombre: 'Sembrado' },
  descanso: { color: '#8aa5c4', nombre: 'Descansa' },
} as const

// Mismos grupos que Campos en rediseno/tropero. Un ciclo ausente queda sin color.
function usoVisual(estado?: string | null) {
  switch (estado) {
    case 'ganadero': return USO_MAPA.ganadero
    case 'siembra':
    case 'cultivo':
    case 'cosecha': return USO_MAPA.agricola
    case 'descanso':
    case 'preparacion':
    case 'rastrojo': return USO_MAPA.descanso
    default: return null
  }
}


/** Avisos de una observación guardada, vinculados al potrero y a su fecha. */
function avisosDelMapa(datos: MapaCampo, focoId?: string) {
  return datos.potreros.filter(p => !focoId || p.id === focoId).flatMap(p => {
    const o = p.ultimaObservacion
    if (!o) return []
    const detalles = [
      o.agua === 'seca' ? 'Aguada seca' : o.agua === 'baja' ? 'Agua baja' : '',
      o.electrico === 'cortado' ? 'Eléctrico cortado' : '',
      o.novedad ?? '',
    ].filter(Boolean)
    return detalles.length ? [{ potrero: p.nombre, fecha: o.fecha, detalle: detalles.join(' · ') }] : []
  }).sort((a, b) => b.fecha.localeCompare(a.fecha) || a.potrero.localeCompare(b.potrero, 'es', { numeric: true }))
}

export function geometriaMapa(datos: MapaCampo, focoId?: string) {
  if (datos.potreros.length > 100) throw new Error('El mapa admite hasta 100 potreros por imagen')
  const valid = datos.potreros.map(p => ({ ...p, points: poligonoMapa(p.poligono) })).filter((p): p is typeof p & { points: Pt[] } => p.points !== null)
  const faltantes = datos.potreros.filter(p => !valid.some(v => v.id === p.id)).map(p => p.nombre)
  const contorno = poligonoMapa(datos.contorno)
  // El borde del campo: el contorno y, si tiene varias partes separadas, cada una de ellas.
  const partes = [...(contorno ? [contorno] : []), ...otrasPartesMapa(datos.otrasPartes)]
  if (!valid.length && !partes.length) return null
  valid.sort((a, b) => a.nombre.localeCompare(b.nombre, 'es', { numeric: true }))
  const foco = focoId ? valid.find(p => p.id === focoId) : null
  if (focoId && !foco) throw new Error('El potrero solicitado no tiene un dibujo disponible')
  const projected = (foco ? foco.points : [...valid.flatMap(p => p.points), ...partes.flat()]).map(proyectarMapa)
  const bounds = projected.reduce((b, p) => [Math.min(b[0], p[0]), Math.max(b[1], p[0]), Math.min(b[2], p[1]), Math.max(b[3], p[1])], [Infinity, -Infinity, Infinity, -Infinity])
  const [minX, maxX, minY, maxY] = bounds
  const width = 1400, mapW = 1400, mapH = 1100, mapX = 0, mapY = 82
  const avisos = avisosDelMapa(datos, focoId)
  const height = 1220 + (avisos.length ? 45 + Math.min(avisos.length, 3) * 66 : 0)
  let scale = Math.min((mapW - (foco ? 350 : 90)) / Math.max(maxX - minX, 1e-8), (mapH - (foco ? 350 : 90)) / Math.max(maxY - minY, 1e-8))
  let cx = (minX + maxX) / 2, cy = (minY + maxY) / 2
  if(foco){
    const general=geometriaMapa(datos)!
    scale=Math.max(scale,mapW/(general.extent[2]-general.extent[0]))
    const hw=mapW/scale/2,hh=mapH/scale/2
    cx=Math.max(general.extent[0]+hw,Math.min(general.extent[2]-hw,cx))
    cy=Math.max(general.extent[1]+hh,Math.min(general.extent[3]-hh,cy))
  }
  const extent = [cx - mapW / scale / 2, cy - mapH / scale / 2, cx + mapW / scale / 2, cy + mapH / scale / 2] as [number, number, number, number]
  const point = (p: Pt): Pt => { const [x, y] = proyectarMapa(p); return [mapX + (x - extent[0]) * scale, mapY + (extent[3] - y) * scale] }
  return { valid, faltantes, partes, width, height, mapW, mapH, mapX, mapY, extent, point, foco }
}

/** El raster se incrusta como bytes: el render nunca abre URLs externas. */
export function svgMapa(datos: MapaCampo, fecha: string, fondo?: FondoSatelital, focoId?: string): { svg: string; dibujados: number; faltantes: string[]; width: number; height: number } | null {
  const geo = geometriaMapa(datos, focoId)
  if (!geo) return null
  if (fondo && (!/^data:image\/(?:jpeg|png);base64,[A-Za-z0-9+/=]+$/.test(fondo.dataUri) || fondo.dataUri.length > 6 * 1024 * 1024)) throw Error('Fondo satelital inválido')
  const { valid, faltantes, partes, width, height, mapW, mapH, mapX, mapY, point, foco } = geo
  const elements: string[] = []
  for (const parte of partes) {
    const puntos = parte.map(point).map(([x, y]) => x.toFixed(2) + ',' + y.toFixed(2)).join(' ')
    elements.push(`<polygon points="${puntos}" fill="none" stroke="${fondo ? '#fbfaf6' : '#59645c'}" stroke-width="3.5" stroke-linejoin="round"/>`)
  }
  const labels: string[] = []
  const ocupados: { x: number; y: number; w: number; h: number }[] = []
  const infra = capaInfraestructura(datos.infraestructura ?? [], point, Boolean(foco), { x: mapX, y: mapY, w: mapW, h: mapH })
  for (const p of valid) {
    const points = p.points.map(point), at = interior(points)
    const coords = points.map(v => v.map(n => n.toFixed(2)).join(',')).join(' ')
    const uso = usoVisual(p.estadoCiclo)
    const elegido = foco?.id === p.id
    const otro = Boolean(foco && !elegido)
    if (fondo) elements.push(`<polyline points="${coords} ${points[0].map(n => n.toFixed(2)).join(',')}" fill="none" stroke="#131b16" stroke-opacity=".4" stroke-width="4" stroke-linejoin="round"/>`)
    elements.push(`<polygon points="${coords}" fill="${otro && fondo ? '#131b16' : uso?.color ?? (fondo ? 'none' : '#e6ebe5')}" fill-opacity="${fondo ? 0 : .12}" stroke="${fondo ? '#fbfaf6' : '#4b574e'}" stroke-width="${elegido ? 4 : 2}" stroke-linejoin="round"/>`)
    if (datos.alertas?.includes(p.id)) elements.push(`<polygon points="${coords}" fill="none" stroke="#ce4936" stroke-width="6" stroke-linejoin="round"/>`)
    const label = p.nombre.replace(/\s+/g, ' ').trim()
    if (at[0] < 0 || at[0] > width || at[1] < mapY || at[1] > mapY + mapH) continue
    const rows = lines(label, 20), size = label.length > 12 ? 26 : foco ? 38 : 30
    const stock = typeof p.cabezas === 'number' && Number.isFinite(p.cabezas) && p.cabezas >= 0 ? `${p.cabezas} ${p.cabezas === 1 ? 'cabeza' : 'cabezas'}` : ''
    const secundaria = stock || uso?.nombre || ''
    const secundarioSize = foco ? 24 : 19
    const bw = Math.min(600, Math.max(110, ...rows.map(r => r.length * size * .57 + 28),
      secundaria.length * secundarioSize * .55 + 28))
    const bh = rows.length * (size + 3) + (secundaria ? secundarioSize + 16 : 12), tw = bw
    const candidates = [[0, 0], [0, -60], [0, 60], [-80, 0], [80, 0], [-70, -55], [70, 55], [70, -55], [-70, 55], [-140, 0], [140, 0], [0, -95], [0, 95], [-190, -90], [190, 90], [-270, 0], [270, 0], [0, -150], [0, 150], [-260, -150], [260, 150], [260, -150], [-260, 150], [-360, 0], [360, 0]]
      .map(([dx, dy]) => ({ x: Math.max(8, Math.min(width - tw - 8, at[0] + dx - tw / 2)), y: Math.max(mapY + 8, Math.min(mapY + mapH - bh - 8, at[1] + dy - bh / 2)), w: tw, h: bh }))
    const overlaps = (a: typeof candidates[number]) => ocupados.some(b => a.x < b.x + b.w + 8 && a.x + a.w + 8 > b.x && a.y < b.y + b.h + 8 && a.y + a.h + 8 > b.y)
    const fits = (a: typeof candidates[number]) => [[a.x, a.y], [a.x + a.w, a.y], [a.x, a.y + a.h], [a.x + a.w, a.y + a.h]].every(p => inside(p as Pt, points))
    // Un ícono corre el nombre sólo si el nombre sigue dentro de su potrero; si no, el ícono va encima.
    const pisa = (a: typeof candidates[number]) => infra.cajas.some(b => a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y)
    const centro = (a: typeof candidates[number]) => inside([a.x + a.w / 2, a.y + a.h / 2], points)
    const box = candidates.find(c => !overlaps(c) && !pisa(c) && fits(c)) ?? candidates.find(c => !overlaps(c) && !pisa(c) && centro(c))
      ?? candidates.find(c => !overlaps(c) && fits(c)) ?? candidates.slice(1).find(c => !overlaps(c)) ?? candidates[0]
    ocupados.push(box)
    const cx = box.x + bw / 2
    if (!fits(box) && !centro(box)) labels.push(`<path d="M${at[0].toFixed(2)} ${at[1].toFixed(2)} L${cx.toFixed(2)} ${(box.y + bh / 2).toFixed(2)}" stroke="#131b16" stroke-width="7"/><path d="M${at[0].toFixed(2)} ${at[1].toFixed(2)} L${cx.toFixed(2)} ${(box.y + bh / 2).toFixed(2)}" stroke="#fff" stroke-width="3"/>`)
    const texto = rows.map((r, j) => `<tspan x="${cx}" y="${box.y + size + 2 + j * (size + 3)}">${xml(r)}</tspan>`).join('')
    labels.push(`<rect x="${box.x.toFixed(1)}" y="${box.y.toFixed(1)}" width="${bw.toFixed(1)}" height="${bh}" rx="14" fill="#fff8ed" fill-opacity=".96" stroke="${elegido ? '#b85c2e' : '#c6bcae'}" stroke-width="${elegido ? 3 : 1.3}"/><text text-anchor="middle" font-size="${size}" font-weight="800" fill="#30291f">${texto}</text>`)
    if (p.ultimaObservacion && (p.ultimaObservacion.electrico === 'cortado'
      || p.ultimaObservacion.agua === 'baja' || p.ultimaObservacion.agua === 'seca' || p.ultimaObservacion.novedad)) {
      labels.push(`<circle cx="${box.x + bw - 4}" cy="${box.y + 4}" r="13" fill="#b85c2e" stroke="#fff8ed" stroke-width="2"/><text x="${box.x + bw - 4}" y="${box.y + 11}" text-anchor="middle" font-size="20" font-weight="700" fill="#fff">!</text>`)
    }
    if (secundaria) labels.push(`<text x="${cx}" y="${box.y + bh - 12}" text-anchor="middle" font-size="${secundarioSize}" font-weight="500" fill="#65584a">${xml(secundaria)}</text>`)

  }
  const raster=fondo?.extent ?? geo.extent
  const rasterScale=mapW/(geo.extent[2]-geo.extent[0])
  const imageX=mapX+(raster[0]-geo.extent[0])*rasterScale,imageY=mapY+(geo.extent[3]-raster[3])*rasterScale
  const imageW=(raster[2]-raster[0])*rasterScale,imageH=(raster[3]-raster[1])*rasterScale
  const background = fondo ? `<image x="${imageX}" y="${imageY}" width="${imageW}" height="${imageH}" preserveAspectRatio="none" href="${fondo.dataUri}"/>` : `<rect x="${mapX}" y="${mapY}" width="${mapW}" height="${mapH}" fill="#fbfaf6"/>`
  for(const equipo of (datos.equipos ?? []).slice(0,100)){
    if(!Number.isFinite(equipo.lat)||!Number.isFinite(equipo.lng)||Math.abs(equipo.lat)>85||Math.abs(equipo.lng)>180)continue
    const [x,y]=point([equipo.lat,equipo.lng])
    labels.push(`<circle cx="${x}" cy="${y}" r="21" fill="#ce4936" stroke="#fff" stroke-width="3"/><text x="${x}" y="${y+11}" text-anchor="middle" font-size="32" font-weight="700" fill="#fff">!</text>`)
  }
  // Sin clip-path: resvg reserva una capa del tamaño de todo lo recortado y, al
  // acercar un potrero chico, el campo ampliado pedía ~300 MB (Edge corta sin
  // responder). Cabecera y pie se pintan encima y cubren lo que se sale.
  const avisos = avisosDelMapa(datos, focoId)
  const inicioAvisos = mapY + mapH
  const detalles = avisos.slice(0, 3).map((a, i) => {
    const y = inicioAvisos + 42 + i * 66
    return `<circle cx="30" cy="${y - 8}" r="6" fill="#b85c2e"/><text x="48" y="${y}" font-size="23" font-weight="700" fill="#30291f">${xml(a.potrero)} · ${xml(a.fecha.split('-').reverse().join('/'))}</text><text x="48" y="${y + 27}" font-size="22" fill="#65584a">${xml(a.detalle.slice(0, 106))}</text>`
  }).join('')
  const leyenda = avisos.length > 3 ? `<text x="${width - 225}" y="${inicioAvisos + 34}" font-size="20" fill="#65584a">${avisos.length - 3} avisos más</text>` : ''
  const total = !foco && datos.potreros.every(p => typeof p.cabezas === 'number' && Number.isFinite(p.cabezas))
    ? `<text x="${width - 26}" y="54" text-anchor="end" font-size="25" fill="#65584a">${datos.potreros.reduce((n, p) => n + p.cabezas!, 0)} cabezas · ${datos.potreros.length} potreros</text>` : ''
  const svg =`<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}"><rect width="${width}" height="${height}" fill="#131b16"/><g font-family="Inter" fill="#131b16">${background}${elements.join('')}${infra.lineas.join('')}${infra.sanos.join('')}${labels.join('')}${infra.destacados.join('')}${infra.textos([...ocupados, ...infra.cajas]).join('')}<rect width="${width}" height="${mapY}" fill="#fbfaf6"/><rect y="${mapY + mapH}" width="${width}" height="${height - mapY - mapH}" fill="#fff8ed"/>${detalles}<text x="26" y="24" font-size="15" font-weight="700" letter-spacing=".4" fill="#a9552c">troppero</text><text x="26" y="62" font-size="33" font-weight="800">${xml(datos.nombre.slice(0, 38))}${foco ? ` · ${xml(foco.nombre.slice(0, 12))}` : ''}</text>${total}${leyenda}<rect x="16" y="94" width="44" height="72" rx="8" fill="#fbfaf6" fill-opacity=".9"/><path d="M38 152 L38 119 M29 133 L38 119 L47 133" fill="none" stroke="#131b16" stroke-width="3"/><text x="31" y="114" font-size="18">N</text><text x="16" y="${height - 14}" font-size="17" fill="#65584a">${fondo ? 'Imagen de referencia' : 'Croquis sin fondo satelital'} · ${fondo ? xml(fondo.atribucion.slice(0, 155)) : 'Contornos según la app.'}</text></g></svg>`
  return { svg, dibujados: valid.length, faltantes, width, height }
}

// ── Croquis (TASK-077, 30/11) ─────────────────────────────────────────────────
// El mismo croquis que la app (src/features/mapa/croquis-dibujo.tsx): los potreros reales sobre
// pasto, el nombre adentro y el elegido en terracota. Sin satélite: no depende de un proveedor,
// no tiene licencia de por medio y se dibuja en milisegundos. El satélite queda para dibujar el campo.
const CROQUIS = { fondo: '#aab78d', pasto: '#c9d2b4', borde: '#fbfaf6', principal: '#b85c2e', texto: '#131b16', alerta: '#ce4936' }
/** El punto más adentro de un polígono y la distancia al borde más cercano: ahí entra el nombre. */
function lugarDelNombre(poly: Pt[], obstaculos: { x: number; y: number; w: number; h: number }[] = []): { at: Pt; r: number } {
  const xs = poly.map(p => p[0]), ys = poly.map(p => p[1])
  const left = Math.min(...xs), top = Math.min(...ys), width = Math.max(...xs) - left, height = Math.max(...ys) - top
  let at: Pt = poly[0], r = 0
  for (let x = 0; x < 28; x++) for (let y = 0; y < 28; y++) {
    const p: Pt = [left + width * (x + .5) / 28, top + height * (y + .5) / 28]
    if (!inside(p, poly)) continue
    let nearest = Infinity
    for (let i = 0; i < poly.length; i++) {
      const a = poly[i], b = poly[(i + 1) % poly.length], dx = b[0] - a[0], dy = b[1] - a[1]
      const t = Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / (dx * dx + dy * dy || 1)))
      nearest = Math.min(nearest, Math.hypot(p[0] - a[0] - t * dx, p[1] - a[1] - t * dy))
    }
    // Un ícono cuenta como un borde más: el nombre se corre en vez de quedar tapado.
    for (const o of obstaculos) nearest = Math.min(nearest, Math.max(0, Math.hypot(Math.max(o.x - p[0], 0, p[0] - o.x - o.w), Math.max(o.y - p[1], 0, p[1] - o.y - o.h))))
    if (nearest > r) { r = nearest; at = p }
  }
  return { at, r }
}
const GRIS = '#6b6358'
/** El tipo de novedad lleva su color sólo en el ícono (color = significado). */
const NOVEDAD = {
  agua: { color: '#3f86b8', glifo: '<path d="M0-15C7-6 10 0 10 5a10 10 0 0 1-20 0c0-5 3-11 10-20z" fill="#fff"/>' },
  electrico: { color: '#d29a1e', glifo: '<path d="M3-15L-8 2h7l-3 13 12-18h-7z" fill="#fff"/>' },
  otro: { color: CROQUIS.principal, glifo: '<rect x="-2.6" y="-13" width="5.2" height="16" rx="2.6" fill="#fff"/><circle cy="10" r="3.2" fill="#fff"/>' },
}
export function svgCroquis(datos: MapaCampo, focoId?: string, hoy?: string): { svg: string; dibujados: number; faltantes: string[]; width: number; height: number } | null {
  // Siempre el campo entero: el potrero pedido se reconoce entre sus vecinos (como en la ficha del animal).
  const geo = geometriaMapa(datos)
  if (!geo) return null
  const { valid, faltantes, partes: bordes, width, mapW, mapH, mapX, mapY, point } = geo
  const elegido = focoId ? valid.find(p => p.id === focoId) ?? null : null
  if (focoId && !elegido) throw new Error('El potrero solicitado no tiene un dibujo disponible')
  const escala = width / 600 // el croquis de la app mide 600 de ancho
  const formas: string[] = [], textos: string[] = [], nombres: { x: number; y: number; w: number; h: number }[] = []
  for (const parte of bordes) formas.push(`<polygon points="${parte.map(point).map(([x, y]) => x.toFixed(1) + ',' + y.toFixed(1)).join(' ')}" fill="${CROQUIS.pasto}" fill-opacity=".45" stroke="${CROQUIS.borde}" stroke-width="${2 * escala}" stroke-dasharray="${7 * escala} ${6 * escala}"/>`)
  const infra = capaInfraestructura(datos.infraestructura ?? [], point, false, { x: mapX, y: mapY, w: mapW, h: mapH })
  // El elegido al final: su borde no queda tapado por los vecinos.
  const ordenados = [...valid].sort((a, b) => Number(a.id === elegido?.id) - Number(b.id === elegido?.id))
  for (const p of ordenados) {
    const si = p.id === elegido?.id, puntos = p.points.map(point)
    const coords = puntos.map(v => v.map(n => n.toFixed(1)).join(',')).join(' ')
    formas.push(`<polygon points="${coords}" fill="${si ? CROQUIS.principal : CROQUIS.pasto}" stroke="${CROQUIS.borde}" stroke-width="${(si ? 4 : 3) * escala}" stroke-linejoin="round"/>`)
    if (datos.alertas?.includes(p.id)) formas.push(`<polygon points="${coords}" fill="none" stroke="${CROQUIS.alerta}" stroke-width="${3 * escala}" stroke-linejoin="round"/>`)
    // Los textos van después de todas las formas: ningún vecino los tapa.
    const { at, r } = lugarDelNombre(puntos, infra.cajas)
    const nombre = p.nombre.replace(/\s+/g, ' ').trim()
    const t = Math.max(12 * escala, Math.min(30 * escala, (2 * r * .85) / (.5 * nombre.length + .2), r * 1.1)) * (si ? 1.15 : 1)
    if (r * 2 < t * .9 && !si) continue
    const tinta = si ? CROQUIS.borde : CROQUIS.texto
    const wn = .5 * t * nombre.length + 10
    nombres.push({ x: at[0] - wn / 2, y: at[1] - t * .7, w: wn, h: t * 1.6 })
    const n = typeof p.cabezas === 'number' && Number.isFinite(p.cabezas) && p.cabezas > 0 ? p.cabezas : 0
    const td = Math.max(30, t * .5), anchoDato = td * (.62 * String(n).length + 2.1), conDato = n > 0 && r * 2 >= Math.max(anchoDato + 16, t * 1.7)
    const y = conDato ? at[1] - t * .2 : at[1]
    textos.push(`<text x="${at[0].toFixed(1)}" y="${(y + t * .35).toFixed(1)}" text-anchor="middle" font-family="Barlow Condensed" font-weight="700" font-size="${t.toFixed(1)}" fill="${tinta}">${xml(nombre)}</text>`)
    if (conDato) {
      const cy = y + t * .35 + td * 1.05
      // El dato en una píldora clara que se lee sobre cualquier verde.
      textos.push(`<rect x="${(at[0] - anchoDato / 2).toFixed(1)}" y="${(cy - td * .95).toFixed(1)}" width="${anchoDato.toFixed(1)}" height="${(td * 1.3).toFixed(1)}" rx="${(td * .65).toFixed(1)}" fill="${si ? '#fff' : '#fbfaf6'}" fill-opacity="${si ? 1 : .88}"/>`)
      textos.push(`<text x="${at[0].toFixed(1)}" y="${cy.toFixed(1)}" text-anchor="middle" font-size="${td.toFixed(1)}" fill="${si ? CROQUIS.principal : CROQUIS.texto}"><tspan font-family="Archivo" font-weight="800">${n}</tspan><tspan font-family="Inter" font-weight="500" font-size="${(td * .78).toFixed(1)}"> cab.</tspan></text>`)
    }
  }
  // La leyenda se lee en el teléfono: la imagen de 1400 px se ve a ~1/4, así que la letra va de 32 px para arriba.
  const recientes = novedadesRecientes(datos, focoId, hoy)
  const cabezas = datos.potreros.every(p => typeof p.cabezas === 'number' && Number.isFinite(p.cabezas)) ? datos.potreros.reduce((n, p) => n + p.cabezas!, 0) : null
  const cab = elegido ? (typeof elegido.cabezas === 'number' ? elegido.cabezas : null) : cabezas
  const titulo = xml((elegido ? elegido.nombre : datos.nombre).slice(0, 30))
  const margen = 32, anchoMapa = width - 2 * margen, k = anchoMapa / width
  const arriba = 250, finMapa = arriba + mapH * k
  // Qué hay en cada potrero, debajo del mapa (TASK-077, C1: «mostrarle los animales que tiene en cada potrero»).
  // Resuelve también los potreros chicos, donde el número no entra en el dibujo (B2).
  // Ronda 5 (B1): todos los potreros, con sus hectáreas aunque no tengan hacienda. «Sin hacienda» sólo se dice a quien
  // ve la hacienda (tiene `cabezas`); a quien no, la fila muestra sólo las hectáreas.
  const veHacienda = valid.some(p => typeof p.cabezas === 'number')
  const conHacienda = valid.filter(p => (elegido ? p.id === elegido.id : true) && ((p.categorias?.length ?? 0) > 0 || typeof p.cabezas === 'number' || hectareasDe(p) != null))
    .sort((a, b) => a.nombre.localeCompare(b.nombre, 'es', { numeric: true }))
  const filaHacienda = elegido ? 140 : 96, altoHacienda = conHacienda.length ? 110 + conHacienda.length * filaHacienda + 16 : 0
  const base = finMapa + altoHacienda
  const fila = 150, inicio = base + 120
  const alto = recientes.length ? inicio + Math.min(recientes.length, 3) * fila + (recientes.length > 3 ? 70 : 24) : base + margen
  const hacienda = conHacienda.length ? `<text x="48" y="${finMapa + 82}" font-family="Archivo" font-weight="800" font-size="44" fill="${CROQUIS.texto}">${veHacienda ? 'Hacienda' : 'Potreros'}<tspan font-family="Inter" font-weight="500" font-size="32" fill="${GRIS}">\u00a0·\u00a0${veHacienda ? 'por potrero' : 'superficie'}</tspan></text>`
    + `<rect x="32" y="${finMapa + 110}" width="${width - 64}" height="${conHacienda.length * filaHacienda}" rx="32" fill="#fff"/>`
    + conHacienda.map((p, i) => {
      const y = finMapa + 110 + i * filaHacienda, total = (p.categorias ?? []).reduce((n, c) => n + c.cabezas, 0)
      const partes = (p.categorias ?? []).map(c => `${c.cabezas} ${c.cabezas === 1 ? c.categoria : plural(c.categoria)}`)
      if (!partes.length && typeof p.cabezas === 'number') partes.push('sin hacienda')
      // Lo que entra en un renglón; el resto se cuenta.
      // Lo que entra en un renglón (dos si es el potrero elegido, que va solo); el resto se cuenta.
      const renglones: string[] = [''], max = p.id === elegido?.id ? 2 : 1
      let usados = 0
      for (const x of partes) {
        const prueba = renglones.at(-1) ? `${renglones.at(-1)} · ${x}` : x
        if (prueba.length <= 44) { renglones[renglones.length - 1] = prueba; usados++; continue }
        if (renglones.length >= max) break
        renglones.push(x); usados++
      }
      if (usados < partes.length) renglones[renglones.length - 1] += ` · +${partes.length - usados} más`
      // Ronda 4 (C1): las hectáreas de cada potrero, si están cargadas.
      const haP = textoHa(hectareasDe(p))
      const linea = renglones[0], segunda = renglones[1]
      const ancho = Math.max(96, [...p.nombre].length * 26 + 40)
      return (i ? `<rect x="64" y="${y}" width="${width - 128}" height="2" fill="#efe9de"/>` : '')
        + `<rect x="60" y="${y + 18}" width="${ancho}" height="60" rx="30" fill="${p.id === elegido?.id ? CROQUIS.principal : CROQUIS.pasto}"/><text x="${60 + ancho / 2}" y="${y + 62}" text-anchor="middle" font-family="Barlow Condensed" font-weight="700" font-size="42" fill="${p.id === elegido?.id ? '#fff' : CROQUIS.texto}">${xml(p.nombre)}</text>`
        + `<text x="${84 + ancho}" y="${y + 62}" font-size="36" fill="${CROQUIS.texto}">${total ? `<tspan font-family="Archivo" font-weight="800">${total}</tspan>` : ''}<tspan font-family="Inter" font-weight="400" font-size="32" fill="${GRIS}">${total ? '  ' : ''}${xml(linea ?? '')}</tspan></text>`
        + (haP ? `<text x="${width - 72}" y="${y + 62}" text-anchor="end" font-family="Inter" font-weight="600" font-size="32" fill="${GRIS}">${xml(haP)}</text>` : '')
        + (segunda ? `<text x="${84 + ancho + 52}" y="${y + 108}" font-family="Inter" font-weight="400" font-size="32" fill="${GRIS}">${xml(segunda)}</text>` : '')
    }).join('') : ''
  // Encabezado
  const chip = (x: number, valor: string, unidad: string) => {
    const w = unidad ? valor.length * 26 + unidad.length * 17.5 + 56 : valor.length * 21 + 56
    return { w, svg: `<rect x="${x}" y="150" width="${w}" height="70" rx="35" fill="#fff"/><text x="${x + 28}" y="198" font-size="38" fill="${CROQUIS.texto}"><tspan font-family="Archivo" font-weight="800">${valor}</tspan><tspan font-family="Inter" font-weight="500" font-size="32" fill="${GRIS}"> ${unidad}</tspan></text>` }
  }
  // Arriba: el nombre grande y dos píldoras con lo que importa («138 cabezas», «12 potreros» o el campo del potrero).
  const c1 = cab === null ? null : chip(48, String(cab), cab === 1 ? 'cabeza' : 'cabezas')
  const c2 = chip(48 + (c1 ? c1.w + 16 : 0), elegido ? xml(datos.nombre.slice(0, 24)) : String(datos.potreros.length), elegido ? '' : 'potreros')
  // Ronda 4 (C1): las hectáreas del campo o del potrero, si están cargadas.
  const ha = textoHa(hectareasDe(elegido ?? datos))
  const c3 = ha ? chip(48 + (c1 ? c1.w + 16 : 0) + c2.w + 16, ha.replace(/ ha$/, ''), 'ha') : null
  const cabecera = `<text x="48" y="112" font-family="Archivo" font-weight="800" font-size="84" fill="${CROQUIS.texto}" letter-spacing="-1.5">${titulo}</text>${c1?.svg ?? ''}${c2.svg}${c3?.svg ?? ''}`
  // Novedades
  const cortar = (s: string, n: number) => s.length > n ? s.slice(0, n - 1).trimEnd() + '…' : s
  const pie = recientes.slice(0, 3).map((a, i) => {
    const y = inicio + i * fila, ic = NOVEDAD[a.tipo]
    // Cada novedad en su tarjeta: el ícono dice qué pasó (rayo, gota, «!»), la frase en negrita y dónde y cuándo abajo.
    return `<rect x="32" y="${y}" width="${width - 64}" height="${fila - 18}" rx="32" fill="#fff"/><g transform="translate(100 ${y + (fila - 18) / 2})"><circle r="36" fill="${ic.color}"/><g transform="scale(1.45)">${ic.glifo}</g></g>`
      + `<text x="164" y="${y + 58}" font-family="Inter" font-weight="600" font-size="40" fill="${CROQUIS.texto}">${xml(cortar(a.texto, 50))}</text><text x="164" y="${y + 104}" font-family="Inter" font-weight="400" font-size="32" fill="${GRIS}">Potrero ${xml(a.potrero)} · ${a.cuando}</text>`
  }).join('')
  const resto = recientes.length - 3
  const mas = resto > 0 ? `<text x="${width / 2}" y="${inicio + 3 * fila + 36}" text-anchor="middle" font-family="Inter" font-weight="500" font-size="32" fill="${GRIS}">+${resto} ${resto === 1 ? 'novedad' : 'novedades'} más · pedímelas por acá</text>` : ''
  const tituloPie = recientes.length ? `<text x="48" y="${base + 82}" font-family="Archivo" font-weight="800" font-size="44" fill="${CROQUIS.texto}">Novedades<tspan font-family="Inter" font-weight="500" font-size="32" fill="${GRIS}">\u00a0·\u00a0del último mes</tspan></text>` : ''
  const mapa = `<g transform="translate(${margen} ${arriba}) scale(${k.toFixed(4)}) translate(0 ${-mapY})"><rect x="${mapX}" y="${mapY}" width="${mapW}" height="${mapH}" fill="${CROQUIS.fondo}" rx="${(40 / k).toFixed(1)}"/>${formas.join('')}${infra.lineas.join('')}${infra.sanos.join('')}${textos.join('')}${infra.destacados.join('')}${infra.textos([...nombres, ...infra.cajas]).join('')}</g>`
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${alto}" viewBox="0 0 ${width} ${alto}"><rect width="${width}" height="${alto}" fill="#f4efe6"/><g font-family="Inter" fill="${CROQUIS.texto}">${mapa}${cabecera}${hacienda}${tituloPie}${pie}${mas}</g></svg>`
  return { svg, dibujados: valid.length, faltantes, width, height: alto }
}

/** «Eléctrico cortado y molino no anda», «hace 13 días»: lo que pasó en cada potrero en el último mes, lo más nuevo primero. */
function novedadesRecientes(datos: MapaCampo, focoId?: string, hoy?: string) {
  const dia = (f: string) => Date.UTC(+f.slice(0, 4), +f.slice(5, 7) - 1, +f.slice(8, 10)) / 864e5
  const hoyDia = hoy ? dia(hoy) : null
  return datos.potreros.filter(p => !focoId || p.id === focoId).flatMap(p => {
    const o = p.ultimaObservacion
    if (!o?.fecha) return []
    const dias = hoyDia === null ? null : Math.round(hoyDia - dia(o.fecha))
    if (dias !== null && (dias < 0 || dias > 31)) return []
    // La nota del productor sin repetir el potrero: «Falta agua en el potrero 5B.» → «Falta agua».
    const nota = (o.novedad ?? '').replace(new RegExp(`\\s*en el potrero\\s+${p.nombre.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\b`, 'i'), '').replace(/[.\s]+$/, '').trim()
    const partes = [o.agua === 'seca' ? 'aguada seca' : o.agua === 'baja' ? 'poca agua' : '', o.electrico === 'cortado' ? 'eléctrico cortado' : '', nota].filter(Boolean)
    if (!partes.length) return []
    const texto = partes.length > 1 ? `${partes.slice(0, -1).join(', ')} y ${partes.at(-1)}` : partes[0]
    const cuando = dias === null ? o.fecha.split('-').reverse().slice(0, 2).join('/') : dias === 0 ? 'hoy' : dias === 1 ? 'ayer' : `hace ${dias} días`
    const tipo: 'agua' | 'electrico' | 'otro' = o.agua === 'seca' || o.agua === 'baja' || /agua/i.test(nota) ? 'agua' : o.electrico === 'cortado' || /el[eé]ctric/i.test(nota) ? 'electrico' : 'otro'
    return [{ potrero: p.nombre, fecha: o.fecha, texto: texto[0].toUpperCase() + texto.slice(1), cuando, tipo }]
  }).sort((a, b) => b.fecha.localeCompare(a.fecha) || a.potrero.localeCompare(b.potrero, 'es', { numeric: true }))
}

/** «vaca» → «vacas», «toro» → «toros»: las categorías de Hacienda en plural. */
function plural(c: string): string {
  return /[aeiouáéó]$/i.test(c) ? c + 's' : c + 'es'
}
