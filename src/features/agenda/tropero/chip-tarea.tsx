import { Tooltip } from '@base-ui/react/tooltip'
import { useNombres } from '@/features/empresa/use-nombres'
import { IconoTarea } from '@/features/tareas/fila-tarea'
import { usePuedeMarcar } from '@/features/tareas/hooks'
import { abierta, cuandoTarea, metaTarea, vencida, type Tarea } from '@/features/tareas/tareas'
import { cn } from '@/lib/utils'

/**
 * Una tarea en el calendario (10/12): ocre, con su ícono, para que no se confunda con la plata (rojo lo que debés,
 * verde lo que entra). La vencida, en ocre lleno, como el rojo lleno de lo vencido; la hecha, gris tachada. Al pasar
 * el mouse dice dónde y a quién le toca; al tocarla abre el día, donde está su «Listo».
 */
export function ChipTarea({ t, hoy, onAbrir }: { t: Tarea; hoy: string; onAbrir: () => void }) {
  const { nombreDe } = useNombres()
  const hecha = !abierta(t)
  const marca = usePuedeMarcar(t)
  const atrasada = vencida(t, hoy)
  const estado = hecha ? 'Hecha' : atrasada ? cuandoTarea(t, hoy) : 'Tarea'
  return (
    <Tooltip.Root>
      <Tooltip.Trigger
        type="button"
        onClick={onAbrir}
        aria-label={`Tarea${atrasada ? ' vencida' : hecha ? ' hecha' : ''}: ${t.descripcion}`}
        className={cn(
          'flex min-w-0 items-center gap-1.5 rounded-[8px] py-1 pr-2 pl-1.5 text-left transition-colors',
          // Con borde y sin relleno (Lau, 10/12: más aire): es algo para hacer, no plata. Vencida, el borde lleno de ocre.
          hecha ? 'text-texto-suave hover:bg-superficie-hundida' : atrasada ? 'border-[1.5px] border-estado-atencion bg-estado-atencion-suave/60 text-estado-atencion-texto hover:bg-estado-atencion-suave' : 'border-[1.5px] border-estado-atencion/45 bg-superficie text-estado-atencion-texto hover:border-estado-atencion',
        )}
      >
        <IconoTarea tamano={14} />
        <span className={cn('block min-w-0 truncate text-[13px] leading-tight font-semibold', hecha && 'line-through decoration-texto-suave/50', !hecha && !atrasada && 'text-texto')}>
          {t.descripcion}
        </span>
      </Tooltip.Trigger>
      <Tooltip.Portal>
        <Tooltip.Positioner side="right" sideOffset={10} collisionPadding={16} className="z-40">
          <Tooltip.Popup className="w-[290px] popup-suave rounded-[20px] border border-borde bg-superficie p-4 shadow-[0_18px_40px_-12px_rgba(19,27,22,0.35)]">
            <span className={cn('inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-[12.5px] font-bold', hecha ? 'bg-superficie-hundida text-texto-suave' : atrasada ? 'bg-estado-atencion text-superficie' : 'bg-estado-atencion-suave text-estado-atencion-texto')}>
              <IconoTarea tamano={14} />
              {estado}
            </span>
            <p className="mt-2 text-[16px] leading-snug font-bold text-texto">{t.descripcion}</p>
            <p className="mt-1 text-[14px] text-texto-suave">{metaTarea(t, hoy, nombreDe)}</p>
            <p className="mt-3 text-[13px] font-bold text-principal">{marca ? 'Tocá para marcarla hecha' : 'Tocá para ver el día'}</p>
          </Tooltip.Popup>
        </Tooltip.Positioner>
      </Tooltip.Portal>
    </Tooltip.Root>
  )
}
