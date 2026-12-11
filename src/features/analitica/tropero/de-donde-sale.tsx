import { useState } from 'react'
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion'
import { ChevronRight } from 'lucide-react'
import { Autor } from '@/components/tropero/autor'
import { PanelLateral } from '@/components/tropero/panel-lateral'
import type { MovimientoConDetalle } from '@/features/analitica/api'
import { useNombres } from '@/features/empresa/use-nombres'
import { cn } from '@/lib/utils'
import { conSigno, esIngreso, firmado, totalDe, type Origen } from './origen'

const fechaCorta = (ymd: string) => new Date(`${ymd}T12:00:00`).toLocaleDateString('es-AR', { day: 'numeric', month: 'short' }).replace('.', '')
const mayus = (s: string) => s.replace(/^./, (c) => c.toLocaleUpperCase('es-AR'))

/**
 * Las filas: qué fue, cuándo, en qué y de qué campo, quién lo cargó y por dónde, y el monto.
 * Con `onAbrir`, cada fila es un botón que abre el movimiento (la lista de Plata del celular, MOV-05).
 */
export function ListaMovimientos({ movs, onAbrir }: { movs: MovimientoConDetalle[]; onAbrir?: (m: MovimientoConDetalle) => void }) {
  const { autor } = useNombres()
  return (
    <ul className="divide-y divide-borde/70">
      {movs.map((m) => {
        const a = autor(m.created_by, m.canal, m.created_at)
        const que = mayus(m.descripcion || m.categoria?.nombre || (esIngreso(m) ? 'Ingreso' : 'Gasto'))
        const fila = (
          <>
            <span aria-hidden className={cn('w-1 shrink-0 self-stretch rounded-full', esIngreso(m) ? 'bg-plata-entra' : 'bg-plata-sale')} />
            <div className="min-w-0 flex-1">
              <p className="truncate text-[15px] font-semibold text-texto">{que}</p>
              <p className="flex min-w-0 items-center gap-x-2 text-[13px] text-texto-suave">
                <span className="shrink-0">{fechaCorta(m.fecha_cobro_pago ?? m.fecha_devengo)}</span>
                {m.categoria && m.descripcion && <span className="truncate">· {m.categoria.nombre}</span>}
                {m.campo && <span className="hidden truncate sm:inline">· {m.campo.nombre}</span>}
              </p>
              {/* La fecha de pago ya está arriba: el sello dice sólo quién y por dónde. */}
              {a && <Autor {...a} cuando={null} className="mt-1 text-[12.5px] text-texto-suave" />}
            </div>
            <span className={cn('shrink-0 text-[15px] font-bold tabular-nums', esIngreso(m) ? 'text-estado-bien-texto' : 'text-texto')}>{conSigno(firmado(m))}</span>
          </>
        )
        return (
          <li key={m.id}>
            {onAbrir ? (
              <button type="button" onClick={() => onAbrir(m)} aria-label={`${que}, ${conSigno(firmado(m))}: abrir`} className="-mx-2.5 flex min-h-11 w-[calc(100%+20px)] items-center gap-3 rounded-[12px] px-2.5 py-2.5 text-left transition-colors hover:bg-superficie-hundida">
                {fila}
                <ChevronRight size={18} strokeWidth={2.2} aria-hidden className="-mr-1 shrink-0 text-texto-suave" />
              </button>
            ) : (
              <div className="flex items-center gap-3 py-2.5">{fila}</div>
            )}
          </li>
        )
      })}
    </ul>
  )
}

/**
 * De dónde sale un número: la lista se abre en el lugar, debajo de lo que se tocó
 * (muestra B, Lau 07/12). Los primeros `max`, y el resto a un toque. Al pie, «Suman»
 * cierra con el número tocado.
 */
export function DeDondeSale({ origen, onCerrar, max = 6 }: { origen: Origen | null; onCerrar: () => void; max?: number }) {
  const reducir = useReducedMotion()
  return (
    <AnimatePresence initial={false}>
      {origen && (
        <motion.div
          key={origen.clave}
          initial={reducir ? false : { height: 0, opacity: 0 }}
          animate={{ height: 'auto', opacity: 1 }}
          exit={reducir ? { opacity: 0 } : { height: 0, opacity: 0 }}
          transition={{ duration: 0.28, ease: [0.22, 1, 0.36, 1] }}
          className="overflow-hidden"
        >
          <Contenido origen={origen} onCerrar={onCerrar} max={max} />
        </motion.div>
      )}
    </AnimatePresence>
  )
}

