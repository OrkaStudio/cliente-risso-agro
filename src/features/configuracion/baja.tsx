import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { BotonPrincipal } from '@/components/tropero/boton'
import { useAccion } from '@/components/tropero/use-accion'
import { PanelLateral } from '@/components/tropero/panel-lateral'
import { useBaja, useDeshacerBaja, usePedirBaja } from './api'
import { useQueryClient } from '@tanstack/react-query'
import { cancelarSuscripcion, useMiPlan } from '@/features/cobro/api'
import { ResultadoCopia } from '@/features/cobro/pedir-copia'
import { usePedirCopia } from '@/features/cobro/use-pedir-copia'
import { BotonAccion } from '@/features/cobro/plan/hojas'
import { descuentoFundador, fecha as dia } from '@/features/cobro/plan/momento'
import { DibujoEstado } from '@/features/cobro/plan/dibujo-estado'
import { Estaciones } from '@/features/cobro/plan/estaciones'
import { SeCierra } from '@/features/cobro/plan/lo-que-tenes'
import { Aurora, CAJA, FilaPlan, Filas, PANEL, Pasos, RELIEVE, TuLugar } from '@/features/cobro/plan/piezas'
import { SuCampo } from '@/features/cobro/plan/su-campo'
import { useEmpresa } from '@/features/empresa/use-empresa'
import { cn } from '@/lib/utils'

/** La baja ya pedida: hasta cuándo se puede deshacer y cómo. Va en el Plan y en Tu cuenta. */
export function BajaPedida() {
  const { data: membresia } = useEmpresa()
  const baja = useBaja(membresia?.empresa_id)
  const deshacer = useDeshacerBaja()
  const navigate = useNavigate()
  const qc = useQueryClient()
  const accion = useAccion(
    async () => {
      await deshacer.mutateAsync(undefined)
      // Primero la pantalla nueva y después los datos: si no, se ve un instante la del plan.
      navigate('?tab=plan', { state: { anulada: true } })
      await Promise.all(['mi-plan', 'estado-cuenta', 'baja'].map((k) => qc.invalidateQueries({ queryKey: [k] })))
    },
    { sinListo: true },
  )
  const { data: plan } = useMiPlan()
  if (!baja.data) return null
  const hasta = baja.data.borrarDesde
  // La baja corta el cobro mensual: que lo sepa antes de tocar.
  const cortoElMes = plan?.plan === 'mensual' && !!plan.pagado_hasta && plan.metodo !== 'manual'
  return (
    <section aria-label="Baja" className="@container relative isolate overflow-hidden rounded-[24px] bg-[#e6dccd] text-center text-[#2a140a]">
      <Aurora tono="apagado" />
      <div className="grid gap-x-8 gap-y-4 px-4 pt-6 pb-5 @min-[760px]:grid-cols-2 @min-[760px]:items-center @min-[760px]:p-8">
        <div className="min-w-0">
          <DibujoEstado que="cancelado" numero={plan?.fundador_numero ?? null} periodo={plan?.plan === 'anual' ? 'anual' : 'mensual'} className="text-[10px] md:text-[12px]" />
          <h2 className="titulo-display mt-3 text-[31px] !leading-[1.04] text-balance max-[375px]:text-[27px] md:text-[38px]">Diste de baja tu cuenta</h2>
          <p className="mt-2 text-[16.5px] leading-snug font-medium text-balance">Te podés arrepentir hasta el {dia.diaMes(hasta)}</p>
          <Estaciones
            etiqueta="Qué pasa con tu cuenta"
            className={cn(PANEL, 'mt-5 rounded-[20px] px-2 py-4')}
            pasos={[
              { tipo: 'corte', titulo: 'Baja', texto: 'No se te cobra más' },
              { tipo: 'hoy', titulo: 'Hoy', texto: 'Seguís usando todo' },
              { tipo: 'mal', titulo: dia.corto(hasta), texto: 'Se borra todo' },
            ]}
          />
        </div>
        <div className="flex min-w-0 flex-col gap-4">
          <p className="titulo-display text-[22px] !leading-tight text-balance md:text-[25px]">Esto es lo que se borra</p>
          <SuCampo foto="min-h-[170px] md:min-h-[230px]" siNo={<SeCierra />} />
          <BotonPrincipal icono="Reintentar" className={RELIEVE} accion={accion}>Seguir con mi cuenta</BotonPrincipal>
          <p className="text-[15px] leading-snug font-medium text-balance">{cortoElMes ? 'Se anula la baja, no se borra nada y después reactivás tu plan mensual.' : 'Se anula la baja, no se borra nada y seguís como estabas.'}</p>
          <p className="text-[14px] leading-tight font-medium text-[#4a3a2c]">Trámite {baja.data.id}</p>
        </div>
      </div>
    </section>
  )
}

