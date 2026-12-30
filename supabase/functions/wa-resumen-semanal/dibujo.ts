// Dibuja el resumen semanal (ya armado por `armarResumen`) en un PDF para leer en el celular: una sola página de 400 pt de
// ancho y el alto que haga falta, sin cortes. Copia la muestra que aprobó Lau el 17/12 (artefacto «Resumen semanal: vista
// rápida», R10): tapa con la aurora de troppero.com, y las tres partes sobre un hilo con íconos.
//
// Todo va en coordenadas de arriba hacia abajo (como la muestra en CSS): primero se mide y se anota cada trazo; al final se
// sabe el alto, se crea la página y se dibuja. Las formas van como trazos SVG con el origen arriba a la izquierda.
import { PDFDocument, rgb, LineCapStyle, setCharacterSpacing, type PDFFont, type PDFImage, type PDFPage, type Color } from 'npm:pdf-lib@1.17.1'
import fontkit from 'npm:@pdf-lib/fontkit@1.1.1'
import type { Resumen } from '../_shared/wa/semanal-resumen.ts'
import { plata } from '../_shared/wa/semanal-resumen.ts'
import { LOGO, LOGO_ALTO } from './logo.ts'

export type Archivos = { regular: Uint8Array; medio: Uint8Array; semi: Uint8Array; negrita: Uint8Array; aurora: Uint8Array }

const hex = (h: string) => rgb(parseInt(h.slice(1, 3), 16) / 255, parseInt(h.slice(3, 5), 16) / 255, parseInt(h.slice(5, 7), 16) / 255)
const C = {
  terra: hex('#b85c2e'), rojo: hex('#c8401a'), terraF: hex('#fbe6dc'), hueso: hex('#f1ebdf'), tinta: hex('#33261a'), texto: hex('#5c4e40'),
  borde: hex('#e6ddcc'), pasto: hex('#3e6b3a'), pastoF: hex('#e6f0dc'), papel: hex('#fff8ec'), blanco: hex('#fffdf9'), lluvia: hex('#3f6f8c'),
  lluviaF: hex('#e3eef4'), macho: hex('#7c8b69'), seco: hex('#cfc8bc'), secoN: hex('#a99c88'), hilo: hex('#b3aba3'),
}
const AVATAR = [C.tinta, C.terra, C.pasto, C.lluvia]

// Íconos de trazo (24 × 24), los mismos de la muestra. Rectángulos y círculos pasados a trazos.
const rr = (x: number, y: number, w: number, h: number, r: number) => {
  r = Math.max(0, Math.min(r, w / 2, h / 2))
  return `M${x + r} ${y}H${x + w - r}A${r} ${r} 0 0 1 ${x + w} ${y + r}V${y + h - r}A${r} ${r} 0 0 1 ${x + w - r} ${y + h}H${x + r}A${r} ${r} 0 0 1 ${x} ${y + h - r}V${y + r}A${r} ${r} 0 0 1 ${x + r} ${y}Z`
}
const circ = (cx: number, cy: number, r: number) => `M${cx - r} ${cy}A${r} ${r} 0 1 0 ${cx + r} ${cy}A${r} ${r} 0 1 0 ${cx - r} ${cy}Z`
const ICONOS: Record<string, string[]> = {
  lluvia: ['M4 14.9A7 7 0 1 1 15.7 8h1.8a4.5 4.5 0 0 1 2.5 8.2', 'M16 14v6M8 14v6M12 16v6'],
  vaca: ['M5 8c-2 0-3-2-3-3 2 0 3 1 4 2', 'M19 8c2 0 3-2 3-3-2 0-3 1-4 2', 'M6 7h12l-1 9a3 3 0 0 1-3 3h-4a3 3 0 0 1-3-3Z'],
  plata: [rr(2, 6, 20, 12, 2), circ(12, 12, 2.5)],
  alerta: ['m21.73 18-8-14a2 2 0 0 0-3.48 0l-8 14A2 2 0 0 0 4 21h16a2 2 0 0 0 1.73-3', 'M12 9v4', 'M12 17h.01'],
  cal: [rr(3, 4, 18, 18, 2), 'M16 2v4M8 2v4M3 10h18'],
  ok: ['M20 6 9 17l-5-5'],
}

