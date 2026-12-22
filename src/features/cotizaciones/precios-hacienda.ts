import type { Gordo, MercadoCanuelas, RubroHacienda } from './api'

const NOMBRES: Record<RubroHacienda, string> = {
  NOVILLOS: 'Gordo',
  NOVILLITOS: 'Novillito',
  VAQUILLONAS: 'Vaquillona',
  VACAS: 'Vaca',
  TOROS: 'Toro',
  MEJ: 'MEJ',
}

const ORDEN = ['NOVILLOS', 'NOVILLITOS', 'VAQUILLONAS', 'VACAS', 'TOROS', 'MEJ'] as const

export type PrecioHacienda = {
  rubro: RubroHacienda
  nombre: string
  valor: number
  fecha: string
  fuente: string
  variacion: number | null
}

export function preciosHacienda(mercado: MercadoCanuelas | undefined, manual: Gordo | null | undefined) {
  const { novillo, remate, anterior } = mercado ?? {}
  const gordoManual = manual && (!novillo || manual.fecha >= novillo.fecha) ? manual : null
  const gordo = gordoManual ? { ...gordoManual, fuente: 'Cargado a mano' } : novillo
  const variacionDe = (rubro: RubroHacienda, valor: number) => {
    const anteriorValor = anterior?.cotizaciones.find((c) => c.rubro === rubro)?.valor
    return anteriorValor && anteriorValor > 0 ? (valor / anteriorValor - 1) * 100 : null
  }
  const precios = ORDEN.flatMap<PrecioHacienda>((rubro) => {
    if (rubro === 'NOVILLOS') {
      if (!gordo) return []
      return [{
        rubro,
        nombre: NOMBRES[rubro],
        valor: gordo.valor,
        fecha: gordo.fecha,
        fuente: gordo.fuente,
        variacion: !gordoManual && gordo.fecha === remate?.fecha ? variacionDe(rubro, gordo.valor) : null,
      }]
    }
    const cotizacion = remate?.cotizaciones.find((c) => c.rubro === rubro)
    if (!remate || !cotizacion) return []
    return [{
      rubro,
      nombre: NOMBRES[rubro],
      valor: cotizacion.valor,
      fecha: remate.fecha,
      fuente: remate.fuente,
      variacion: variacionDe(rubro, cotizacion.valor),
    }]
  })
  return { gordo, precios }
}
