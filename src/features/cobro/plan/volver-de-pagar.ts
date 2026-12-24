/**
 * Ir a Mercado Pago y volver. Antes de salir se guarda cómo estaba la cuenta: al volver
 * (`?volvio=1`) sólo se dice «Listo» si algo cambió de verdad, no porque ya estuviera al día.
 */
import { useEffect, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { useQueryClient } from '@tanstack/react-query'
import type { MiPlan } from './momento'

const CLAVE = 'troppero.antes-de-pagar'
type Antes = Pick<MiPlan, 'pagado_hasta' | 'mp_estado' | 'tarjeta_desde' | 'fundador_numero'>

export function recordarAntesDePagar(p: Antes) {
  sessionStorage.setItem(CLAVE, JSON.stringify({ pagado_hasta: p.pagado_hasta, mp_estado: p.mp_estado, tarjeta_desde: p.tarjeta_desde, fundador_numero: p.fundador_numero }))
}

export type Vuelta = 'nada' | 'pago' | 'tarjeta'

/** Qué cambió desde que salió a pagar. */
export function queCambio(antes: Antes | null, ahora: Antes): Vuelta {
  if (!antes) return 'nada'
  if (ahora.pagado_hasta && ahora.pagado_hasta !== antes.pagado_hasta) return 'pago'
  // La puso por primera vez, o la cambió.
  if (ahora.mp_estado === 'authorized' && ahora.tarjeta_desde !== antes.tarjeta_desde) return 'tarjeta'
  return 'nada'
}

function leer(): Antes | null {
  try {
    return JSON.parse(sessionStorage.getItem(CLAVE) ?? 'null') as Antes | null
  } catch {
    return null
  }
}

const TOPE_MS = 120_000

/** Mientras Mercado Pago avisa se pregunta cada 5 s, hasta dos minutos. */
export function useVolverDePagar(plan: MiPlan | null | undefined): { confirmando: boolean; pago: boolean; tarjeta: boolean; /** Ya lo era: el pago no se lo da. */ eraFundador: boolean; cerrar: () => void } {
  const [params, setParams] = useSearchParams()
  const qc = useQueryClient()
  const volvio = params.get('volvio') === '1'
  const [antes] = useState(leer)
  const [vencido, setVencido] = useState(false)
  const cambio = volvio && plan ? queCambio(antes, plan) : 'nada'
  const esperando = volvio && cambio === 'nada' && !vencido

  const cerrar = () => {
    sessionStorage.removeItem(CLAVE)
    const p = new URLSearchParams(params)
    p.delete('volvio')
    p.delete('pagar')
    setParams(p, { replace: true })
  }

  useEffect(() => {
    if (!esperando) return
    const preguntar = setInterval(() => {
      for (const k of ['mi-plan', 'estado-cuenta', 'pagos']) void qc.invalidateQueries({ queryKey: [k] })
    }, 5000)
    const tope = setTimeout(() => setVencido(true), TOPE_MS)
    return () => {
      clearInterval(preguntar)
      clearTimeout(tope)
    }
  }, [esperando, qc])

  return { confirmando: esperando, pago: cambio === 'pago', tarjeta: cambio === 'tarjeta', eraFundador: antes?.fundador_numero != null, cerrar }
}
