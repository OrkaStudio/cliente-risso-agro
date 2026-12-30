/**
 * Ir a Mercado Pago y volver. Antes de salir se guarda cómo estaba la cuenta: al volver
 * (`?volvio=1`) sólo se dice «Listo» si algo cambió de verdad, no porque ya estuviera al día.
 */
import { useEffect, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { useQueryClient } from '@tanstack/react-query'
import type { MiPlan } from './momento'

const CLAVE = 'troppero.antes-de-pagar'
type Antes = Pick<MiPlan, 'empresa_id' | 'pagado_hasta' | 'mp_estado' | 'tarjeta_desde' | 'fundador_numero'> & { /** Fue sólo a dejar la tarjeta: hoy no paga nada. */ solo_tarjeta?: boolean }

export function recordarAntesDePagar(p: Antes, solo_tarjeta = false) {
  olvidarRevision()
  // En el teléfono y no en la pestaña: Mercado Pago puede volver en otra.
  localStorage.setItem(CLAVE, JSON.stringify({ empresa_id: p.empresa_id, pagado_hasta: p.pagado_hasta, mp_estado: p.mp_estado, tarjeta_desde: p.tarjeta_desde, fundador_numero: p.fundador_numero, solo_tarjeta }))
}

export type Vuelta = 'nada' | 'pago' | 'tarjeta'

/** Qué cambió desde que salió a pagar. */
export function queCambio(antes: Omit<Antes, 'empresa_id'> | null, ahora: Omit<Antes, 'empresa_id'>): Vuelta {
  if (!antes) return 'nada'
  if (ahora.pagado_hasta && ahora.pagado_hasta !== antes.pagado_hasta) return 'pago'
  // La puso por primera vez, o la cambió.
  if (ahora.mp_estado === 'authorized' && ahora.tarjeta_desde !== antes.tarjeta_desde) return 'tarjeta'
  return 'nada'
}

function leer(): Antes | null {
  try {
    return JSON.parse(localStorage.getItem(CLAVE) ?? 'null') as Antes | null
  } catch {
    return null
  }
}

const TOPE_MS = 120_000

/** Mientras Mercado Pago avisa se pregunta cada 5 s; después de dos minutos, cada 30. */
export function useVolverDePagar(plan: MiPlan | null | undefined): { confirmando: boolean; soloTarjeta: boolean; /** Pasaron los dos minutos y no llegó nada: puede no haber pagado. */ tarda: boolean; pago: boolean; tarjeta: boolean; /** Puso la primera, o volvió después de cancelar: no la cambió. */ tarjetaNueva: boolean; /** Ya lo era: el pago no se lo da. */ eraFundador: boolean; cerrar: () => void } {
  const [params, setParams] = useSearchParams()
  const qc = useQueryClient()
  const volvio = params.get('volvio') === '1'
  const [guardado] = useState(leer)
  // Lo de otra cuenta en el mismo teléfono no cuenta.
  const antes = guardado && plan && guardado.empresa_id === plan.empresa_id ? guardado : null
  const [vencido, setVencido] = useState(false)
  const cambio = volvio && plan ? queCambio(antes, plan) : 'nada'
  // No sabemos cómo estaba (volvió en otro navegador), pero ya está al día: no hay nada que esperar.
  const yaEsta = !antes && !!plan && (plan.estado === 'al_dia' || plan.mp_estado === 'authorized')
  const sinNoticias = volvio && !!plan && cambio === 'nada' && !yaEsta
  // La tarjeta quedó y el cobro sale enseguida: se sigue mirando hasta que entre.
  const [llegada] = useState(() => Date.now())
  const fin = plan?.pagado_hasta ?? plan?.prueba_hasta
  const porCobrar = cambio === 'tarjeta' && !!fin && new Date(fin).getTime() <= llegada

  const cerrar = () => {
    localStorage.removeItem(CLAVE)
    const p = new URLSearchParams(params)
    p.delete('volvio')
    p.delete('pagar')
    setParams(p, { replace: true })
  }

  useEffect(() => {
    if (!sinNoticias && !porCobrar) return
    const preguntar = setInterval(() => {
      for (const k of ['mi-plan', 'estado-cuenta', 'pagos']) void qc.invalidateQueries({ queryKey: [k] })
    }, vencido || porCobrar ? 30_000 : 5000)
    const tope = vencido || porCobrar ? undefined : setTimeout(() => setVencido(true), TOPE_MS)
    return () => {
      clearInterval(preguntar)
      clearTimeout(tope)
    }
  }, [sinNoticias, porCobrar, vencido, qc])

  // El «Listo» es una vez: al irse a otro apartado ya no vuelve, ni con «atrás» del navegador (Lau, 30/12).
  const visto = cambio === 'pago' || (cambio === 'tarjeta' && !porCobrar)
  useEffect(() => {
    if (visto) return () => localStorage.removeItem(CLAVE)
  }, [visto])

  return { confirmando: sinNoticias && !vencido, soloTarjeta: !!antes?.solo_tarjeta, tarda: sinNoticias && vencido, pago: cambio === 'pago', tarjeta: cambio === 'tarjeta', tarjetaNueva: cambio === 'tarjeta' && antes?.mp_estado !== 'authorized', eraFundador: antes?.fundador_numero != null, cerrar }
}

/**
 * La transferencia la aprueba una persona, horas o días después. Se guarda cómo estaba la cuenta mientras se revisaba:
 * apenas se aprueba, con la pantalla abierta o la próxima vez que entra, ve el «Listo» (antes no se enteraba).
 */
const REVISION = 'troppero.en-revision'
type EnRevision = Pick<MiPlan, 'empresa_id' | 'pagado_hasta' | 'fundador_numero'>
/** `visto`: el pago cuyo «Listo» ya vio. */
type Guardada = EnRevision & { visto?: string | null; /** Dejó la tarjeta en la prueba, que terminaba ese día. */ prueba?: string | null }
const olvidarRevision = () => {
  try {
    localStorage.removeItem(REVISION)
  } catch {
    // Sin permiso para guardar no hay nada que olvidar.
  }
}
function leerRevision(): Guardada | null {
  try {
    return JSON.parse(localStorage.getItem(REVISION) ?? 'null') as Guardada | null
  } catch {
    return null
  }
}

/** Se aprobó lo que estaba en revisión en esta misma cuenta: corrió la fecha hasta la que tiene pago. */
export function seAprobo(antes: EnRevision | null, ahora: EnRevision & Pick<MiPlan, 'estado'>): boolean {
  return !!antes && !!antes.empresa_id && antes.empresa_id === ahora.empresa_id && ahora.estado === 'al_dia' && !!ahora.pagado_hasta && ahora.pagado_hasta !== antes.pagado_hasta
}

/** Pasado el primer mes ya no es noticia: no se festeja un pago viejo. */
export function esElPrimero(prueba: string | null | undefined, pagado: string | null): boolean {
  return !prueba || (!!pagado && new Date(pagado).getTime() - new Date(prueba).getTime() < 40 * 86_400_000)
}

export function useRevision(plan: MiPlan | null | undefined): { aprobada: boolean; eraFundador: boolean; cerrar: () => void } {
  const qc = useQueryClient()
  const [, repasar] = useState(0)
  const espera = plan?.estado === 'en_revision'
  // Reservó con la tarjeta: el primer cobro sale solo, con la app cerrada, y ahí es fundador. Se entera al volver.
  const reservo = plan?.estado === 'prueba' && plan.mp_estado === 'authorized'
  const mirando = espera || reservo
  const antes = plan && !mirando ? leerRevision() : null
  // El festejo es una vez: si se va sin tocar nada, la próxima entra directo a su plan.
  const [yaVisto] = useState(() => leerRevision()?.visto ?? null)
  useEffect(() => {
    if (!mirando || !plan.empresa_id) return
    try {
      localStorage.setItem(REVISION, JSON.stringify({ empresa_id: plan.empresa_id, pagado_hasta: plan.pagado_hasta, fundador_numero: plan.fundador_numero, prueba: reservo ? plan.prueba_hasta : null }))
    } catch {
      // Sin lugar para guardarlo se entera igual si tiene la pantalla abierta.
    }
  }, [mirando, reservo, plan])
  const aprobada = !!plan && seAprobo(antes, plan) && yaVisto !== plan.pagado_hasta && esElPrimero(antes?.prueba, plan.pagado_hasta)
  const visto = aprobada ? plan.pagado_hasta : null
  useEffect(() => {
    const guardada = visto && leerRevision()
    if (!guardada) return
    try {
      localStorage.setItem(REVISION, JSON.stringify({ ...guardada, visto }))
    } catch {
      // Si no se puede guardar, a lo sumo lo ve de nuevo.
    }
  }, [visto])
  // La rechazaron: el próximo cobro del mes no es esta transferencia.
  const sobra = !!antes && !!plan && antes.empresa_id === plan.empresa_id && !aprobada && !(antes.prueba && plan.estado === 'pago_pendiente')
  useEffect(() => {
    if (sobra) olvidarRevision()
  }, [sobra])
  useEffect(() => {
    if (!espera) return
    const preguntar = () => {
      if (document.visibilityState !== 'visible') return
      for (const k of ['mi-plan', 'estado-cuenta', 'pagos', 'ultima-transferencia']) void qc.invalidateQueries({ queryKey: [k] })
    }
    const cada = setInterval(preguntar, 30_000)
    document.addEventListener('visibilitychange', preguntar)
    return () => {
      clearInterval(cada)
      document.removeEventListener('visibilitychange', preguntar)
    }
  }, [espera, qc])
  return { aprobada, eraFundador: antes?.fundador_numero != null, cerrar: () => (olvidarRevision(), repasar((n) => n + 1)) }
}

/** Con la pantalla abierta llega la hora de la pausa (o del cobro): se vuelve a pedir el plan. */
export function useAlVencer(plan: MiPlan | null | undefined): void {
  const qc = useQueryClient()
  useEffect(() => {
    const falta = [plan?.prueba_hasta, plan?.pagado_hasta, plan?.tope_para_pagar].flatMap((f) => (f ? [new Date(f).getTime() - Date.now()] : [])).filter((ms) => ms > 0)
    const ms = Math.min(...falta)
    // Un reloj más largo que unas semanas no entra en el navegador, y nadie deja la pantalla abierta tanto.
    if (!Number.isFinite(ms) || ms > 7 * 86_400_000) return
    const t = setTimeout(() => ['mi-plan', 'estado-cuenta'].forEach((k) => void qc.invalidateQueries({ queryKey: [k] })), ms + 1500)
    return () => clearTimeout(t)
  }, [plan, qc])
}
