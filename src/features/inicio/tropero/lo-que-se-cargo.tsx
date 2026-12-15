import { useEffect, useId, useRef, useState } from 'react'
import { Autor } from '@/components/tropero/autor'
import { Icono } from '@/components/tropero/icono'
import { useNombres } from '@/features/empresa/use-nombres'
import { hoyLocal } from '@/lib/fecha'
import { cn } from '@/lib/utils'
import { porDia, type Cargado, type Destino, type Tono } from '../lo-cargado'
import { botonFila } from './boton-fila'
import { FichaPlata } from './ficha-plata'
import { ALTO_LISTA } from './alto-lista'
import { Flecha, Paginador } from './fila-plegable'

const TONO: Record<Tono, string> = {
  hacienda: 'bg-principal-suave text-principal',
  mal: 'bg-estado-problema-suave text-estado-problema-texto',
  plata: 'bg-estado-bien-suave text-estado-bien-texto',
  lluvia: 'bg-acento/30 text-acento-texto',
  campo: 'bg-superficie-hundida text-texto-suave',
}
const PRIMERAS = 4
const TODAS = 30

/**
 * «Lo que se cargó» (Lau eligió la muestra C, 07/12): lo que entró a la cuenta, por día, con el sello de quién, cuándo
 * y por dónde, y lo nuevo desde la visita anterior marcado. Cada fila lleva a su lugar.
 */
export function LoQueSeCargo({ filas, anterior, yo, onIr, celu = false, cargando = false }: { filas: Cargado[]; anterior: string | null; yo: string | null; onIr: (d: Destino) => void; celu?: boolean; cargando?: boolean }) {
  const { autor } = useNombres()
  const [pagina, setPagina] = useState(0)
  const hoy = hoyLocal()
  // De a 4, con páginas abajo (Lau, 13/12): la tarjeta no se estira.
  const lista = filas.slice(0, TODAS)
  const paginas = Math.max(1, Math.ceil(lista.length / PRIMERAS))
  const actual = Math.min(pagina, paginas - 1)
  const visibles = lista.slice(actual * PRIMERAS, actual * PRIMERAS + PRIMERAS)
  const pad = celu ? 'px-4' : 'px-6'
  if (cargando) return <div className={cn('flex flex-col gap-3 py-5', pad)} aria-busy>{[0, 1, 2].map((i) => <span key={i} className="h-10 animate-pulse rounded-[12px] bg-superficie-hundida" />)}</div>
  if (!filas.length)
    return (
      <div className={cn('flex items-center gap-4 py-5', pad)}>
        <span className="grid size-11 shrink-0 place-items-center rounded-full bg-superficie-hundida text-texto-suave">
          <Icono nombre="Asistente" />
        </span>
        <p className="text-[14px] text-texto-suave">Lo que se mande por WhatsApp o se cargue en la app aparece acá, con quién lo cargó.</p>
      </div>
    )
  // Por día también en la compu (muestra C, Lau 15/12): es un registro, no una lista de cosas para hacer. El alto es fijo:
  // lo abierto se desliza adentro y «Para atender» no se mueve.
  const grupos = porDia(visibles, hoy)
  return (
    <div className="flex flex-1 flex-col">
      <div className={cn(!celu && ALTO_LISTA)}>
      {grupos.map((g) => (
        <div key={g.dia}>
          {celu ? (
            <p className={cn('pt-3 pb-1 text-[12px] font-bold tracking-[0.08em] text-texto-suave uppercase', pad)}>{g.nombre}</p>
          ) : (
            <p className="border-b border-borde bg-fondo px-6 py-1.5 text-[12px] font-bold tracking-[0.08em] text-texto-suave uppercase">{g.nombre}</p>
          )}
          <ul className="divide-y divide-borde">
            {g.filas.map((x) => (
              <FilaCargada key={x.key} x={x} nueva={!!anterior && x.cuando > anterior && x.createdBy !== yo} a={autor(x.createdBy, x.canal, x.cuando)} celu={celu} onIr={onIr} />
            ))}
          </ul>
        </div>
      ))}
      </div>
      {paginas > 1 && <Paginador actual={actual} paginas={paginas} onIr={setPagina} />}
    </div>
  )
}