/**
 * Dar de baja: en chico y al final de Tu cuenta (Lau, 22/12). La ley pide que
 * se encuentre fácil, así que está siempre a la vista; antes de decidir dice qué pierde.
 */
export function DarDeBaja({ seccion }: { seccion: string }) {
  const qc = useQueryClient()
  const { data: membresia } = useEmpresa()
  const empresa = membresia?.empresa?.nombre ?? 'tu campo'
  const baja = useBaja(membresia?.empresa_id)
  const pedir = usePedirBaja(membresia?.empresa_id)
  const { data: plan } = useMiPlan()
  const copia = usePedirCopia(seccion)
  const [abierto, setAbierto] = useState(false)
  const [en30] = useState(() => new Date(Date.now() + 30 * 86_400_000).toISOString())
  const accion = useAccion(
    async () => {
      await pedir.mutateAsync(undefined)
      // Se cierra acá: con la baja pedida el botón se desmonta y el panel reaparecía al deshacerla.
      setAbierto(false)
      // Si no sale ahora, la suscripción la cancela el barrido programado de mp-cancelar.
      void cancelarSuscripcion().then(() => ['mi-plan', 'estado-cuenta'].forEach((k) => void qc.invalidateQueries({ queryKey: [k] })))
    },
    { sinListo: true },
  )
  if (baja.isLoading || baja.data) return null
  return (
    <>
      <button type="button" onClick={() => setAbierto(true)} className="min-h-11 self-center px-3.5 text-[14px] text-texto-suave underline decoration-texto-suave/40 underline-offset-[3px]">
        Dar de baja la cuenta
      </button>
      <PanelLateral
        abierto={abierto}
        onCerrar={() => setAbierto(false)}
        titulo={`¿Damos de baja ${empresa}?`}
        bajada={plan?.mp_estado === 'authorized' ? 'Si sólo querés cortar el cobro, alcanza con cancelar el plan.' : undefined}
        pie={
          <div className="flex flex-col gap-2.5">
            <BotonPrincipal icono="Siguiente" onClick={() => setAbierto(false)}>Seguir con mi cuenta</BotonPrincipal>
            <BotonAccion accion={accion}>Dar de baja la cuenta</BotonAccion>
          </div>
        }
      >
        <div className="flex flex-col gap-3">
          <section className={cn(CAJA, 'p-4')}>
            <Pasos
              pasos={[
                { titulo: 'Hoy', texto: 'No se te cobra nada más', hecho: true },
                { titulo: `Hasta el ${dia.diaMes(en30)}`, texto: 'Tu cuenta sigue activa y te podés arrepentir', hecho: true },
                { titulo: 'Después', texto: 'Se borra todo lo que cargaste, también lo de tu gente' },
              ]}
            />
          </section>
          {plan && (
            <TuLugar numero={plan.fundador_numero} titulo="Perdés tu lugar de fundador">
              Es el {descuentoFundador(plan)}% menos que pagás hoy
            </TuLugar>
          )}
          <Filas>
            <FilaPlan icono="Descargar" onClick={copia.pedir}>{copia.yendo ? 'Pidiendo…' : 'Pedinos tu copia en Excel'}</FilaPlan>
          </Filas>
          <ResultadoCopia tramite={copia.tramite} motivo={copia.motivo} className="px-1" />
        </div>
      </PanelLateral>
    </>
  )
}
