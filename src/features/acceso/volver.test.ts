import { describe, expect, it } from 'vitest'
import { conVolver, destinoSeguro, volverDe } from './volver'

describe('destinoSeguro (TRA-04)', () => {
  it('acepta las rutas de la app, con su búsqueda y su ancla', () => {
    expect(destinoSeguro('/agenda')).toBe('/agenda')
    expect(destinoSeguro('/hacienda/123')).toBe('/hacienda/123')
    expect(destinoSeguro('/agenda?filtro=cheque#hoy')).toBe('/agenda?filtro=cheque#hoy')
    expect(destinoSeguro('/campo/plata')).toBe('/campo/plata')
  })

  it('no sale a otro dominio', () => {
    expect(destinoSeguro('https://otro.com/agenda')).toBeNull()
    expect(destinoSeguro('//otro.com/agenda')).toBeNull()
    expect(destinoSeguro('/\\otro.com')).toBeNull()
    expect(destinoSeguro('javascript:alert(1)')).toBeNull()
    expect(destinoSeguro('agenda')).toBeNull()
    expect(destinoSeguro('/\totro.com')).toBeNull()
    expect(destinoSeguro('/\n/otro.com')).toBeNull()
  })

  it('no vuelve al Inicio ni a las pantallas de entrar', () => {
    expect(destinoSeguro('/')).toBeNull()
    expect(destinoSeguro('/login')).toBeNull()
    expect(destinoSeguro('/login/codigo')).toBeNull()
    expect(destinoSeguro('/registro')).toBeNull()
    expect(destinoSeguro('/invitacion/abc')).toBeNull()
    expect(destinoSeguro('/cambie-de-numero')).toBeNull()
    // Una ruta que sólo empieza parecido sí vale.
    expect(destinoSeguro('/loginx')).toBe('/loginx')
  })

  it('descarta lo vacío y lo demasiado largo', () => {
    expect(destinoSeguro(null)).toBeNull()
    expect(destinoSeguro(undefined)).toBeNull()
    expect(destinoSeguro('')).toBeNull()
    expect(destinoSeguro(`/agenda?x=${'a'.repeat(600)}`)).toBeNull()
  })

  it('resuelve los «..» dentro de la app', () => {
    expect(destinoSeguro('/hacienda/../agenda')).toBe('/agenda')
  })
})

describe('volverDe y conVolver', () => {
  it('ida y vuelta por la dirección de entrar', () => {
    const ruta = conVolver('/login', '/agenda?filtro=cheque')
    expect(ruta).toBe('/login?volver=%2Fagenda%3Ffiltro%3Dcheque')
    expect(volverDe(ruta.slice(ruta.indexOf('?')))).toBe('/agenda?filtro=cheque')
  })

  it('sin a dónde volver, la ruta queda limpia', () => {
    expect(conVolver('/login', null)).toBe('/login')
    expect(volverDe('')).toBeNull()
    expect(volverDe('?volver=https%3A%2F%2Fotro.com')).toBeNull()
  })
})
