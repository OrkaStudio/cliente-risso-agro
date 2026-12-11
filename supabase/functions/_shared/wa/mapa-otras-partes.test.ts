import { describe, expect, it } from 'vitest'
import { geometriaMapa, otrasPartesMapa, proyectarMapa, svgCroquis, svgMapa } from './mapa-svg.ts'
import type { MapaCampo } from './mapa.ts'

// Un campo con varias partes separadas (TASK-080): el croquis dibuja el contorno y cada parte aparte.
const cuadro = (lat: number, lng: number, lado = 0.01): [number, number][] => [[lat, lng], [lat, lng + lado], [lat - lado, lng + lado], [lat - lado, lng]]
const contorno = cuadro(-36, -59.3, 0.02)
const parte = cuadro(-36.1, -59.1, 0.02) // lejos del contorno: si no se cuenta, queda afuera de la imagen
const campo = (otrasPartes?: unknown): MapaCampo => ({
  id: 'c', nombre: 'La Porteña', contorno, otrasPartes,
  potreros: [{ id: 'p5', nombre: '5B', poligono: cuadro(-36.005, -59.295) }],
})
const poligonos = (svg: string) => svg.match(/<polygon /g)?.length ?? 0
const dentro = (extent: [number, number, number, number], pts: [number, number][]) =>
  pts.map(proyectarMapa).every(([x, y]) => x >= extent[0] && x <= extent[2] && y >= extent[1] && y <= extent[3])

describe('otras partes del campo', () => {
  it('se dibujan el contorno y la parte separada, y la imagen abarca las dos', () => {
    const geo = geometriaMapa(campo([parte]))!
    expect(geo.partes).toEqual([contorno, parte])
    expect(dentro(geo.extent, contorno)).toBe(true)
    expect(dentro(geo.extent, parte)).toBe(true)
    // Sin la parte, el mapa no llega hasta ella.
    expect(dentro(geometriaMapa(campo())!.extent, parte)).toBe(false)

    // Mismo estilo que el contorno: una forma más por parte.
    const croquis = svgCroquis(campo([parte]))!.svg, croquisSolo = svgCroquis(campo())!.svg
    expect(poligonos(croquis)).toBe(poligonos(croquisSolo) + 1)
    expect(croquis.match(/stroke-dasharray/g)?.length).toBe(2)
    const mapa = svgMapa(campo([parte]), '2026-12-09')!.svg, mapaSolo = svgMapa(campo(), '2026-12-09')!.svg
    expect(poligonos(mapa)).toBe(poligonos(mapaSolo) + 1)
    expect(mapa.match(/fill="none" stroke="#59645c" stroke-width="3.5"/g)?.length).toBe(2)
  })

  it('las partes inválidas se ignoran sin romper el mapa', () => {
    const invalidas = [null, 'x', [], [[-36, -59], [-36, -59.01]], [[-36, -59], ['a', 1], [-36.01, -59]], [[100, 0], [100, 1], [101, 1]], [[-36, -59], [-36, -59], [-36, -59]]]
    expect(otrasPartesMapa(invalidas)).toEqual([])
    expect(otrasPartesMapa([...invalidas, parte])).toEqual([parte])
    expect(otrasPartesMapa('no es lista')).toEqual([])
    expect(svgCroquis(campo(invalidas))!.svg).toBe(svgCroquis(campo())!.svg)
    expect(svgMapa(campo([...invalidas, parte]), '2026-12-09')!.svg).toBe(svgMapa(campo([parte]), '2026-12-09')!.svg)
  })

  it('una lista vacía deja el mapa igual que antes', () => {
    expect(svgCroquis(campo([]))!.svg).toBe(svgCroquis(campo())!.svg)
    expect(svgMapa(campo([]), '2026-12-09')!.svg).toBe(svgMapa(campo(), '2026-12-09')!.svg)
    expect(geometriaMapa(campo([]))!.extent).toEqual(geometriaMapa(campo())!.extent)
  })

  it('un campo con sólo partes dibujadas (sin potreros ni contorno) igual tiene mapa', () => {
    const soloPartes: MapaCampo = { id: 'c', nombre: 'La Porteña', otrasPartes: [contorno, parte], potreros: [] }
    const geo = geometriaMapa(soloPartes)!
    expect(geo).not.toBeNull()
    expect(dentro(geo.extent, parte)).toBe(true)
    expect(poligonos(svgCroquis(soloPartes)!.svg)).toBeGreaterThanOrEqual(2)
    expect(geometriaMapa({ ...soloPartes, otrasPartes: [[[0, 0]]] })).toBeNull()
  })
})
