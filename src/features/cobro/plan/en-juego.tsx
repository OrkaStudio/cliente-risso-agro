/**
 * La cuenta está por pausarse: una sola tarjeta con cuánto le queda y qué pierde (Lau, 29/12: «con un solo banner no
 * vamos a hacer que el usuario pague»). El fundador, su precio; el que no lo es, su campo (lo-que-tenes).
 */
import { cn } from '@/lib/utils'
import { PANEL } from './piezas'
import { pesos } from '../reglas'
import { Cuenta } from './cambio'
import { dolares, type MiPlan, type Periodo } from './momento'

/** Lo que paga con su lugar y lo que pagaría sin él. Es cierto siempre: no promete cuándo lo pierde. */
export function ConYSinLugar({ plan, periodo, etiquetas, className }: { plan: MiPlan; periodo: Periodo; /** En vez de lo que dice según si ya es fundador. */ etiquetas?: [ahora: string, despues: string]; className?: string }) {
  const anio = periodo === 'anio'
  const [ahora, despues] = etiquetas ?? (plan.fundador_numero !== null ? ['Con tu lugar', 'Sin tu lugar'] : ['Si pagás ahora', 'Si se pausa'])
  const [con, sin] = anio ? [plan.anual, plan.anual_lista] : [plan.mensual, plan.mensual_lista]
  const enPesos = con !== null && sin !== null
  const [a, b] = enPesos ? [con, sin] : anio ? [plan.anual_usd, plan.anual_lista_usd] : [plan.mensual_usd, plan.mensual_lista_usd]
  if (a >= b) return null
  const formato = enPesos ? pesos : (n: number) => `USD ${dolares(n)}`
  const monto = 'titulo-display mt-1.5 block text-[clamp(19px,6.6cqw,30px)] !leading-none font-normal whitespace-nowrap'
  return (
    <div className={cn(PANEL, '@container rounded-[18px] text-[#2a140a]', className)}>
      <div className="grid grid-cols-2 divide-x divide-[#eadfce] py-4 text-center text-[15px] leading-tight font-medium">
        <p>{ahora}<b className={cn(monto, 'text-principal')}><Cuenta valor={a} formato={formato} /></b><span className="mt-1.5 block text-[14px]">por {anio ? 'año' : 'mes'}</span></p>
        <p>{despues}<b className={monto}><Cuenta valor={b} formato={formato} /></b><span className="mt-1.5 block text-[14px]">por {anio ? 'año' : 'mes'}</span></p>
      </div>
    </div>
  )
}
