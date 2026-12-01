import { describe, expect, it } from 'vitest'
import { svgCroquis } from './mapa-svg.ts'
import type { MapaCampo } from './mapa.ts'

// La leyenda del croquis que manda el bot (TASK-077): se lee en el teléfono y habla como el productor.
const cuadro = (x: number, y: number): [number, number][] => [[-36 - y, -59.3 + x], [-36 - y, -59.29 + x], [-36.01 - y, -59.29 + x], [-36.01 - y, -59.3 + x]]
const campo = (obs: Record<string, MapaCampo['potreros'][number]['ultimaObservacion']>): MapaCampo => ({
  id: 'c', nombre: 'La Porteña',
  potreros: [
    { id: 'p5', nombre: '5B', poligono: cuadro(0, 0), cabezas: 15, ultimaObservacion: obs['5B'] ?? null },
    { id: 'p7', nombre: '7B', poligono: cuadro(0.01, 0), cabezas: 0, ultimaObservacion: obs['7B'] ?? null },
  ],
})

describe('svgCroquis', () => {
  it('sin satélite y con el total en palabras', () => {
    const { svg } = svgCroquis(campo({}), undefined, '2026-11-30')!
    expect(svg).not.toMatch(/<image|arcgis/)
    // Dos píldoras: «15 cabezas» y «2 potreros».
    expect(svg).toMatch(/>15<\/tspan>.*> cabezas</)
    expect(svg).toMatch(/>2<\/tspan>.*> potreros</)
  })
  it('el potrero elegido va en el título y en terracota', () => {
    const { svg } = svgCroquis(campo({}), 'p5', '2026-11-30')!
    expect(svg).toMatch(/font-size="84"[^>]*>5B</)
    expect(svg).toContain('>La Porteña<')
    expect(svg).toContain('#b85c2e')
  })
  it('novedades del último mes, sin repetir el potrero y con «hace N días»', () => {
    const { svg } = svgCroquis(campo({
      '5B': { fecha: '2026-11-13', agua: null, electrico: null, novedad: 'Falta agua en el potrero 5B.' },
      '7B': { fecha: '2026-11-29', agua: 'baja', electrico: 'cortado', novedad: 'molino no anda' },
    }), undefined, '2026-11-30')!
    expect(svg).toContain('>Novedades<')
    expect(svg).toContain('>Falta agua<')
    expect(svg).not.toContain('en el potrero 5B')
    expect(svg).toContain('Poca agua, eléctrico cortado y molino no anda')
    expect(svg).toContain('Potrero 5B · hace 17 días')
    expect(svg).toContain('Potrero 7B · ayer')
    // El ícono dice qué pasó: gota para el agua.
    expect(svg).toContain('#3f86b8')
    // Lo más nuevo primero.
    expect(svg.indexOf('molino no anda')).toBeLessThan(svg.indexOf('Falta agua'))
  })
  it('un aviso de hace más de un mes no se muestra como si fuera de hoy', () => {
    const { svg } = svgCroquis(campo({ '5B': { fecha: '2026-08-20', agua: 'baja', electrico: null, novedad: null } }), undefined, '2026-11-30')!
    expect(svg).not.toContain('>Novedades<')
    expect(svg).not.toContain('Poca agua')
  })
})
