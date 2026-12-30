import { BotonChico } from '@/components/tropero/boton'
import { useOnline } from '@/lib/use-online'
import { cn } from '@/lib/utils'
import { BAJADA, TARJETA } from './sistema'

/** Cuando algo no se pudo traer y no hay nada bajado: se dice, en vez de mostrar un cero o un «no existe». */
export function SinDatos({ que, cargando, onProbar }: { que: string; cargando: boolean; onProbar: () => void }) {
  const online = useOnline()
  return (
    <section role="status" className={cn(TARJETA, 'flex flex-col items-start gap-3 p-4')}>
      <p className="text-[15px] font-semibold text-texto">{online ? `No pudimos traer ${que}` : `Sin señal no podemos mostrar ${que}`}</p>
      <p className={BAJADA}>{online ? 'Probá de nuevo en un momento.' : 'Aparece sola cuando vuelva la señal.'}</p>
      {online && (
        <BotonChico type="button" onClick={onProbar} disabled={cargando}>
          Probar de nuevo
        </BotonChico>
      )}
    </section>
  )
}
