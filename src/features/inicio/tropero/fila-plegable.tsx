import { useId, useState, type ReactNode } from 'react'
import { ChevronRight } from 'lucide-react'
import { cn } from '@/lib/utils'

/**
 * La fila de Inicio y de Hoy (Lau eligió la opción B el 10/12): ícono, qué es, el dato y el monto, y la flecha ›.
 * Se toca la fila y abre debajo lo que se hace (el botón principal y los demás). Lo que dice la fila no se repite
 * al abrirla. Es la misma pieza en la compu y en el celular, para todo lo que hay que atender.
 */
export function FilaPlegable({
  icono,
  iconoClase,
  titulo,
  meta,
  metaClase,
  monto,
  montoClase,
  celu = false,
  largo,
  children,
}: {
  icono: ReactNode
  iconoClase: string
  titulo: ReactNode
  meta?: ReactNode
  metaClase?: string
  monto?: string | null
  montoClase?: string
  celu?: boolean
  /** El título entero, cuando puede ser largo (una novedad escrita a mano, AGE-05): va en dos renglones, sin
   *  salirse del ancho, y entero al pasar el mouse. Sin esto, en la compu es un renglón y en el celular los que hagan falta. */
  largo?: string
  /** Lo que se hace, adentro. Sin nada que hacer, la fila no se abre. */
  children?: ReactNode
}) {
  const [abierta, setAbierta] = useState(false)
  const id = useId()
  const cabeza = (
    <>
      <span className={cn('grid shrink-0 place-items-center', celu ? 'size-9 rounded-full' : 'size-10 rounded-[12px]', iconoClase)}>{icono}</span>
      <span className="min-w-0 flex-1">
        <span title={largo} className={cn('block text-[15px] leading-snug font-semibold text-texto', largo ? 'line-clamp-2 break-words' : !celu && 'truncate')}>
          {titulo}
        </span>
        {meta && <span className={cn('block text-[13.5px] text-texto-suave', metaClase)}>{meta}</span>}
      </span>
      {monto && <span className={cn('t-cifra shrink-0 text-[18px] font-bold', montoClase ?? 'text-texto')}>{monto}</span>}
    </>
  )
  // En la compu, todas las filas con el mismo alto: las de «Para atender» quedan a la par de «Lo que se cargó» (Lau, 11/12).
  if (!children) return <div className={cn('flex items-center gap-3', celu ? 'min-h-11 py-3' : 'min-h-[74px] px-5 py-3')}>{cabeza}</div>
  return (
    <div>
      <button
        type="button"
        aria-expanded={abierta}
        aria-controls={id}
        onClick={() => setAbierta((x) => !x)}
        className={cn('group flex w-full items-center gap-3 text-left transition-colors hover:bg-superficie-hundida/50', celu ? 'min-h-11 py-3' : 'min-h-[74px] px-5 py-3')}
      >
        {cabeza}
        <Flecha abierta={abierta} />
      </button>
      {abierta && (
        <div id={id} className={cn('flex flex-wrap items-center gap-2 pb-3.5', celu ? 'pl-12' : 'pr-5 pl-[72px]')}>
          {children}
        </div>
      )}
    </div>
  )
}

/** La flecha que dice «esto se abre»: gira al abrir (sin animación si se pidió menos movimiento). */
export function Flecha({ abierta = false, className }: { abierta?: boolean; className?: string }) {
  return (
    <span aria-hidden className={cn('grid size-7 shrink-0 place-items-center text-texto-suave transition-transform motion-reduce:transition-none', abierta && 'rotate-90 text-principal', className)}>
      <ChevronRight className="size-[18px]" strokeWidth={2.2} />
    </span>
  )
}

/** Las primeras y «Ver N más», que abre ahí mismo (Lau, 10/12: sin vaciar el panel de al lado). */
export function ConMas<T>({ items, primeras = 4, render, className }: { items: T[]; primeras?: number; render: (x: T) => ReactNode; className?: string }) {
  const [todas, setTodas] = useState(false)
  const resto = items.length - primeras
  return (
    <div className="flex flex-1 flex-col">
      <ul className={cn('divide-y divide-borde', className)}>{(todas ? items : items.slice(0, primeras)).map(render)}</ul>
      {resto > 0 && (
        <div className="mt-auto flex justify-center border-t border-borde py-3">
          <button type="button" aria-expanded={todas} onClick={() => setTodas((x) => !x)} className="inline-flex min-h-10 items-center rounded-full border-[1.5px] border-neutro-300 bg-superficie px-4 text-[14px] font-bold text-texto hover:bg-superficie-hundida">
            {todas ? 'Ver menos' : `Ver ${resto} más`}
          </button>
        </div>
      )}
    </div>
  )
}