/** Saca lo que Geist no dibuja (emojis y símbolos sueltos) para que no aparezcan cuadraditos. */
const limpio = (t: string) => t.normalize('NFC').replace(/[\u{1F000}-\u{1FFFF}\u{2600}-\u{27BF}]|[\u{FE00}-\u{FE0F}]|\u{200D}/gu, '').replace(/\s+/g, ' ')

type Tramo = { t: string; f: PDFFont; c: Color }
type Op = (p: PDFPage, H: number) => void

export async function dibujarResumen(r: Resumen, a: Archivos): Promise<Uint8Array> {
  const pdf = await PDFDocument.create()
  pdf.registerFontkit(fontkit)
  const F = {
    r: await pdf.embedFont(a.regular, { subset: true }), m: await pdf.embedFont(a.medio, { subset: true }),
    s: await pdf.embedFont(a.semi, { subset: true }), b: await pdf.embedFont(a.negrita, { subset: true }),
  }
  const aurora: PDFImage = await pdf.embedJpg(a.aurora)
  const W = 400
  const ops: Op[] = []
  let y = 0

  // ——— primitivas (y arriba-abajo) ———
  const forma = (d: string, o: { fill?: Color; opacity?: number; stroke?: Color; sw?: number }) =>
    ops.push((p, H) => p.drawSvgPath(d, { x: 0, y: H, color: o.fill, opacity: o.opacity, borderColor: o.stroke, borderWidth: o.stroke ? o.sw ?? 1 : undefined, borderOpacity: o.opacity }))
  const caja = (x: number, yy: number, w: number, h: number, rad: number, o: { fill?: Color; opacity?: number; stroke?: Color; sw?: number }) => forma(rr(x, yy, w, h, rad), o)
  /** Texto en un renglón de alto `lh`, con la línea base centrada como en el navegador. */
  /** `tr`: el interletrado en em, como el letter-spacing negativo de los títulos y números de la muestra. */
  const ancho = (t: string, f: PDFFont, size: number, tr = 0) => f.widthOfTextAtSize(t, size) + tr * size * [...t].length
  const texto = (t: string, x: number, yy: number, f: PDFFont, size: number, c: Color, o: { lh?: number; alinear?: 'izq' | 'der' | 'centro'; ancho?: number; tr?: number } = {}) => {
    t = limpio(t)
    const lh = o.lh ?? size * 1.5, tr = o.tr ?? 0, w = ancho(t, f, size, tr)
    const x0 = o.alinear === 'der' ? x + (o.ancho ?? 0) - w : o.alinear === 'centro' ? x + ((o.ancho ?? 0) - w) / 2 : x
    const base = yy + lh / 2 + size * 0.35
    ops.push((p, H) => {
      if (tr) p.pushOperators(setCharacterSpacing(tr * size))
      p.drawText(t, { x: x0, y: H - base, font: f, size, color: c })
      if (tr) p.pushOperators(setCharacterSpacing(0))
    })
    return w
  }
  /** El tamaño más grande (hasta `size`) con el que el texto entra en `max`. */
  const entra = (t: string, f: PDFFont, size: number, max: number, tr = 0, min = size * 0.8) => {
    while (size > min && ancho(limpio(t), f, size, tr) > max) size -= 0.5
    return size
  }
  const icono = (nombre: string, x: number, yy: number, tam: number, c: Color) => {
    const s = tam / 24
    for (const d of ICONOS[nombre]) ops.push((p, H) => p.drawSvgPath(d, { x, y: H - yy, scale: s, borderColor: c, borderWidth: 2.2, borderLineCap: LineCapStyle.Round }))
  }
  /** Corta en renglones a lo ancho; `**así**` va en la fuente fuerte. Devuelve el alto. */
  const parrafo = (t: string, x: number, yy: number, ancho: number, f: PDFFont, fuerte: PDFFont, size: number, c: Color, cFuerte: Color, lh = size * 1.5, alinear: 'izq' | 'der' = 'izq') => {
    // Un número no se separa de su unidad («18 mm», «$3,25 M», «$90 mil»): se unen con un espacio duro.
    t = limpio(t).replace(/(\d) (mm|M|mil)\b/g, '$1\u00a0$2')
    const tramos: Tramo[] = t.split('**').map((s, i) => ({ t: s, f: i % 2 ? fuerte : f, c: i % 2 ? cFuerte : c }))
    // Palabra por palabra, conservando su tramo.
    const palabras: { t: string; f: PDFFont; c: Color; pegada: boolean }[] = []
    let antesEspacio = true
    for (const tr of tramos) {
      const partes = tr.t.split(/([ \t\n]+)/)
      // Pegada a la anterior sólo si ni este tramo empieza ni el anterior terminó con espacio («**42 mm**,»).
      let pegada = !/^ /.test(tr.t) && !antesEspacio && palabras.length > 0
      if (tr.t) antesEspacio = / $/.test(tr.t)
      for (const p of partes) {
        if (!p) continue
        if (/^[ \t\n]+$/.test(p)) { pegada = false; continue }
        // Una palabra más ancha que el renglón (un código, un link) se parte: nunca se sale del margen.
        let resto = p
        while (resto.length > 1 && tr.f.widthOfTextAtSize(resto, size) > ancho) {
          let n = resto.length - 1
          while (n > 1 && tr.f.widthOfTextAtSize(resto.slice(0, n), size) > ancho) n--
          palabras.push({ t: resto.slice(0, n), f: tr.f, c: tr.c, pegada }); pegada = true
          resto = resto.slice(n)
        }
        palabras.push({ t: resto, f: tr.f, c: tr.c, pegada }); pegada = true
      }
    }
    const renglones: typeof palabras[] = [[]]
    let ancho0 = 0
    for (const p of palabras) {
      const esp = renglones[renglones.length - 1].length && !p.pegada ? p.f.widthOfTextAtSize(' ', size) : 0
      const w = p.f.widthOfTextAtSize(p.t, size)
      if (ancho0 + esp + w > ancho && renglones[renglones.length - 1].length) { renglones.push([{ ...p, pegada: false }]); ancho0 = w; continue }
      renglones[renglones.length - 1].push(p); ancho0 += esp + w
    }
    renglones.forEach((ren, i) => {
      const anchos = ren.map((p, j) => (j && !p.pegada ? p.f.widthOfTextAtSize(' ', size) : 0) + p.f.widthOfTextAtSize(p.t, size))
      let xx = alinear === 'der' ? x + ancho - anchos.reduce((s, v) => s + v, 0) : x
      ren.forEach((p, j) => {
        const esp = j && !p.pegada ? p.f.widthOfTextAtSize(' ', size) : 0
        texto(p.t, xx + esp, yy + i * lh, p.f, size, p.c, { lh })
        xx += anchos[j]
      })
    })
    return renglones.length * lh
  }
  const alto = (t: string, ancho: number, f: PDFFont, size: number, lh = size * 1.5, fuerte: PDFFont = F.s) => {
    // Medición sin dibujar: se arma y se descarta.
    const n = ops.length
    const h = parrafo(t, 0, 0, ancho, f, fuerte, size, C.tinta, C.tinta, lh)
    ops.length = n
    return h
  }
  const recorte = (t: string, f: PDFFont, size: number, ancho: number) => {
    t = limpio(t)
    if (f.widthOfTextAtSize(t, size) <= ancho) return t
    while (t.length > 1 && f.widthOfTextAtSize(t + '…', size) > ancho) t = t.slice(0, -1)
    return t.trimEnd() + '…'
  }

  // ——— tapa ———
  const tapaTop = 0
  const tapaOps = ops.length
  y = 20
  caja(20, y, 360, 44, 22, { fill: C.blanco, opacity: 0.72 })
  caja(20.75, y + 0.75, 358.5, 42.5, 21.25, { stroke: hex('#ffffff'), sw: 1.5, opacity: 0.85 })
  const esc = 20 / LOGO_ALTO, yLogo = y + 12
  for (const l of LOGO) ops.push((p, H) => p.drawSvgPath(l.d, { x: 38 + l.dx * esc, y: H - yLogo, scale: esc, color: C[l.color] }))
  const nombre = recorte(r.cuenta, F.m, 14, 180)
  const wN = F.m.widthOfTextAtSize(nombre, 14)
  caja(370 - wN - 24, y + 5.5, wN + 24, 33, 16.5, { fill: C.tinta })
  texto(nombre, 370 - wN - 12, y + 5.5, F.m, 14, C.papel, { lh: 33 })
  y += 44 + 26 + 8
  texto('Resumen semanal', 26, y, F.b, 34, C.tinta, { lh: 37, tr: -0.035 })
  y += 37 + 6
  icono('cal', 26, y + 4, 17, C.terra)
  texto(r.rango, 26 + 17 + 8, y, F.m, 17, C.texto, { lh: 25.5 })
  y += 25.5 + 18
  caja(20, y, 360, 82, 22, { fill: C.blanco, opacity: 0.78 })
  caja(20.75, y + 0.75, 358.5, 80.5, 21.25, { stroke: hex('#ffffff'), sw: 1.5, opacity: 0.9 })
  const celdas: [string, string, string | null, Color][] = [
    [r.panel.lluvia != null && r.panel.lluviaDonde ? recorte(r.panel.lluviaDonde, F.s, 14.5, 108) : 'Lluvia', r.panel.lluvia == null ? '—' : String(r.panel.lluvia), r.panel.lluvia == null ? null : 'mm', C.tinta],
    ['Vacunos', r.panel.vacunos == null ? '—' : r.panel.vacunos.toLocaleString('es-AR'), null, C.tinta],
    r.panel.pendientes == null ? ['Anotaciones', r.panel.anotadas.toLocaleString('es-AR'), null, C.tinta]
      : ['Pendientes', String(r.panel.pendientes), null, r.panel.pendientes ? C.rojo : C.pasto],
  ]
  celdas.forEach(([t, n, u, c], i) => {
    const x = 20 + i * 120
    const yp = y
    if (i) ops.push((p, H) => p.drawLine({ start: { x, y: H - (yp + 14) }, end: { x, y: H - (yp + 68) }, thickness: 1, color: C.borde }))
    texto(t, x, y + 14, F.s, 14.5, C.texto, { lh: 21.75, alinear: 'centro', ancho: 120 })
    const wn = ancho(n, F.b, 28, -0.03), wu = u ? F.s.widthOfTextAtSize(' ' + u, 16) : 0
    const x0 = x + (120 - wn - wu) / 2
    texto(n, x0, y + 38, F.b, 28, c, { lh: 32, tr: -0.03 })
    if (u) texto(u, x0 + wn + F.s.widthOfTextAtSize(' ', 16), y + 44, F.s, 16, c, { lh: 28 })
  })
  y += 82 + 24
  const tapaAlto = y
  // El fondo va primero: se inserta al principio de lo anotado para la tapa.
  ops.splice(tapaOps, 0, (p, H) => {
    p.drawRectangle({ x: 0, y: 0, width: W, height: H, color: C.papel })
    p.drawImage(aurora, { x: 0, y: H - tapaTop - tapaAlto, width: W, height: tapaAlto })
  })

  // ——— hilo con íconos ———
  const X = 76, AN = 300
  const parte = (t: string) => { y += 30; texto(t, X, y, F.s, 15, C.texto, { lh: 22.5 }); y += 22.5 }
  const capitulo = (ic: string, c: Color, fondo: Color, cuerpo: () => void) => {
    const top = y
    y += 12
    cuerpo()
    y += 34
    const bottom = y
    // El hilo va debajo de todo lo del capítulo: se inserta antes de lo que dibujó el cuerpo.
    ops.splice(idx, 0, (p, H) => p.drawLine({ start: { x: 44, y: H - top }, end: { x: 44, y: H - bottom }, thickness: 2, color: C.hilo, dashArray: [0.01, 4.5], lineCap: LineCapStyle.Round }))
    forma(circ(44, top + 30, 26), { fill: C.papel })
    forma(circ(44, top + 30, 20), { fill: fondo })
    icono(ic, 34, top + 20, 20, c)
  }
  let idx = 0
  const cap = (ic: string, c: Color, fondo: Color, cuerpo: () => void) => { idx = ops.length; capitulo(ic, c, fondo, cuerpo) }
  const h2 = (t: string) => { y += 5; texto(t, X, y, F.b, entra(t, F.b, 25, AN, -0.025), C.tinta, { lh: 28, tr: -0.025 }); y += 28 }
  const bajada = (t: string, c = C.texto, fuerte = C.tinta, size = 17) => { y += 6; y += parrafo(t, X, y, AN, F.r, F.s, size, c, fuerte) }

  parte('Lo que pasó')

  // Lluvia
  const L = r.lluvia
  if (L) cap('lluvia', C.lluvia, C.lluviaF, () => {
    h2(L.titulo)
    bajada(L.bajada)
    if (L.dias) {
      y += 16
      const mx = Math.max(1, ...L.dias.map((d) => d.mm)), col = (AN - 36) / 7
      L.dias.forEach((d, i) => {
        const x = X + i * (col + 6), llovio = d.mm >= 1, hb = llovio ? Math.max((d.mm / mx) * 52, 5) : 2, piso = y + 65
        const bw = col * 0.76
        caja(x + (col - bw) / 2, piso - hb, bw, hb, llovio ? Math.min(6, hb / 2) : 1, { fill: llovio ? C.lluvia : C.seco })
        texto(String(llovio ? Math.round(d.mm) : 0), x, piso - hb - 4 - 22, F.b, 15, llovio ? C.lluvia : C.secoN, { lh: 22, alinear: 'centro', ancho: col })
        texto(d.letra, x, piso + 6, F.m, 14, C.texto, { lh: 21, alinear: 'centro', ancho: col })
      })
      y += 92
    }
    if (L.nota) {
      y += 14
      const h = alto(L.nota, AN - 28, F.r, 16.5) + 20
      caja(X, y, AN, h, 14, { fill: C.lluviaF })
      parrafo(L.nota, X + 14, y + 10, AN - 28, F.r, F.s, 16.5, C.texto, C.tinta)
      y += h
    }
  })

  // Hacienda
  const HA = r.hacienda
  if (HA) cap('vaca', C.tinta, C.hueso, () => {
    h2(HA.titulo)
    const lineas = [...HA.lineas]
    if (lineas.length || HA.mal) {
      y += 6
      for (const l of lineas) y += parrafo(l, X, y, AN, F.r, F.s, 17, C.texto, C.tinta)
      if (HA.mal) y += parrafo(HA.mal, X, y, AN, F.s, F.s, 17, C.rojo, C.rojo)
    }
    if (HA.hembras + HA.machos) {
      y += 20
      const cw = (AN - 22) / 2, xm = X + cw + 22
      texto(`Hembras: ${HA.hembras.toLocaleString('es-AR')}`, X, y, F.s, 15, C.texto, { lh: 22.5, alinear: 'der', ancho: cw })
      texto(`Machos: ${HA.machos.toLocaleString('es-AR')}`, xm, y, F.s, 15, C.texto, { lh: 22.5 })
      y += 22.5 + 4
      const mx = Math.max(1, ...HA.filas.flat().map((f) => f.n))
      for (const [h, m] of HA.filas) {
        y += 12
        for (const [f, x, der] of [[h, X, true], [m, xm, false]] as const) {
          const num = f.n.toLocaleString('es-AR'), wn = ancho(num, F.b, 22, -0.02), wt = F.r.widthOfTextAtSize(f.nombre, 16.5)
          const x0 = der ? x + cw - wn - 5 - wt : x
          texto(num, x0, y, F.b, 22, C.tinta, { lh: 26, tr: -0.02 })
          texto(f.nombre, x0 + wn + 5, y + 1.5, F.r, 16.5, C.tinta, { lh: 26 })
          const bw = f.n ? Math.max((f.n / mx) * cw, 3) : 0
          if (bw && bw < 9) caja(der ? x + cw - bw : x, y + 32, bw, 14, bw / 2, { fill: der ? C.terra : C.macho })
          else if (bw) forma(der ? `M${x + cw - bw + 7} ${y + 32}H${x + cw - 2}A2 2 0 0 1 ${x + cw} ${y + 34}V${y + 44}A2 2 0 0 1 ${x + cw - 2} ${y + 46}H${x + cw - bw + 7}A7 7 0 0 1 ${x + cw - bw} ${y + 39}A7 7 0 0 1 ${x + cw - bw + 7} ${y + 32}Z`
            : `M${x + 2} ${y + 32}H${x + bw - 7}A7 7 0 0 1 ${x + bw} ${y + 39}A7 7 0 0 1 ${x + bw - 7} ${y + 46}H${x + 2}A2 2 0 0 1 ${x} ${y + 44}V${y + 34}A2 2 0 0 1 ${x + 2} ${y + 32}Z`,
          { fill: der ? C.terra : C.macho })
        }
        y += 46
      }
    }
    if (HA.otras) { y += 12; y += parrafo(HA.otras, X, y, AN, F.r, F.s, 16, C.texto, C.tinta) }
    const CA = HA.campos
    if (CA) {
      y += 26
      const w1 = texto(CA.titulo, X, y, F.s, 15, C.texto, { lh: 22.5 })
      if (CA.cambios) texto(` · contra ${CA.contra}`, X + w1, y, F.r, 15, C.texto, { lh: 22.5 })
      y += 22.5 + 6
      const mx = Math.max(1, ...CA.filas.map((f) => f.n))
      const colN = CA.cambios ? 40 : 48, colC = CA.cambios ? 44 : 0, gaps = CA.cambios ? 30 : 20, barra = AN - 104 - colN - colC - gaps
      for (const f of CA.filas) {
        texto(recorte(f.nombre, F.s, 16.5, 104), X, y, F.s, 16.5, C.tinta, { lh: 40 })
        const bw = Math.max((f.n / mx) * barra, 2)
        caja(X + 114, y + 14, bw, 12, Math.min(6, bw / 2), { fill: C.terra })
        texto(f.n.toLocaleString('es-AR'), X + 114 + barra + 10, y, F.b, 20, C.tinta, { lh: 40, alinear: 'der', ancho: colN, tr: -0.02 })
        if (CA.cambios) texto(f.cambio ? `${f.cambio > 0 ? '+' : '−'}${Math.abs(f.cambio).toLocaleString('es-AR')}` : '=', X + 114 + barra + 20 + colN, y, F.m, 15, C.texto, { lh: 40, alinear: 'der', ancho: colC })
        y += 40
      }
      for (const t of [CA.resto, CA.sin]) if (t) { y += 6; y += parrafo(t, X, y, AN, F.r, F.s, 16, C.texto, C.tinta) }
    }
  })

  // Plata
  const P = r.plata
  if (P) cap('plata', C.pasto, C.pastoF, () => {
    h2(P.titulo)
    if (P.bajada) bajada(P.bajada)
    y += 16
    const bw = (AN - 10) / 2, bh = 104
    const cajas: [string, number, number, boolean][] = [['Entró', P.entro, P.entroAntes, P.entro > 0], ['Gastaste', P.gasto, P.gastoAntes, false]]
    cajas.forEach(([t, n, antes, verde], i) => {
      const x = X + i * (bw + 10)
      caja(x, y, bw, bh, 18, verde ? { fill: C.pastoF } : { fill: C.blanco })
      if (!verde) caja(x + 0.5, y + 0.5, bw - 1, bh - 1, 17.5, { stroke: C.borde, sw: 1 })
      const c = verde ? C.pasto : C.tinta
      texto(t, x + 16, y + 14, F.s, 15, c, { lh: 22 })
      const monto = n ? plata(n) : '$0'
      texto(monto, x + 16, y + 38, F.b, entra(monto, F.b, 29, bw - 32, -0.03, 20), c, { lh: 32, tr: -0.03 })
      texto(`antes: ${antes ? plata(antes) : '$0'}`, x + 16, y + 72, F.r, 14.5, verde ? C.pasto : C.texto, { lh: 20 })
    })
    y += bh
    if (P.grandes) { y += 14; y += parrafo(P.grandes, X, y, AN, F.r, F.s, 17, C.texto, C.tinta) }
  })

  // Pendientes
  const PE = r.pendientes
  if (PE) {
    parte('Lo que quedó pendiente')
    cap('alerta', C.terra, C.terraF, () => {
      h2(PE.titulo)
      y += 16
      PE.items.forEach((it, i) => {
        if (i) y += 12
        const ht = alto(it.titulo, AN - 32, F.s, 17.5, 17.5 * 1.3), hd = alto(it.detalle, AN - 32, F.r, 15.5)
        const h = 14 + ht + 4 + hd + 14
        // La franja roja de la izquierda: la tarjeta en rojo y encima la blanca corrida 4 pt (como el borde interior de la muestra).
        caja(X, y, AN, h, 18, { fill: C.rojo })
        caja(X + 4, y, AN - 4, h, 18, { fill: C.blanco })
        caja(X + 0.5, y + 0.5, AN - 1, h - 1, 17.5, { stroke: C.borde, sw: 1 })
        parrafo(it.titulo, X + 16, y + 14, AN - 32, F.s, F.s, 17.5, C.tinta, C.tinta, 17.5 * 1.3)
        parrafo(it.detalle, X + 16, y + 14 + ht + 4, AN - 32, F.r, F.s, 15.5, C.texto, C.tinta)
        y += h
      })
      if (PE.mas) { y += 12; y += parrafo(PE.mas, X, y, AN, F.r, F.s, 16, C.texto, C.tinta) }
    })
  }

  // Lo que viene
  const V = r.viene, AT = r.atrasado
  if (V || AT) parte('Lo que viene')
  if (V?.alDia) cap('ok', C.pasto, C.pastoF, () => { h2(V.titulo); if (V.resto) bajada(V.resto) })
  else if (V) cap('cal', C.terra, C.terraF, () => {
    h2(V.titulo)
    if (V.hito) {
      y += 16
      const h = 86
      caja(X, y, AN, h, 18, { fill: C.blanco })
      caja(X + 0.5, y + 0.5, AN - 1, h - 1, 17.5, { stroke: C.borde, sw: 1 })
      caja(X + 15, y + 14, 70, 58, 13, { fill: C.papel })
      caja(X + 15, y + 14, 70, 58, 13, { stroke: C.terra, sw: 2 })
      texto(V.hito.dia, X + 15, y + 20, F.s, 13, C.terra, { lh: 15, alinear: 'centro', ancho: 70 })
      texto(String(V.hito.num), X + 15, y + 34, F.b, 31, C.tinta, { lh: 34, alinear: 'centro', ancho: 70, tr: -0.03 })
      texto(recorte(V.hito.que, F.b, 22, AN - 118), X + 102, y + 17, F.b, 22, C.tinta, { lh: 28, tr: -0.02 })
      texto(recorte(V.hito.detalle, F.r, 15.5, AN - 118), X + 102, y + 45, F.r, 15.5, C.texto, { lh: 23 })
      y += h
    }
    if (V.resto) { y += 14; y += parrafo(V.resto, X, y, AN, F.r, F.s, 17, C.texto, C.tinta) }
  })
  if (AT) cap('plata', C.terra, C.terraF, () => {
    h2(AT.titulo)
    bajada(AT.bajada)
    y += 4
    const mx = Math.max(AT.debes, AT.teDeben), barra = AN - 86 - 12
    // Sólo lo pactado en kilos: sin barras de $0 (lo dice la bajada).
    if (mx > 0) for (const [t, n, c] of [['Debés', AT.debes, C.terra], ['Te deben', AT.teDeben, C.pasto]] as const) {
      y += 10
      texto(t, X, y, F.r, 16, C.texto, { lh: 34 })
      const etiqueta = n ? plata(n) : '$0', min = F.b.widthOfTextAtSize(etiqueta, 17) + 24
      const bw = Math.min(barra, Math.max((n / mx) * barra, min))
      caja(X + 98, y, bw, 34, 10, { fill: n ? c : C.hueso })
      texto(etiqueta, X + 110, y, F.b, 17, n ? hex('#ffffff') : C.texto, { lh: 34 })
      y += 34
    }
  })

  // ——— cierre: quién anotó ———
  y += 6
  const G = r.gente, cx = 16, cw = W - 32, top = y
  const filas = G.personas.length
  const hBaj = alto(G.bajada, cw - 40, F.r, 15.5)
  const prox = `El próximo resumen te llega el **${r.proximo}**.`
  const hProx = alto(prox, cw - 68, F.r, 15.5, 24, F.b) + 24
  const hFilas = filas ? 12 + filas * 60 : 0
  const hMas = G.mas ? alto(G.mas, cw - 40, F.r, 15.5) + 8 : 0
  const ch = 22 + 31.5 + 2 + hBaj + hFilas + hMas + 16 + hProx + 20
  caja(cx, top, cw, ch, 24, { fill: C.blanco })
  caja(cx + 0.5, top + 0.5, cw - 1, ch - 1, 23.5, { stroke: C.borde, sw: 1 })
  y = top + 22
  texto(G.titulo, cx + 20, y, F.b, 21, C.tinta, { lh: 31.5, tr: -0.02 })
  y += 31.5 + 2
  y += parrafo(G.bajada, cx + 20, y, cw - 40, F.r, F.s, 15.5, C.texto, C.tinta)
  if (filas) {
    y += 12
    G.personas.forEach((p, i) => {
      const yl = y
      if (i) ops.push((pg, H) => pg.drawLine({ start: { x: cx + 20, y: H - yl }, end: { x: cx + cw - 20, y: H - yl }, thickness: 1, color: C.borde }))
      forma(circ(cx + 40, y + 30, 20), { fill: AVATAR[i % AVATAR.length] })
      texto((p.nombre[0] ?? '?').toUpperCase(), cx + 20, y + 10, F.b, 17, hex('#ffffff'), { lh: 40, alinear: 'centro', ancho: 40 })
      const wnom = texto(recorte(p.nombre, F.s, 17, 160), cx + 72, y + 9, F.s, 17, C.tinta, { lh: 21 })
      if (p.puesto) texto(recorte(` · ${p.puesto.toLowerCase()}`, F.r, 15, 200 - wnom), cx + 72 + wnom, y + 9, F.r, 15, C.texto, { lh: 21 })
      texto(recorte(p.detalle, F.r, 14, cw - 150), cx + 72, y + 31, F.r, 14, C.texto, { lh: 20 })
      texto(p.n.toLocaleString('es-AR'), cx + cw - 120, y + 10, F.b, 24, C.tinta, { lh: 40, alinear: 'der', ancho: 100, tr: -0.03 })
      y += 60
    })
  }
  if (G.mas) { y += 8; y += parrafo(G.mas, cx + 20, y, cw - 40, F.r, F.s, 15.5, C.texto, C.tinta) }
  y += 16
  caja(cx + 20, y, cw - 40, hProx, 14, { fill: C.papel })
  parrafo(prox, cx + 34, y + 12, cw - 68, F.r, F.b, 15.5, C.texto, C.tinta, 24)
  y = top + ch + 22

  // ——— página ———
  const H = Math.ceil(y)
  const page = pdf.addPage([W, H])
  for (const op of ops) op(page, H)
  pdf.setTitle(`Troppero · Resumen semanal · ${r.cuenta} · ${r.rango}`)
  pdf.setAuthor('Troppero')
  pdf.setSubject('Resumen semanal: lluvia, hacienda, plata, pendientes y lo que viene')
  return await pdf.save()
}