/** A dónde lleva el botón de adentro: lo dice entero (Lau: cada botón con su destino). */
const IR: Record<Destino['a'], string> = { animal: 'Ver el animal', potrero: 'Ver el potrero', pago: 'Ver el pago', movimiento: 'Ver en Plata', clima: 'Ver la lluvia' }

/**
 * Una fila de «Lo nuevo»: se toca y se abre ahí mismo, como en «Para atender» (Lau, 14/12: «no debería redireccionar
 * a Plata»). Adentro va lo que en la fila se corta (el título entero y el detalle) y el botón a su lugar; quién, por dónde y
 * cuándo ya lo dice el sello, que no se repite.
 */
function FilaCargada({ x, nueva, a, celu, onIr }: { x: Cargado; nueva: boolean; a: ReturnType<ReturnType<typeof useNombres>['autor']>; celu: boolean; onIr: (d: Destino) => void }) {
  const [abierta, setAbierta] = useState(false)
  const id = useId()
  const fila = useRef<HTMLLIElement>(null)
  // Al abrir, si queda cortada dentro de la lista de alto fijo, la lista se corre para mostrarla entera.
  useEffect(() => {
    if (!abierta) return
    const r = requestAnimationFrame(() => fila.current?.scrollIntoView({ block: 'nearest', behavior: 'smooth' }))
    return () => cancelAnimationFrame(r)
  }, [abierta])
  return (
    <li ref={fila} className={cn(abierta && 'bg-superficie-hundida/40')}>
      <button
        type="button"
        aria-expanded={abierta}
        aria-controls={id}
        onClick={() => setAbierta((v) => !v)}
        className={cn('group flex w-full items-center gap-3 text-left transition-colors hover:bg-superficie-hundida/50', celu ? 'min-h-11 px-4 py-2.5' : 'min-h-[74px] px-5 py-3')}
      >
        <span className={cn('relative grid size-10 shrink-0 place-items-center rounded-[12px]', TONO[x.tono])}>
          <Icono nombre={x.icono} tamano={16} />
          {nueva && <span className="absolute -top-1 -right-1 size-2.5 rounded-full bg-principal ring-2 ring-superficie" aria-label="Nueva" />}
        </span>
        <span className="min-w-0 flex-1">
          {/* El monto en el renglón del título: así quién y cuándo tienen todo el ancho de abajo y no se pisan (Lau, 14/12). */}
          <span className="flex min-w-0 items-baseline gap-2">
            <span className={cn('min-w-0 flex-1 text-[15px] leading-snug font-semibold text-texto', !abierta && 'truncate')}>{x.titulo}</span>
            {x.monto && <b className={cn('t-cifra shrink-0 text-[17px] leading-none font-bold', x.monto.mas ? 'text-estado-bien-texto' : 'text-texto')}>{x.monto.texto}</b>}
          </span>
          <span className="mt-1 flex min-w-0 items-center gap-2 overflow-hidden text-[13px] text-texto-suave">
            {a && <Autor {...a} className="min-w-0 font-semibold text-texto" />}
            {x.detalle && !abierta && <span className="min-w-0 truncate">{a ? '· ' : ''}{x.detalle}</span>}
          </span>
        </span>
        <Flecha abierta={abierta} className="group-hover:text-principal" />
      </button>
      {abierta && (
        <div id={id} className={cn('flex flex-col items-start gap-2 pb-3.5', celu ? 'pr-4 pl-[68px]' : 'pr-5 pl-[72px]')}>
          {x.movId ? <FichaPlata id={x.movId} conAutor={false} /> : x.detalle && <p className="text-[14px] text-texto">{x.detalle}</p>}
          <button type="button" onClick={() => onIr(x.destino)} className={cn(botonFila(true), 'self-start')}>
            {IR[x.destino.a]}
          </button>
        </div>
      )}
    </li>
  )
}
