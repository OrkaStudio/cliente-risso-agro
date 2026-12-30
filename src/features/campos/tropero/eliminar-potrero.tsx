import { useState } from 'react'
import { toast } from 'sonner'
import { BotonChico, BotonPrincipal } from '@/components/tropero/boton'
import { Icono } from '@/components/tropero/icono'
import { motivoDe, useAccion } from '@/components/tropero/use-accion'

/**
 * Eliminar un potrero vacío, abajo de todo en «Corregir el potrero» (30/12: a una clienta le quedó uno de 0 ha y no
 * tenía cómo sacarlo). Con animales, o si es el único del campo, dice qué hacer en vez de ofrecer el botón. El resto
 * (novedades, plata, tareas…) lo mira la base al momento de borrar, y el botón muestra el motivo.
 */
export function EliminarPotrero({ nombre, cabezas, unico, eliminar, alTerminar }: { nombre: string; cabezas: number; unico: boolean; eliminar: () => Promise<void>; alTerminar: () => void }) {
  const [seguro, setSeguro] = useState(false)
  const [motivo, setMotivo] = useState<string | null>(null)
  const accion = useAccion(
    async () => {
      setMotivo(null)
      try {
        await eliminar()
      } catch (e) {
        // «Tiene novedades cargadas…» no entra en el botón: queda escrito arriba. Sin señal, lo dice el botón.
        const m = motivoDe(e)
        if (!m) throw e
        setMotivo(m)
        return 'falta'
      }
      return () => toast.success(`Listo: eliminaste el ${nombre}`, { description: 'Si ocupaba lugar, quedó sin potrero: se lo sumás al de al lado con «Achicar o agrandar».' })
    },
    { sinListo: true, alTerminar },
  )
  const noSePuede = cabezas > 0 ? `Para eliminar el ${nombre}, primero pasá ${cabezas === 1 ? 'su animal' : `sus ${cabezas.toLocaleString('es-AR')} animales`} a otro potrero, desde Hacienda.` : unico ? `El ${nombre} es el único potrero del campo. Para eliminarlo, dibujá otro antes.` : null
  return (
    <section aria-label="Eliminar el potrero" className="border-t border-borde pt-4">
      {noSePuede ? (
        <p className="text-[14px] text-texto-suave">{noSePuede}</p>
      ) : seguro ? (
        <div className="flex flex-col gap-3">
          <p className="text-[14.5px] text-texto">
            <b>¿Eliminar el {nombre}?</b> No se recupera. Los demás potreros no cambian de número.
          </p>
          {motivo && (
            <p role="alert" className="text-[14.5px] font-semibold text-estado-problema-texto">
              {motivo}
            </p>
          )}
          <BotonPrincipal icono="Borrar" accion={accion} className="bg-estado-problema hover:bg-estado-problema-texto">
            Sí, eliminar el {nombre}
          </BotonPrincipal>
          <BotonChico type="button" className="self-center" disabled={accion.estado === 'cargando'} onClick={() => (setSeguro(false), setMotivo(null))}>
            No, dejarlo
          </BotonChico>
        </div>
      ) : (
        <button type="button" onClick={() => setSeguro(true)} className="flex h-12 w-full items-center justify-center gap-2 rounded-full border-[1.5px] border-estado-problema/40 bg-superficie px-4 text-[15px] font-bold text-estado-problema-texto transition-colors hover:border-estado-problema hover:bg-estado-problema-suave">
          <Icono nombre="Borrar" tamano={16} />
          Eliminar este potrero
        </button>
      )}
    </section>
  )
}
