import { useState } from 'react'
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion'
import { Autor } from '@/components/tropero/autor'
import type { MovimientoConDetalle } from '@/features/analitica/api'
import { useNombres } from '@/features/empresa/use-nombres'
import { cn } from '@/lib/utils'
import { conSigno, esIngreso, firmado, totalDe, type Origen } from './origen'

const fechaCorta = (ymd: string) => new Date(`${ymd}T12:00:00`).toLocaleDateString('es-AR', { day: 'numeric', month: 'short' }).replace('.', '')
const mayus = (s: string) => s.replace(/^./, (c) => c.toLocaleUpperCase('es-AR'))

/** Las filas: qué fue, cuándo, en qué y de qué campo, quién lo cargó y por dónde, y el monto. */
function ListaMovimientos({ movs }: { movs: MovimientoConDetalle[] }) {
  const { autor } = useNombres()
  return (
    <ul className="divide-y divide-borde/70">
      {movs.map((m) => {
        const a = autor(m.created_by, m.canal, m.created_at)
        return (
          <li key={m.id} className="flex items-center gap-3 py-2.5">
            <span aria-hidden className={cn('w-1 shrink-0 self-stretch rounded-full', esIngreso(m) ? 'bg-plata-entra' : 'bg-plata-sale')} />
            <div className="min-w-0 flex-1">
              <p className="truncate text-[15px] font-semibold text-texto">{mayus(m.descripcion || m.categoria?.nombre || (esIngreso(m) ? 'Ingreso' : 'Gasto'))}</p>
              <p className="flex min-w-0 items-center gap-x-2 text-[13px] text-texto-suave">
                <span className="shrink-0">{fechaCorta(m.fecha_cobro_pago ?? m.fecha_devengo)}</span>
                {m.categoria && m.descripcion && <span className="truncate">· {m.categoria.nombre}</span>}
                {m.campo && <span className="hidden truncate sm:inline">· {m.campo.nombre}</span>}
              </p>
              {/* La fecha de pago ya está arriba: el sello dice sólo quién y por dónde. */}
              {a && <Autor {...a} cuando={null} className="mt-1 text-[12.5px] text-texto-suave" />}
            </div>
            <span className={cn('shrink-0 text-[15px] font-bold tabular-nums', esIngreso(m) ? 'text-estado-bien-texto' : 'text-texto')}>{conSigno(firmado(m))}</span>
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
