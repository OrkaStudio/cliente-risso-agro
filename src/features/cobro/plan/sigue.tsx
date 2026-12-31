/**
 * Se arrepintió de la baja (Lau, 31/12: «debemos pensar qué pasa si toca el botón»): qué quedó como estaba y qué le
 * falta hacer. La baja corta el cobro mensual, así que ése lo tiene que reactivar.
 */
import { useNavigate } from 'react-router-dom'
import { BotonPrincipal } from '@/components/tropero/boton'
import { useEmpresa } from '@/features/empresa/use-empresa'
import { cn } from '@/lib/utils'
import { Credencial } from './dibujo-estado'
import { Estaciones, type Estacion } from './estaciones'
import { fecha, type MiPlan, type Momento } from './momento'
import { Aurora, BotonBlanco, PANEL, RELIEVE } from './piezas'
import { SuCampo } from './su-campo'

const ANULADA: Estacion = { tipo: 'hecho', titulo: 'La baja', texto: 'Quedó anulada' }

const HOY: Estacion = { tipo: 'hoy', titulo: 'Hoy', texto: 'Seguís usando todo' }

/** Una frase corta; lo demás lo dicen los pasos (Lau, 31/12: «más simple y visual»). */
function queSigue(plan: MiPlan, momento: Momento): { texto: string; falta?: string; pasos?: Estacion[]; otro?: string } {
  if (momento === 'dejo_de_pagar' && plan.pagado_hasta)
    return { texto: 'Sólo falta reactivar tu plan mensual', falta: 'Reactivar mi plan', pasos: [ANULADA, HOY, { tipo: 'pausa', titulo: fecha.corto(plan.pagado_hasta), texto: 'Se pausa si no lo reactivás' }] }
  if (momento === 'pausada' || momento === 'vencido' || momento === 'no_salio')
    return { texto: 'Sólo falta el pago', falta: 'Pagar mi plan', pasos: [ANULADA, { tipo: 'pausa', titulo: 'Hoy', texto: momento === 'pausada' ? 'Está en pausa' : 'Falta el pago' }, { tipo: 'marca', titulo: 'Cuando pagues', texto: 'Volvés a usar todo' }] }
  if ((momento === 'prueba' || momento === 'ultimos_dias') && plan.prueba_hasta)
    return { texto: 'Tu prueba gratis sigue igual', otro: 'Ver los planes', pasos: [ANULADA, HOY, { tipo: 'dia', titulo: fecha.corto(plan.prueba_hasta), texto: 'Termina la prueba' }] }
  if ((momento === 'al_dia_anio' || momento === 'por_vencer') && plan.pagado_hasta)
    return { texto: 'Tu año ya está pago', otro: 'Ver mi plan', pasos: [ANULADA, HOY, { tipo: 'dia', titulo: fecha.cortoAnio(plan.pagado_hasta), texto: 'Termina tu plan' }] }
  return { texto: 'Tu plan sigue igual que antes', otro: 'Ver mi plan' }
}

export function SeguisConTroppero({ plan, momento, inicio, verPlan }: { plan: MiPlan; momento: Momento; inicio: string; verPlan: () => void }) {
  const navigate = useNavigate()
  const { data: membresia } = useEmpresa()
  const q = queSigue(plan, momento)
  return (
    <section aria-label="Anulaste la baja" className="@container relative isolate overflow-hidden rounded-[24px] bg-[#f3d9c2] text-center text-[#2a140a]">
      <Aurora />
      <div className="grid gap-x-8 gap-y-5 px-4 pt-7 pb-5 @min-[760px]:grid-cols-2 @min-[760px]:items-center @min-[760px]:p-8">
        <div className="min-w-0">
          <Credencial empresa={membresia?.empresa?.nombre ?? 'Tu campo'} dice={momento === 'pausada' ? 'Falta el pago' : 'Sigue activa'} className="text-[11px] md:text-[13px]" />
          <h2 className="titulo-display mt-7 text-[31px] !leading-[1.04] text-balance max-[375px]:text-[27px] md:text-[38px]">Seguís con Troppero</h2>
          <p className="mx-auto mt-2.5 max-w-[420px] text-[18px] leading-snug font-medium text-balance md:text-[20px]">{q.texto}</p>
        </div>
        <div className="flex min-w-0 flex-col gap-3">
          <SuCampo foto="min-h-[170px] md:min-h-[210px]" enPausa={momento === 'pausada'} />
          {q.pasos && <Estaciones etiqueta="Qué sigue" className={cn(PANEL, 'rounded-[20px] px-2 py-4')} pasos={q.pasos} />}
          {q.falta ? (
            <BotonPrincipal icono="Siguiente" className={RELIEVE} onClick={verPlan}>{q.falta}</BotonPrincipal>
          ) : (
            <>
              <BotonPrincipal icono="Siguiente" className={RELIEVE} onClick={() => navigate(inicio)}>Ir al inicio</BotonPrincipal>
              <BotonBlanco onClick={verPlan}>{q.otro}</BotonBlanco>
            </>
          )}
        </div>
      </div>
    </section>
  )
}
