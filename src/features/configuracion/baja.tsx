import { useState } from 'react'
import { toast } from 'sonner'
import { BotonPrincipal } from '@/components/tropero/boton'
import { useAccion } from '@/components/tropero/use-accion'
import { PanelLateral } from '@/components/tropero/panel-lateral'
import { useBaja, useDeshacerBaja, usePedirBaja } from './api'
import { useQueryClient } from '@tanstack/react-query'
import { cancelarSuscripcion, useMiPlan } from '@/features/cobro/api'
import { ResultadoCopia } from '@/features/cobro/pedir-copia'
import { usePedirCopia } from '@/features/cobro/use-pedir-copia'
import { BotonAccion } from '@/features/cobro/plan/hojas'
import { dolares, fecha as dia } from '@/features/cobro/plan/momento'
import { CAJA, Etiqueta, FilaPlan, Filas, Pasos, SUAVE, TuLugar } from '@/features/cobro/plan/piezas'
import { useEmpresa } from '@/features/empresa/use-empresa'
import { cn } from '@/lib/utils'

const fecha = (iso: string) => new Date(iso).toLocaleDateString('es-AR', { day: 'numeric', month: 'long', year: 'numeric' })

/** La baja ya pedida: hasta cuándo se puede deshacer y cómo. Va en el Plan y en Tu cuenta. */
export function BajaPedida() {
  const { data: membresia } = useEmpresa()
  const baja = useBaja(membresia?.empresa_id)
  const deshacer = useDeshacerBaja(membresia?.empresa_id)
  const accion = useAccion(
    async () => {
      await deshacer.mutateAsync(undefined)
      return () => toast.success('Listo: seguís con Troppero', { description: 'Deshiciste la baja. Si pagabas por mes, volvé a suscribirte en Plan.' })
    },
    { sinListo: true },
  )
  if (!baja.data) return null
  return (
    <section aria-label="Baja" className={cn(CAJA, 'flex flex-col gap-3.5 p-4')}>
      <div>
        <Etiqueta tono="problema">Baja pedida</Etiqueta>
        <h2 className="mt-3 font-heading text-[19px] leading-tight font-extrabold tracking-[-0.015em] text-texto">Te podés arrepentir hasta el {fecha(baja.data.borrarDesde)}</h2>
        <p className={cn(SUAVE, 'mt-1')}>Hasta ese día tu cuenta sigue activa y no se te cobra nada. Después se borra lo que cargaste. Trámite {baja.data.id}.</p>
      </div>
      <BotonPrincipal icono="Reintentar" accion={accion}>Seguir con mi cuenta</BotonPrincipal>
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
        bajada={plan?.mp_estado === 'authorized' ? 'Si sólo querés cortar el cobro, alcanza con dejar de pagar.' : undefined}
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
              Volver sale USD {dolares(plan.mensual_lista_usd)}, no USD {dolares(plan.mensual_usd)}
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
