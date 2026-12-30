import { describe, expect, it } from 'vitest'
import { avisosDeObservacion, type ObservacionVigente } from './avisos-de-observacion'

const obs = (x: Partial<ObservacionVigente>): ObservacionVigente => ({ agua: null, pasto: null, electrico: null, cultivo: null, en_tratamiento: false, conteo: null, conteo_de: null, conteo_categoria: null, novedad: null, ...x })
const avisos = (x: Partial<ObservacionVigente>, cabezas = 308, hace = 0) => avisosDeObservacion(obs(x), { cabezas, hace, clave: 'p', marca: () => undefined })

describe('avisos de una recorrida', () => {
  it('contó las 150 vacas y después cargó 158 animales más: no falta nada', () =>
    expect(avisos({ conteo: 150, conteo_de: 150, conteo_categoria: 'vaca', novedad: '150 vacas en el potrero' }).map((a) => a.tipo)).toEqual(['novedad']))
  it('contó 147 de 150 vacas: faltan 3', () =>
    expect(avisos({ conteo: 147, conteo_de: 150, conteo_categoria: 'vaca' })[0]).toMatchObject({ titulo: 'Faltan 3', detalle: 'contó 147 de 150 vacas', nivel: 'atender' }))
  it('«Vacas abortadas» se dice con todas las letras y es para atender, aunque el potrero figure vacío', () => {
    for (const cabezas of [14, 0]) expect(avisos({ novedad: 'Vacas abortadas' }, cabezas)[0]).toMatchObject({ titulo: 'Vacas abortadas', nivel: 'atender', tipo: 'novedad' })
  })
  it('una novedad larga se corta en el título y queda entera abajo', () => {
    const larga = 'Una vaca caída al lado del bebedero, la levantamos pero sigue muy floja y no come'
    const [a] = avisos({ novedad: larga })
    expect(a!.titulo.length).toBeLessThanOrEqual(48)
    expect(a!.detalle).toBe(larga)
  })
  it('una nota común sigue siendo una nota', () => expect(avisos({ novedad: 'Todo bien' })[0]).toMatchObject({ titulo: 'Novedad', nivel: 'nota' }))
  it('«sin agua» con el agua ya resuelta no vuelve como novedad urgente', () => {
    const r = avisosDeObservacion(obs({ agua: 'seca', novedad: 'Bebedero sin agua' }), { cabezas: 10, hace: 0, clave: 'p', marca: (t) => (t === 'agua' ? { estado: 'resuelto', hace: 0 } : undefined) })
    expect(r.map((a) => a.nivel)).toEqual(['nota'])
  })
  it('sin animales, el agua deja de ser para hoy', () => expect(avisos({ agua: 'seca' }, 0)[0]).toMatchObject({ nivel: 'prevenir', urgencia: 11 }))
})
