import { useState } from 'react'
import { Icono } from '@/components/tropero/icono'
import { AlquilerDialog } from '@/features/analitica/alquiler-dialog'
import { usePermiso } from '@/features/empresa/use-permiso'
import { useEstadoPuestaAPunto } from '@/features/guia/checklist'
import { lista } from './falta-alquiler-texto'

/**
 * Los campos alquilados que todavía no tienen su alquiler cargado (22/12, Grancar: «no veo lo de los alquileres»). El
 * formulario sólo se abría desde adentro de «Anotar un movimiento»: acá queda a la vista, a un toque y en ese campo.
 */
export function FaltaAlquiler({ empresaId, campoId }: { empresaId: string; campoId: string | null }) {
  const { carga } = usePermiso('plata')
  const estado = useEstadoPuestaAPunto()
  const [abierto, setAbierto] = useState(false)
  // La key cambia al abrir: el formulario arranca de cero.
  const [vez, setVez] = useState(0)
  const [campo, setCampo] = useState<string | undefined>()
  const faltan = (estado.data?.resumen.alquilerPendiente ?? []).filter((c) => !campoId || c.id === campoId)
  if (!carga) return null
  return (
    <>
      {faltan.length > 0 && (
        <section aria-labelledby="falta-alquiler" className="flex flex-wrap items-center gap-x-5 gap-y-3 rounded-[20px] border border-borde bg-superficie p-4 md:px-5">
          <span className="grid size-10 shrink-0 place-items-center rounded-full bg-trigo-100 text-trigo-800">
            <Icono nombre="Campos" tamano={16} />
          </span>
          <div className="min-w-[200px] flex-1">
            <h2 id="falta-alquiler" className="text-[16px] leading-snug font-bold text-texto">Falta cargar el alquiler de {lista(faltan.map((c) => c.nombre))}</h2>
            <p className="mt-0.5 text-[14px] text-texto-suave">En kilos, quintales, dólares o pesos. Cada pago queda en la Agenda.</p>
          </div>
          <button
            type="button"
            data-guia="analitica-alquiler"
            onClick={() => {
              setCampo(faltan.length === 1 ? faltan[0]!.id : undefined)
              setVez((v) => v + 1)
              setAbierto(true)
            }}
            className="inline-flex h-11 items-center gap-1.5 rounded-full bg-principal px-4 text-[14.5px] font-bold text-principal-texto hover:bg-terracota-600"
          >
            Cargar el alquiler
            <Icono nombre="Siguiente" tamano={16} />
          </button>
        </section>
      )}
      <AlquilerDialog key={vez} empresaId={empresaId} campoId={campo} open={abierto} onOpenChange={setAbierto} />
    </>
  )
}
