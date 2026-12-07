import { useEffect } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { AnimatePresence, motion } from 'framer-motion'
import { Autor } from '@/components/tropero/autor'
import { Icono } from '@/components/tropero/icono'
import { fmtCompact } from '@/features/analitica/compute'
import type { MovimientoConDetalle } from '@/features/analitica/api'
import { useNombres } from '@/features/empresa/use-nombres'
import { cn } from '@/lib/utils'
import { nombreMes } from './plata'

// Plata transparente (TASK-080, Lau ronda 8 A2: «los gráficos no dicen de dónde sale
// cada número»). Tocar un número muestra los movimientos que lo forman, sin salir de
// Plata. Sólo lo pagado o cobrado: lo pendiente vive en la Agenda.
//
// MUESTRAS: tres maneras de mostrarlo, elegibles con ?muestra=hoja|debajo|columna.

export type Muestra = 'hoja' | 'debajo' | 'columna'

export function useMuestra(): Muestra {
  const [q] = useSearchParams()
  const m = q.get('muestra')
  return m === 'debajo' || m === 'columna' ? m : 'hoja'
}

/** Un número de Plata y los movimientos que lo forman. */
export type Origen = { clave: string; titulo: string; bajada: string; movs: MovimientoConDetalle[] }

const esIngreso = (m: MovimientoConDetalle) => m.tipo === 'ingreso'
const firmado = (m: MovimientoConDetalle) => (esIngreso(m) ? 1 : -1) * Number(m.monto)
const conSigno = (n: number) => `${n >= 0 ? '+' : '−'}${fmtCompact(Math.abs(n))}`
const fechaCorta = (ymd: string) => new Date(`${ymd}T12:00:00`).toLocaleDateString('es-AR', { day: 'numeric', month: 'short' }).replace('.', '')
const mayus = (s: string) => s.replace(/^./, (c) => c.toLocaleUpperCase('es-AR'))

const ordenar = (ms: MovimientoConDetalle[]) => [...ms].sort((a, b) => (b.fecha_cobro_pago ?? '').localeCompare(a.fecha_cobro_pago ?? '') || Number(b.monto) - Number(a.monto))

/** Los orígenes de cada número de Plata, sobre lo realizado del período (`doce`). */
export const origenes = {
  entro: (doce: MovimientoConDetalle[], periodo: string): Origen => ({ clave: 'entro', titulo: 'Lo que entró', bajada: periodo, movs: ordenar(doce.filter(esIngreso)) }),
  salio: (doce: MovimientoConDetalle[], periodo: string): Origen => ({ clave: 'salio', titulo: 'Lo que salió', bajada: periodo, movs: ordenar(doce.filter((m) => !esIngreso(m))) }),
  resultado: (doce: MovimientoConDetalle[], periodo: string): Origen => ({ clave: 'resultado', titulo: 'Todo lo que entró y salió', bajada: periodo, movs: ordenar(doce) }),
  categoria: (doce: MovimientoConDetalle[], nombre: string, periodo: string): Origen => ({
    clave: `cat:${nombre}`,
    titulo: nombre,
    bajada: `Gastos de ${periodo}`,
    movs: ordenar(doce.filter((m) => !esIngreso(m) && (m.categoria?.nombre ?? 'Sin categoría') === nombre)),
  }),
  campo: (doce: MovimientoConDetalle[], campoId: string, nombre: string, periodo: string): Origen => ({ clave: `campo:${campoId}`, titulo: nombre, bajada: periodo, movs: ordenar(doce.filter((m) => m.campo_id === campoId)) }),
  actividad: (doce: MovimientoConDetalle[], key: string, nombre: string, periodo: string): Origen => ({ clave: `act:${key}`, titulo: nombre, bajada: periodo, movs: ordenar(doce.filter((m) => (m.actividad ?? 'sin') === key)) }),
  mes: (todos: MovimientoConDetalle[], ym: string): Origen => ({
    clave: `mes:${ym}`,
    titulo: `${mayus(nombreMes(ym))} ${ym.slice(0, 4)}`,
    bajada: 'Lo que entró y salió ese mes',
    movs: ordenar(todos.filter((m) => m.estado === 'liquidado' && m.fecha_cobro_pago?.slice(0, 7) === ym)),
  }),
}

/** El total de un origen, como lo dice el número que se tocó. */
export const totalDe = (o: Origen) => {
  const todosIngreso = o.movs.every(esIngreso)
  const todosGasto = o.movs.every((m) => !esIngreso(m))
  const suma = o.movs.reduce((s, m) => s + firmado(m), 0)
  return todosIngreso || todosGasto ? fmtCompact(Math.abs(suma)) : conSigno(suma)
}

