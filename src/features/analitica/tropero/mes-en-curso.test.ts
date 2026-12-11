import { describe, expect, it } from 'vitest'
import { avisosParaMejorar, mesEnCurso, periodos, textosApretado, verbosDelMes, type Mes } from './plata'

// TRO-5 (PLA-01), opción 3 de Fran (11/12): las dos cifras de diciembre se quedan,
// cada una con un texto que dice qué mide.
describe('el mes de hoy en Plata', () => {
  const apretado = { mes: '2026-12', entra: 48_000_000, sale: 75_000_000, proximoIngreso: '2027-01-10' }

  it('si el mes apretado es el de hoy, dice que es lo que falta hasta fin de mes', () => {
    expect(textosApretado(apretado, '2026-12-11')).toEqual({
      titular: 'De acá a fin de diciembre',
      entra: 'Falta cobrar',
      sale: 'Falta pagar',
      falta: 'Falta cobrar $48,0M y pagar $75,0M',
    })
    // También con el mes solo (así lo pasa «Mes a mes»).
    expect(textosApretado(apretado, '2026-12').titular).toBe('De acá a fin de diciembre')
    // Sin nada para cobrar no dice «Falta cobrar $0».
    expect(textosApretado({ ...apretado, entra: 0 }, '2026-12-11').falta).toBe('Falta pagar $75,0M')
  })

  it('si el mes apretado es uno que viene, queda como estaba', () => {
    expect(textosApretado(apretado, '2026-11-03')).toEqual({ titular: 'Diciembre viene apretado', entra: 'Entra', sale: 'Sale', falta: null })
    expect(textosApretado(apretado).titular).toBe('Diciembre viene apretado')
  })

  it('el aviso de «Para mejorar» usa esos textos', () => {
    const base = { gordo: null, gastosAhora: new Map(), gastosAntes: new Map(), campos: [], periodo: periodos('2026-12-11')[0]! }
    const hoy = avisosParaMejorar({ ...base, apretado, hoy: '2026-12-11' })[0]!
    expect(hoy.tema).toBe('De acá a fin de diciembre')
    expect(hoy.titulo).toBe('Faltan $27,0M')
    expect(hoy.barras.map((b) => b.texto)).toEqual(['Falta cobrar', 'Falta pagar'])
    const viene = avisosParaMejorar({ ...base, apretado: { ...apretado, mes: '2027-03' }, hoy: '2026-12-11' })[0]!
    expect(viene.tema).toBe('Marzo viene apretado')
    expect(viene.barras.map((b) => b.texto)).toEqual(['Entra', 'Sale'])
  })

  it('en «Mes a mes», el mes de hoy va en presente y «en curso»; los cerrados, en pasado', () => {
    const meses: Mes[] = [
      { mes: '2026-11', entro: 1, salio: 2, futuro: false },
      { mes: '2026-12', entro: 58_000_000, salio: 75_300_000, futuro: false },
      { mes: '2027-01', entro: 3, salio: 1, futuro: true },
    ]
    const enCurso = mesEnCurso(meses)
    expect(enCurso).toBe('2026-12')
    expect(verbosDelMes(meses[0]!, enCurso)).toEqual({ entra: 'Entró', sale: 'Salió', queda: 'Quedó', marca: null, aclaracion: null })
    expect(verbosDelMes(meses[1]!, enCurso)).toEqual({ entra: 'Entra', sale: 'Sale', queda: 'Queda', marca: 'en curso', aclaracion: 'Con lo que falta hasta fin de mes' })
    expect(verbosDelMes(meses[2]!, enCurso)).toMatchObject({ entra: 'Entra', queda: 'Queda', marca: 'anotado' })
    expect(mesEnCurso([])).toBeNull()
  })
})
