import { useEffect, useId, useRef, useState, type ReactNode } from 'react'
import { ChevronRight } from 'lucide-react'
import { cn } from '@/lib/utils'
import { numerosDePagina } from './paginas'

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
  franja,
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
  /** La raya de la izquierda en «Para atender»: qué tan urgente es (muestra C, Lau 15/12). */
  franja?: 'problema' | 'atencion' | 'aviso'
  /** Lo que se hace, adentro. Sin nada que hacer, la fila no se abre. */
  children?: ReactNode
}) {
  const [abierta, setAbierta] = useState(false)
  const id = useId()
  const fila = useRef<HTMLDivElement>(null)
  // Al abrir, si la fila queda cortada dentro de la lista de alto fijo, la lista se corre para mostrarla entera.
  useEffect(() => {
    if (!abierta) return
    const r = requestAnimationFrame(() => fila.current?.scrollIntoView({ block: 'nearest', behavior: 'smooth' }))
    return () => cancelAnimationFrame(r)
  }, [abierta])
  const cabeza = (
    <>
      <span className={cn('relative grid shrink-0 place-items-center', celu ? 'size-9 rounded-full' : 'size-10 rounded-[12px]', iconoClase)}>{icono}</span>
      <span className="min-w-0 flex-1">
        {/* Un solo renglón también en el celular (Lau, 13/12): lo largo se corta con «…». El monto va en este renglón
            (Lau, 14/12): así el de abajo —quién, por dónde y cuándo— tiene todo el ancho y el nombre no se corta. */}
        <span className="flex min-w-0 items-baseline gap-2">
          <span className="min-w-0 flex-1 truncate text-[15px] leading-snug font-semibold text-texto">{titulo}</span>
          {monto && <span className={cn('t-cifra shrink-0 text-[17px] leading-none font-bold', montoClase ?? 'text-texto')}>{monto}</span>}
        </span>
        {meta && <span className={cn('mt-0.5 block truncate text-[13.5px] text-texto-suave', metaClase)}>{meta}</span>}
      </span>
    </>
  )
  // En la compu, todas las filas con el mismo alto: las de «Para atender» quedan a la par de «Lo que se cargó» (Lau, 11/12).
  const raya = franja && (
    <span aria-hidden className={cn('absolute top-2.5 bottom-2.5 left-1.5 w-1 rounded-full', franja === 'problema' ? 'bg-estado-problema' : franja === 'atencion' ? 'bg-estado-atencion' : 'bg-borde')} />
  )
  if (!children) return <div className={cn('relative flex items-center gap-3', celu ? 'min-h-11 py-3' : 'min-h-[74px] px-5 py-3')}>{raya}{cabeza}</div>
  return (
    <div ref={fila} className={cn('relative', abierta && 'bg-superficie-hundida/40')}>
      {raya}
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

/**
 * De a `porPagina`, con los números de página abajo (Lau, 13/12: la tarjeta no se estira; «1, 2, 3» y se pasa ahí
 * mismo). Con muchas páginas se ven la primera, la última y las de al lado de la actual.
 */
export function Paginada<T>({ items, porPagina = 4, render, className, minAlto }: { items: T[]; porPagina?: number; render: (x: T) => ReactNode; className?: string; minAlto?: string }) {
  const [pagina, setPagina] = useState(0)
  const paginas = Math.max(1, Math.ceil(items.length / porPagina))
  const actual = Math.min(pagina, paginas - 1)
  return (
    <div className="flex flex-1 flex-col">
      {/* El alto no cambia al abrir una fila: lo abierto se desliza adentro y la tarjeta de al lado no se mueve (Lau, 15/12). */}
      <ul className={cn('divide-y divide-borde', minAlto, className)}>{items.slice(actual * porPagina, actual * porPagina + porPagina).map(render)}</ul>
      {paginas > 1 && <Paginador actual={actual} paginas={paginas} onIr={setPagina} />}
    </div>
  )
}

export function Paginador({ actual, paginas, onIr }: { actual: number; paginas: number; onIr: (p: number) => void }) {
  const flecha = 'grid size-9 place-items-center rounded-full text-texto-suave hover:bg-superficie-hundida disabled:opacity-30'
  return (
    <nav aria-label="Páginas" className="mt-auto flex items-center justify-center gap-1 border-t border-borde py-2.5">
      <button type="button" aria-label="Página anterior" disabled={actual === 0} onClick={() => onIr(actual - 1)} className={flecha}>
        <ChevronRight className="size-[18px] rotate-180" strokeWidth={2.2} />
      </button>
      {numerosDePagina(actual, paginas).map((p, i) =>
        p === '…' ? (
          <span key={`s${i}`} className="w-6 text-center text-texto-suave">…</span>
        ) : (
          <button
            key={p}
            type="button"
            aria-label={`Página ${p + 1}`}
            aria-current={p === actual ? 'page' : undefined}
            onClick={() => onIr(p)}
            className={cn('grid size-9 place-items-center rounded-full text-[14px] font-bold tabular-nums', p === actual ? 'bg-principal text-principal-texto' : 'text-texto hover:bg-superficie-hundida')}
          >
            {p + 1}
          </button>
        ),
      )}
      <button type="button" aria-label="Página siguiente" disabled={actual === paginas - 1} onClick={() => onIr(actual + 1)} className={flecha}>
        <ChevronRight className="size-[18px]" strokeWidth={2.2} />
      </button>
    </nav>
  )
}