function Contenido({ origen, onCerrar, max }: { origen: Origen; onCerrar: () => void; max: number }) {
  const [todos, setTodos] = useState(false)
  const n = origen.movs.length
  const vistos = todos ? origen.movs : origen.movs.slice(0, max)
  return (
    <section aria-label={`De dónde sale: ${origen.titulo}`} className="mt-2 mb-1 rounded-[16px] bg-superficie-hundida/70 px-4 pt-2 pb-3">
      <div className="flex items-center justify-between gap-3 pt-1">
        <p className="min-w-0 truncate text-[12.5px] font-bold tracking-[0.04em] text-texto-suave uppercase">De dónde sale · {origen.titulo}</p>
        <button type="button" onClick={onCerrar} className="shrink-0 text-[13.5px] font-bold text-principal">
          Cerrar
        </button>
      </div>
      {n === 0 ? <p className="py-4 text-[14.5px] text-texto-suave">No hay movimientos pagados ni cobrados acá.</p> : <ListaMovimientos movs={vistos} />}
      {n > max && (
        <button type="button" onClick={() => setTodos((x) => !x)} className="py-2 text-[13.5px] font-bold text-principal">
          {todos ? 'Ver menos' : `Ver los ${n - max} que faltan`}
        </button>
      )}
      <p className="flex items-baseline justify-between gap-3 border-t-2 border-texto/80 pt-2.5 text-[14.5px] font-bold text-texto">
        <span>
          Suman{' '}
          <span className="font-semibold text-texto-suave">
            · {n} {n === 1 ? 'movimiento' : 'movimientos'}
          </span>
        </span>
        <span className="tabular-nums">{totalDe(origen)}</span>
      </p>
    </section>
  )
}

/**
 * De dónde sale un número, en un panel al costado (Lau, 10/12: abierto debajo de todo «es cualquier cosa»).
 * Cualquier número de Plata que se toque abre lo mismo: el título dice qué se tocó, la lista sus movimientos
 * (los primeros y el resto a un toque) y el pie «Suman» cierra con el mismo número. En el celular sube desde abajo.
 */
export function PanelDeDondeSale({ origen, onCerrar }: { origen: Origen | null; onCerrar: () => void }) {
  const [visto, setVisto] = useState<Origen | null>(origen)
  // Mientras se cierra, el panel sigue mostrando lo último (no queda vacío en la animación).
  if (origen && origen !== visto) setVisto(origen)
  const o = origen ?? visto
  const n = o?.movs.length ?? 0
  return (
    <PanelLateral
      abierto={!!origen}
      onCerrar={onCerrar}
      titulo={o ? mayus(o.titulo) : ''}
      bajada={o ? `De dónde sale · ${n} ${n === 1 ? 'movimiento' : 'movimientos'}` : undefined}
      pie={
        o ? (
          <p className="flex items-baseline justify-between gap-3 text-[16px] font-bold text-texto">
            <span>Suman</span>
            <span className="tabular-nums">{totalDe(o)}</span>
          </p>
        ) : null
      }
    >
      {o && (n === 0 ? <p className="py-4 text-[15px] text-texto-suave">No hay movimientos pagados ni cobrados acá.</p> : <ListaConMas key={o.clave} movs={o.movs} />)}
    </PanelLateral>
  )
}

function ListaConMas({ movs }: { movs: MovimientoConDetalle[] }) {
  const [todos, setTodos] = useState(false)
  const max = 12
  return (
    <>
      <ListaMovimientos movs={todos ? movs : movs.slice(0, max)} />
      {movs.length > max && (
        <button type="button" onClick={() => setTodos((x) => !x)} className="mt-2 inline-flex min-h-10 items-center rounded-full border-[1.5px] border-neutro-300 bg-superficie px-4 text-[14px] font-bold text-texto hover:bg-superficie-hundida">
          {todos ? 'Ver menos' : `Ver ${movs.length - max} más`}
        </button>
      )}
    </>
  )
}

/**
 * La única señal de «se abre» (Lau, 10/12: «poné una flecha»): el chevron › del
 * final de la fila, como en las listas del teléfono. Abierta, rota y toma el
 * color principal. Con menos movimiento, rota sin transición.
 */
export function Chevron({ abierto, className }: { abierto: boolean; className?: string }) {
  return (
    <span aria-hidden className={cn('grid size-7 shrink-0 place-items-center', abierto ? 'text-principal' : 'text-texto-suave', className)}>
      <ChevronRight size={18} strokeWidth={2.2} className={cn('transition-transform duration-[180ms] ease-out motion-reduce:transition-none', abierto && 'rotate-90')} />
    </span>
  )
}

/** «Ver de dónde sale ›» debajo del resultado grande: el número no es el botón, esto sí. */
export function VerDeDondeSale({ abierto, onTocar, etiqueta, className }: { abierto: boolean; onTocar: () => void; etiqueta: string; className?: string }) {
  return (
    <button
      type="button"
      onClick={onTocar}
      aria-expanded={abierto}
      aria-label={`${etiqueta}: ver de dónde sale`}
      className={cn('inline-flex min-h-11 items-center gap-0.5 rounded-[8px] text-[14.5px] font-bold text-principal focus-visible:outline-2 focus-visible:outline-principal', className)}
    >
      Ver de dónde sale
      <ChevronRight size={18} strokeWidth={2.2} aria-hidden className={cn('transition-transform duration-[180ms] ease-out motion-reduce:transition-none', abierto && 'rotate-90')} />
    </button>
  )
}
