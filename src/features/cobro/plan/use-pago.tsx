import { useState } from 'react'
import { Motivo, useAccion } from '@/components/tropero/use-accion'
import { pagarElAnio, suscribirme } from '../api'
import { HojaTransferencia } from './hojas'
import { numeros, type MiPlan, type Periodo } from './momento'
import { BotonPagar } from './piezas'
import { recordarAntesDePagar } from './volver-de-pagar'

/** Todo lo de pagar en un lugar: el período elegido, el botón y la hoja de la transferencia.
 *  El botón va directo a Mercado Pago, sin pedir el mail: distraía y, si no es el de su cuenta de ahí, rechaza el pago. */
export function usePago(plan: MiPlan, { alAnio, alMes, inicial = 'mes', grande = false }: { grande?: boolean; alAnio: string; alMes: string; inicial?: Periodo }) {
  const [periodo, setPeriodo] = useState<Periodo>(inicial)
  const [hoja, setHoja] = useState<'transferencia' | null>(null)

  const pagar = useAccion(
    async () => {
      const r = periodo === 'anio' ? await pagarElAnio() : await suscribirme()
      if ('error' in r) throw new Motivo(r.error)
      // Con días a favor deja la tarjeta y hoy no paga nada.
      const fin = plan.pagado_hasta ?? plan.prueba_hasta
      recordarAntesDePagar(plan, periodo !== 'anio' && !!fin && new Date(fin).getTime() > Date.now())
      window.location.assign(r.url)
    },
    { sinListo: true },
  )
  const texto = periodo === 'anio' ? alAnio : alMes

  return {
    periodo,
    setPeriodo,
    boton: <BotonPagar grande={grande} texto={texto} monto={numeros(plan, periodo).total} accion={pagar} />,
    abrirTransferencia: plan.transferencia && periodo === 'anio' ? () => setHoja('transferencia') : null,
    /** Elige el año y abre los datos, desde donde esté. */
    irATransferencia: plan.transferencia ? () => (setPeriodo('anio'), setHoja('transferencia')) : undefined,
    hojas: (
      <>
        <HojaTransferencia abierto={hoja === 'transferencia'} onCerrar={() => setHoja(null)} />
      </>
    ),
  }
}