/** Las filas: qué fue, cuándo, de qué campo, quién lo cargó y por dónde, y el monto. */
export function ListaMovimientos({ movs, max, compacta = false }: { movs: MovimientoConDetalle[]; max?: number; compacta?: boolean }) {
  const { autor } = useNombres()
  const vistos = max ? movs.slice(0, max) : movs
  if (movs.length === 0) return <p className="py-4 text-[14.5px] text-texto-suave">No hay movimientos pagados ni cobrados acá.</p>
  return (
    <ul className="divide-y divide-borde/70">
      {vistos.map((m) => {
        const a = autor(m.created_by, m.canal, m.created_at)
        return (
          <li key={m.id} className={cn('flex items-center gap-3', compacta ? 'py-2.5' : 'py-3')}>
            <span aria-hidden className={cn('w-1 shrink-0 self-stretch rounded-full', esIngreso(m) ? 'bg-plata-entra' : 'bg-plata-sale')} />
            <div className="min-w-0 flex-1">
              <p className="truncate text-[15px] font-semibold text-texto">{mayus(m.descripcion || m.categoria?.nombre || (esIngreso(m) ? 'Ingreso' : 'Gasto'))}</p>
              <p className="flex min-w-0 items-center gap-x-2 text-[13px] text-texto-suave">
                <span className="shrink-0">{fechaCorta(m.fecha_cobro_pago ?? m.fecha_devengo)}</span>
                {m.categoria && m.descripcion && <span className="truncate">· {m.categoria.nombre}</span>}
                {m.campo && <span className="hidden truncate sm:inline">· {m.campo.nombre}</span>}
              </p>
              {a && <Autor {...a} cuando={null} className="mt-1 text-[12.5px] text-texto-suave" />}
            </div>
            <span className={cn('shrink-0 text-[15px] font-bold tabular-nums', esIngreso(m) ? 'text-estado-bien-texto' : 'text-texto')}>{conSigno(firmado(m))}</span>
          </li>
        )
      })}
      {max && movs.length > max && <li className="py-2.5 text-[13.5px] font-semibold text-texto-suave">Y {movs.length - max} más</li>}
    </ul>
  )
}

/** El pie: que la cuenta cierra con el número tocado, y cuántos son. */
function Suman({ origen }: { origen: Origen }) {
  return (
    <p className="flex items-baseline justify-between gap-3 border-t-2 border-texto/80 pt-2.5 text-[14.5px] font-bold text-texto">
      <span>
        Suman <span className="font-semibold text-texto-suave">· {origen.movs.length} {origen.movs.length === 1 ? 'movimiento' : 'movimientos'}</span>
      </span>
      <span className="tabular-nums">{totalDe(origen)}</span>
    </p>
  )
}

/** Muestra A, compu: un panel que entra por la derecha. Celular: una hoja que sube. */
export function HojaOrigen({ origen, onCerrar, celular = false }: { origen: Origen | null; onCerrar: () => void; celular?: boolean }) {
  useEffect(() => {
    if (!origen) return
    const k = (e: KeyboardEvent) => e.key === 'Escape' && onCerrar()
    window.addEventListener('keydown', k)
    return () => window.removeEventListener('keydown', k)
  }, [origen, onCerrar])
  return (
    <AnimatePresence>
      {origen && (
        <motion.div key="fondo" className="fixed inset-0 z-[70] bg-tinta/25" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={onCerrar}>
          <motion.aside
            role="dialog"
            aria-label={`De dónde sale: ${origen.titulo}`}
            onClick={(e) => e.stopPropagation()}
            initial={celular ? { y: '100%' } : { x: '100%' }}
            animate={celular ? { y: 0 } : { x: 0 }}
            exit={celular ? { y: '100%' } : { x: '100%' }}
            transition={{ type: 'spring', stiffness: 420, damping: 40 }}
            className={cn(
              'absolute flex flex-col bg-superficie shadow-[0_0_40px_rgba(19,27,22,0.18)]',
              celular ? 'inset-x-0 bottom-0 max-h-[82dvh] rounded-t-[24px]' : 'inset-y-0 right-0 w-[440px] max-w-full',
            )}
          >
            {celular && <span aria-hidden className="mx-auto mt-2.5 h-1 w-10 rounded-full bg-borde" />}
            <header className="flex items-start gap-3 border-b border-borde px-5 pt-4 pb-3.5">
              <div className="min-w-0 flex-1">
                <p className="text-[12.5px] font-bold tracking-[0.04em] text-texto-suave uppercase">De dónde sale</p>
                <p className="titulo-display truncate text-[22px] leading-tight text-texto">{origen.titulo}</p>
                <p className="text-[13.5px] text-texto-suave">{origen.bajada}</p>
              </div>
              <span className="titulo-display pt-4 text-[22px] text-texto tabular-nums">{totalDe(origen)}</span>
              <button type="button" onClick={onCerrar} aria-label="Cerrar" className="-mr-2 grid size-10 shrink-0 place-items-center rounded-full text-texto-suave hover:bg-superficie-hundida">
                <Icono nombre="Cerrar" tamano={16} />
              </button>
            </header>
            <div className="min-h-0 flex-1 overflow-y-auto px-5">
              <ListaMovimientos movs={origen.movs} />
            </div>
            <footer className="px-5 pt-1 pb-5">
              <Suman origen={origen} />
            </footer>
          </motion.aside>
        </motion.div>
      )}
    </AnimatePresence>
  )
}

/** Muestra B: la lista se abre en el lugar, debajo de lo que se tocó. */
export function DebajoOrigen({ origen, onCerrar, max = 6 }: { origen: Origen | null; onCerrar: () => void; max?: number }) {
  return (
    <AnimatePresence initial={false}>
      {origen && (
        <motion.div key={origen.clave} initial={{ height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }} exit={{ height: 0, opacity: 0 }} transition={{ duration: 0.28, ease: [0.22, 1, 0.36, 1] }} className="overflow-hidden">
          <div className="mt-2 mb-1 rounded-[16px] bg-superficie-hundida/70 px-4 pt-2 pb-3">
            <div className="flex items-center justify-between gap-3 pt-1">
              <p className="text-[12.5px] font-bold tracking-[0.04em] text-texto-suave uppercase">De dónde sale · {origen.titulo}</p>
              <button type="button" onClick={onCerrar} className="text-[13.5px] font-bold text-principal">
                Cerrar
              </button>
            </div>
            <ListaMovimientos movs={origen.movs} max={max} compacta />
            <Suman origen={origen} />
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  )
}

/** Muestra C, compu: una columna fija al costado con todos los movimientos del período; tocar un número la filtra. */
export function ColumnaOrigen({ origen, todos, onCerrar, rango }: { origen: Origen | null; todos: Origen; onCerrar: () => void; rango: string }) {
  const o = origen ?? todos
  return (
    <aside className="sticky top-4 flex max-h-[calc(100dvh-2rem)] flex-col rounded-[22px] border border-borde bg-superficie">
      <header className="border-b border-borde px-5 pt-4 pb-3">
        <p className="text-[12.5px] font-bold tracking-[0.04em] text-texto-suave uppercase">De dónde salen los números</p>
        {origen ? (
          <p className="mt-1.5 flex items-center gap-2">
            <span className="inline-flex h-8 min-w-0 items-center gap-2 rounded-full bg-principal px-3.5 text-[14px] font-bold text-principal-texto">
              <span className="truncate">{origen.titulo}</span>
              <button type="button" onClick={onCerrar} aria-label="Ver todos" className="-mr-1.5 grid size-6 place-items-center rounded-full hover:bg-white/20">
                <Icono nombre="Cerrar" tamano={16} />
              </button>
            </span>
          </p>
        ) : (
          <p className="mt-1 text-[14px] text-texto-suave">Tocá cualquier número y acá quedan sólo sus movimientos.</p>
        )}
      </header>
      <div className="min-h-0 flex-1 overflow-y-auto px-5">
        <ListaMovimientos movs={o.movs} compacta />
      </div>
      <footer className="flex flex-col gap-3 px-5 pt-1 pb-4">
        <Suman origen={o} />
        <Link to={`/analitica/movimientos?rango=${rango}`} className="inline-flex items-center gap-1.5 text-[14px] font-bold text-principal">
          Abrir en Movimientos <Icono nombre="Siguiente" tamano={16} />
        </Link>
      </footer>
    </aside>
  )
}

/** Muestra C, celular: una pantalla de Plata con la lista, y «Volver» a los números. */
export function PantallaOrigen({ origen, onVolver }: { origen: Origen; onVolver: () => void }) {
  return (
    <div className="flex flex-col gap-4 px-4 pt-[calc(var(--enc,0px)+12px)] pb-[calc(var(--barra,0px)+24px)]">
      <button type="button" onClick={onVolver} className="inline-flex h-10 w-fit items-center gap-1.5 rounded-full border-[1.5px] border-borde bg-superficie pr-4 pl-3 text-[14.5px] font-bold text-texto">
        <span className="rotate-180"><Icono nombre="Siguiente" tamano={16} /></span> Plata
      </button>
      <div>
        <p className="text-[12.5px] font-bold tracking-[0.04em] text-texto-suave uppercase">De dónde sale</p>
        <div className="flex items-end justify-between gap-3">
          <p className="titulo-display text-[26px] leading-tight text-texto">{origen.titulo}</p>
          <p className="titulo-display text-[26px] leading-tight text-texto tabular-nums">{totalDe(origen)}</p>
        </div>
        <p className="text-[13.5px] text-texto-suave">{origen.bajada}</p>
      </div>
      <div className="rounded-[20px] border border-borde bg-superficie px-4 pb-3">
        <ListaMovimientos movs={origen.movs} />
        <Suman origen={origen} />
      </div>
    </div>
  )
}

/** Lo que se puede tocar: el número subrayado suave, para que se note que abre algo. */
export const TOCABLE = 'cursor-pointer rounded-[6px] decoration-current/35 decoration-dotted underline-offset-4 hover:underline focus-visible:outline-2 focus-visible:outline-principal'
