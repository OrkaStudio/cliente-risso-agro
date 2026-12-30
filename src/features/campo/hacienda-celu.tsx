import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { useLocation, useNavigate, useNavigationType, useSearchParams } from 'react-router-dom'
import { motion, useReducedMotion } from 'framer-motion'
import arreo from '@/assets/tropero/arreo.webp'
import { Icono } from '@/components/tropero/icono'
import { useCampoElegido } from '@/features/campos/campo-elegido'
import { useAnimales, useEventosSenales, usePotreros, useSalidasSinIdentificar } from '@/features/hacienda/hooks'
import { categoriaNombre } from '@/features/hacienda/labels'
import { resumirEventos } from '@/features/hacienda/senales'
import type { Database } from '@/lib/supabase/types'
import { ESTADO_TEXTO, filasDeSalidas, filasDelRodeo, juntarSinCaravana, potrerosDelRodeo, resumirRodeo, type Estado, type FilaRodeo, type GrupoPotrero, type GrupoSinCaravana } from '@/features/hacienda/tropero/rodeo'

type Categoria = Database['public']['Enums']['categoria_animal']
import { hoyLocal } from '@/lib/fecha'
import { recordado, recordar } from './memoria-de-pantalla'
import { lineasSinCaravana, loUltimoDeCadaUno, type DatosAnimal, type LineaSinCaravana } from './sin-caravana'
import { cn } from '@/lib/utils'
import { SinDatos } from './sin-datos'
import { BAJADA, TARJETA } from './sistema'
import { Encabezado, Portada } from './sistema-ui'

/**
 * Hacienda en el celular (Lau, 17/11): para ver el rodeo y encontrar un animal
 * rápido. Arriba cuánto hay y de qué; enseguida el buscador de caravanas; y la
 * lista: sin buscar, cada potrero con lo que tiene; buscando, filtrando o
 * tocando un potrero, los animales (los de caravana de a uno, los sin caravana
 * juntos). Se mira; lo que entra y sale se manda por audio o se carga en la compu.
 */

const CURVA = [0.22, 1, 0.36, 1] as const
const COLOR: Record<string, string> = { vaca: '#b85c2e', vaquillona: '#d98a5f', ternera: '#ecc46a', ternero: '#9aa384', novillo: '#6f775c', capon: '#5b6250', toro: '#3e4434', oveja: '#cfc6b6', yegua: '#8f877b' }
const OTRO = '#c8c1b4'
/** Los filtros que sirven en el campo: lo que pide hacer algo y lo que falta identificar. */
const FILTROS: Estado[] = ['destetar', 'vender', 'retiro', 'vacia', 'prenada', 'sinCaravana', 'sinElectronica']
const MAX = 40
/** Un grupo sin caravana puede ser de cientos: se abre de a tandas. */
const TANDA = 20

/** Cómo quedó la pantalla al ir a una ficha: «atrás» la encuentra igual. */
type Recuerdo = { buscar: string; estado: Estado | null; categoria: Categoria | null; abierto: string | null; potrero: string | null | undefined; mas: boolean; grupos: Record<string, number>; scroll: number }
const PANTALLA = 'hacienda-celu'

export function HaciendaCelu() {
  const reducir = useReducedMotion()
  const animales = useAnimales()
  const potreros = usePotreros()
  const eventos = useEventosSenales()
  const salidasQ = useSalidasSinIdentificar()
  const elegido = useCampoElegido()
  const campoId = elegido.elegido?.id ?? null
  const entrada = useLocation().key
  const volviendo = useNavigationType() === 'POP'
  const [antes] = useState(() => (volviendo ? recordado<Recuerdo>(PANTALLA, entrada) : undefined))
  const [buscar, setBuscar] = useState(antes?.buscar ?? '')
  const [estado, setEstado] = useState<Estado | null>(antes?.estado ?? null)
  const [categoria, setCategoria] = useState<Categoria | null>(antes?.categoria ?? null)
  const [abierto, setAbierto] = useState<string | null>(antes?.abierto ?? null)
  // Los grupos sin caravana abiertos y cuántos renglones se ven de cada uno.
  const [gruposAbiertos, setGruposAbiertos] = useState<Record<string, number>>(antes?.grupos ?? {})
  // Desde Campos («Ver los animales» de un potrero) llega con ?potrero=.
  const [params] = useSearchParams()
  const [potrero, setPotrero] = useState<string | null | undefined>(antes ? antes.potrero : (params.get('potrero') ?? undefined))
  const lista$ = useRef<HTMLElement>(null)
  // Llegando con un potrero, se va directo a sus animales.
  const vinoConPotrero = !!params.get('potrero') && !antes
  useEffect(() => {
    if (!vinoConPotrero) return
    const t = setTimeout(() => lista$.current?.scrollIntoView({ block: 'start' }), 300)
    return () => clearTimeout(t)
  }, [vinoConPotrero])
  const [mas, setMas] = useState(antes?.mas ?? false)
  // Se anota cómo está todo mientras se usa, y al volver se deja en el mismo lugar de la lista.
  const caja = useRef<HTMLDivElement>(null)
  const scroll = useRef(antes?.scroll ?? 0)
  const anotar = useRef(() => {})
  useEffect(() => {
    anotar.current = () => recordar<Recuerdo>(PANTALLA, entrada, { buscar, estado, categoria, abierto, potrero, mas, grupos: gruposAbiertos, scroll: scroll.current })
    anotar.current()
  }, [entrada, buscar, estado, categoria, abierto, potrero, mas, gruposAbiertos])
  // Al volver se esperan también los eventos: cambian el orden de la lista y correrían el lugar.
  const cargando = animales.isLoading || potreros.isLoading || (!!antes && eventos.isLoading)
  useLayoutEffect(() => {
    const lugar = antes?.scroll
    if (cargando || !lugar) return
    const poner = () => caja.current?.scrollTo(0, lugar)
    poner()
    const r = requestAnimationFrame(poner)
    return () => cancelAnimationFrame(r)
  }, [cargando, antes])
  const irALaLista = () => requestAnimationFrame(() => lista$.current?.scrollIntoView({ block: 'start' }))
  const entra = (i: number) => (reducir || antes ? {} : { initial: { opacity: 0, y: 10 }, animate: { opacity: 1, y: 0 }, transition: { duration: 0.4, delay: i * 0.05, ease: CURVA } })

  const pots = useMemo(() => (potreros.data ?? []).map((p) => ({ id: p.id, nombre: p.nombre, campo_id: p.campo_id })), [potreros.data])
  const base = useMemo(() => {
    const activos = (animales.data ?? []).filter((a) => a.estado === 'activo' && a.id)
    const filas = filasDelRodeo(
      activos.map((a) => ({ id: a.id!, categoria: a.categoria, fecha_nacimiento: a.fecha_nacimiento, potrero_id: a.potrero_id, caravana_visual: a.caravana_visual, caravana_rfid: a.caravana_rfid })),
      pots,
      elegido.campos,
      resumirEventos(eventos.data ?? []),
      hoyLocal(),
    )
    return campoId ? filas.filter((f) => f.campoId === campoId) : filas
  }, [animales.data, pots, eventos.data, elegido.campos, campoId])

  // Lo que distingue a los sin caravana, para cuando se abre su grupo.
  const datos = useMemo(() => new Map<string, DatosAnimal>((animales.data ?? []).map((a) => [a.id!, a])), [animales.data])
  const ultimo = useMemo(() => loUltimoDeCadaUno(eventos.data ?? []), [eventos.data])

  if (cargando) return <div className="m-4 h-[300px] animate-pulse rounded-[20px] bg-superficie-hundida" aria-busy />

  const salidas = filasDeSalidas(salidasQ.data ?? [], pots, elegido.campos).filter((x) => !campoId || x.campoId === campoId)
  const resumen = resumirRodeo(base, elegido.campos, salidas)
  const q = buscar.trim().replace(/\s+/g, '')
  const filtrando = !!q || !!estado || !!categoria || potrero !== undefined
  // Buscar una caravana busca en todo; el filtro y el potrero se suman.
  const lista = base.filter(
    (f) =>
      (!q || (f.visual ?? '').replace(/\s+/g, '').includes(q) || (f.rfid ?? '').replace(/\s+/g, '').includes(q)) &&
      (q || !estado || f.estado === estado) &&
      (q || !categoria || f.categoria === categoria) &&
      (q || potrero === undefined || f.potreroId === potrero),
  )
  const items = juntarSinCaravana(lista)
  const visibles = mas ? items : items.slice(0, MAX)
  const grupos = potrerosDelRodeo(base)
  const nombrePotrero = potrero === undefined ? null : potrero === null ? 'Sin potrero' : (grupos.find((g) => g.potreroId === potrero)?.donde ?? '')
  const limpiar = () => {
    setBuscar('')
    setEstado(null)
    setCategoria(null)
    setPotrero(undefined)
    setMas(false)
  }

  // Sin señal y sin nada bajado, «0 cabezas» sería mentira.
  if (!animales.data)
    return (
      <div className="px-4 pt-[calc(var(--enc,0px)+12px)]">
        <SinDatos que="tu hacienda" cargando={animales.isFetching} onProbar={() => void animales.refetch()} />
      </div>
    )

  return (
    <div
      ref={caja}
      onScroll={(e) => {
        scroll.current = e.currentTarget.scrollTop
        anotar.current()
      }}
      className="h-full overflow-y-auto"
    >
      <div className="flex flex-col gap-8 px-4 pt-[calc(var(--enc,0px)+12px)] pb-[calc(var(--barra,0px)+24px)]">
        <motion.section {...entra(0)} aria-labelledby="hacienda-titulo" className="flex flex-col gap-3">
          <Portada id="hacienda-titulo" titulo="Hacienda" imagen={arreo} posicion="70% 50%" />
          {/* Cuánto hay y de qué. */}
          <div className={cn(TARJETA, 'flex flex-col gap-3 p-4')}>
            <p className="flex items-baseline gap-2">
              <span className="titulo-display text-[34px] leading-none text-texto">{resumen.total.toLocaleString('es-AR')}</span>
              <span className={cn(BAJADA, 'font-semibold')}>cabezas</span>
            </p>
            {/* La barra dice de qué es el rodeo; el número de cada categoría está una sola vez,
                en los filtros de abajo, con el mismo color (MOV-12: antes se repetía acá). */}
            {resumen.porCategoria.length > 0 && (
              <span className="flex h-2.5 w-full gap-[2px] overflow-hidden rounded-full" aria-hidden>
                {resumen.porCategoria.map((c) => (
                  <span key={c.categoria} title={`${categoriaNombre(c.categoria, c.cabezas)}: ${c.cabezas}`} style={{ flexGrow: c.cabezas, background: COLOR[c.categoria] ?? OTRO }} />
                ))}
              </span>
            )}
          </div>
        </motion.section>

        {/* Buscar: lo primero para encontrar un animal. */}
        <motion.section {...entra(1)} aria-label="Buscar un animal" className={cn(TARJETA, 'flex flex-col gap-3 p-3')}>
          <label className="flex h-12 items-center gap-2.5 rounded-full border-[1.5px] border-transparent bg-fondo px-4 focus-within:border-principal">
            <Icono nombre="Buscar" tamano={16} className="shrink-0 text-texto-suave" />
            <input
              value={buscar}
              onChange={(e) => (setBuscar(e.target.value), setMas(false))}
              inputMode="search"
              placeholder="Buscá una caravana"
              aria-label="Buscá una caravana"
              className="h-full min-w-0 flex-1 bg-transparent text-[16px] text-texto outline-none placeholder:text-texto-suave"
            />
            {buscar && (
              <button type="button" onClick={() => setBuscar('')} aria-label="Borrar la búsqueda" className="grid size-8 place-items-center rounded-full text-texto-suave">
                <Icono nombre="Cerrar" tamano={16} />
              </button>
            )}
          </label>
          {/* Los filtros en una sola tira: primero qué es, después lo que hay que hacer (con su punto de color). */}
          <div className="-mx-3 flex items-center gap-2 overflow-x-auto px-3 pb-0.5 [scrollbar-width:none]" role="group" aria-label="Filtrar">
            {resumen.porCategoria.map((c) => (
              <Filtro key={c.categoria} activo={categoria === c.categoria} n={c.cabezas} onClick={() => (setCategoria((x) => (x === c.categoria ? null : c.categoria)), setMas(false))}>
                <span aria-hidden className="size-2.5 rounded-[3px]" style={{ background: COLOR[c.categoria] ?? OTRO }} />
                {categoriaNombre(c.categoria, 2)}
              </Filtro>
            ))}
            {FILTROS.some((e) => (resumen.porEstado[e] ?? 0) > 0) && <span aria-hidden className="mx-1 h-6 w-px shrink-0 bg-borde" />}
            {FILTROS.filter((e) => (resumen.porEstado[e] ?? 0) > 0).map((e) => (
              <Filtro key={e} activo={estado === e} n={resumen.porEstado[e]!} onClick={() => (setEstado((x) => (x === e ? null : e)), setMas(false))}>
                <Icono nombre={e === 'sinCaravana' || e === 'sinElectronica' ? 'Caravana' : 'Agenda'} tamano={16} className="size-3.5" />
                {ESTADO_TEXTO[e]}
              </Filtro>
            ))}
          </div>
        </motion.section>

        <motion.section ref={lista$} {...entra(2)} aria-labelledby="hacienda-lista" className={cn(TARJETA, 'scroll-mt-[calc(var(--enc,0px)+8px)] p-4')}>
          {filtrando ? (
            <>
              <Encabezado id="hacienda-lista" titulo={`${lista.length.toLocaleString('es-AR')} ${lista.length === 1 ? 'animal' : 'animales'}`} bajada={lista.some((f) => f.visual || f.rfid) ? 'Tocá uno para ver su ficha' : 'Tocá un grupo para ver los que tiene'} />
              {/* Lo que se está filtrando, a la vista: cada cosa con su × para sacarla. */}
              <div className="mt-3 flex flex-wrap gap-2">
                {q && <Activo onQuitar={() => setBuscar('')}>Caravana «{buscar.trim()}»</Activo>}
                {potrero !== undefined && <Activo onQuitar={() => setPotrero(undefined)}>{nombrePotrero}</Activo>}
                {categoria && <Activo onQuitar={() => setCategoria(null)}>{categoriaNombre(categoria, 2)}</Activo>}
                {estado && <Activo onQuitar={() => setEstado(null)}>{ESTADO_TEXTO[estado]}</Activo>}
                {[q, potrero !== undefined, categoria, estado].filter(Boolean).length > 1 && (
                  <button type="button" onClick={limpiar} className="h-8 px-1 text-[13.5px] font-bold text-principal">
                    Sacar todo
                  </button>
                )}
              </div>
              {lista.length === 0 ? (
                <p className={cn(BAJADA, 'mt-3')}>{q ? 'No hay ningún animal con esa caravana.' : 'No hay animales acá.'}</p>
              ) : (
                <ul className="mt-3 divide-y divide-borde">
                  {visibles.map((it) => (it.tipo === 'animal' ? <FilaAnimal key={it.f.id} f={it.f} /> : (
                    <FilaGrupo
                      key={it.g.key}
                      g={it.g}
                      datos={datos}
                      ultimo={ultimo}
                      ver={gruposAbiertos[it.g.key] ?? 0}
                      onVer={(n) => setGruposAbiertos((x) => ({ ...x, [it.g.key]: n }))}
                    />
                  )))}
                </ul>
              )}
              {items.length > MAX && (
                <button type="button" onClick={() => setMas((x) => !x)} className="mt-3 flex w-full items-center justify-center gap-1.5 border-t border-borde pt-3 text-[14px] font-bold text-principal">
                  {mas ? 'Ver menos' : 'Ver más'}
                  <Icono nombre="Desplegar" tamano={16} className={cn('transition-transform', mas && 'rotate-180')} />
                </button>
              )}
            </>
          ) : (
            <>
              <Encabezado id="hacienda-lista" titulo="Por potrero" bajada="Tocá uno para ver qué tiene" />
              <ul className="mt-3 divide-y divide-borde">
                {grupos.map((g) => (
                  <PotreroFila key={g.potreroId ?? 'sin'} g={g} abierto={abierto === `p-${g.potreroId}`} onTocar={() => setAbierto((x) => (x === `p-${g.potreroId}` ? null : `p-${g.potreroId}`))} onVer={(c) => (setPotrero(g.potreroId), setCategoria(c), setMas(false), irALaLista())} />
                ))}
              </ul>
            </>
          )}
        </motion.section>
      </div>
    </div>
  )
}

/** Un animal con caravana: se reconoce por el número; tocándolo, su ficha. */
function FilaAnimal({ f }: { f: FilaRodeo }) {
  const navigate = useNavigate()
  return (
    <li className="py-3 first:pt-0 last:pb-0">
      <button type="button" onClick={() => navigate(`/campo/hacienda/${f.id}`)} className="flex w-full items-center gap-3 text-left">
        <span className="grid size-9 shrink-0 place-items-center rounded-full bg-[#f7e7bd] text-acento-texto">
          <Icono nombre="Caravana" tamano={16} />
        </span>
        <span className="min-w-0 flex-1">
          <span className="block truncate text-[15px] font-semibold text-texto">{f.visual ?? f.rfid}</span>
          <span className={cn(BAJADA, 'block truncate')}>{[f.queEs, f.donde, f.ultimoDato].filter(Boolean).join(' · ')}</span>
        </span>
        {f.estado !== 'nada' && <Chip estado={f.estado} />}
        <Icono nombre="Siguiente" tamano={16} className="shrink-0 text-texto-suave" />
      </button>
    </li>
  )
}

/**
 * Los sin caravana, juntos (Lau, 17/11: no se listan de a uno, sería «vaca, vaca, vaca»). Tocando el grupo
 * se abre y cada animal dice lo que sí lo distingue; los que no tienen nada van en un renglón.
 * Si es uno solo, va directo a su ficha.
 */
function FilaGrupo({ g, datos, ultimo, ver, onVer }: { g: GrupoSinCaravana; datos: Map<string, DatosAnimal>; ultimo: Map<string, string[]>; ver: number; onVer: (n: number) => void }) {
  const navigate = useNavigate()
  const abierto = ver > 0
  const lineas = useMemo(() => (abierto ? lineasSinCaravana(g.filas, datos, ultimo) : []), [abierto, g.filas, datos, ultimo])
  const uno = g.n === 1
  const faltan = lineas.length - ver
  return (
    <li className="py-3 first:pt-0 last:pb-0">
      <button
        type="button"
        aria-expanded={uno ? undefined : abierto}
        onClick={() => (uno ? navigate(`/campo/hacienda/${g.filas[0]!.id}`) : onVer(abierto ? 0 : TANDA))}
        className="flex w-full items-center gap-3 text-left"
      >
        <span className="grid size-9 shrink-0 place-items-center rounded-full bg-superficie-hundida text-texto-suave">
          <Icono nombre="Vaca" tamano={16} />
        </span>
        <span className="min-w-0 flex-1">
          <span className="block text-[15px] font-semibold text-texto">
            {g.n.toLocaleString('es-AR')} {g.categoria ? categoriaNombre(g.categoria, g.n).toLocaleLowerCase('es-AR') : 'sin categoría'} sin caravana
          </span>
          <span className={cn(BAJADA, 'block truncate')}>{[g.donde ?? 'Sin potrero', uno || abierto ? null : 'tocá para abrirlos'].filter(Boolean).join(' · ')}</span>
        </span>
        {g.estado !== 'nada' && g.estado !== 'sinCaravana' && <Chip estado={g.estado} />}
        <Icono nombre={uno ? 'Siguiente' : 'Desplegar'} tamano={16} className={cn('shrink-0 text-texto-suave transition-transform', abierto && 'rotate-180')} />
      </button>
      {abierto && (
        <div className="mt-3 ml-12 flex flex-col">
          <ul className="divide-y divide-borde border-t border-borde">
            {lineas.slice(0, ver).map((l) => (
              <RenglonSinCaravana key={l.key} l={l} />
            ))}
          </ul>
          {faltan > 0 && (
            <button type="button" onClick={() => onVer(ver + TANDA)} className="flex min-h-11 items-center justify-center gap-1.5 border-t border-borde pt-1 text-[14px] font-bold text-principal">
              Ver {Math.min(TANDA, faltan)} más
              <Icono nombre="Desplegar" tamano={16} />
            </button>
          )}
        </div>
      )}
    </li>
  )
}

/** Un animal sin caravana (o varios iguales): lo que lo distingue, y su ficha. */
function RenglonSinCaravana({ l }: { l: LineaSinCaravana }) {
  const navigate = useNavigate()
  const n = l.ids.length
  return (
    <li>
      {/* Con varios iguales se abre uno cualquiera; la ficha deja pasar a los otros. */}
      <button type="button" onClick={() => navigate(`/campo/hacienda/${l.ids[0]}`, n > 1 ? { state: { iguales: l.ids } } : undefined)} className="flex min-h-11 w-full items-center gap-3 py-2.5 text-left">
        <span className="min-w-0 flex-1">
          <span className="block text-[14.5px] font-semibold text-texto">{n > 1 ? `${n.toLocaleString('es-AR')} iguales${l.titulo ? `: ${l.titulo}` : ''}` : (l.titulo ?? 'Sin edad ni raza cargadas')}</span>
          <span className={cn(BAJADA, 'block')}>{[l.detalle, n > 1 && !l.titulo ? 'sin edad ni raza' : null].filter(Boolean).join(' · ')}</span>
          {n > 1 && <span className="mt-1 block text-[13.5px] font-bold text-principal">Abrir uno cualquiera</span>}
        </span>
        <Icono nombre="Siguiente" tamano={16} className="shrink-0 text-texto-suave" />
      </button>
    </li>
  )
}

/** Un potrero: qué tiene en una línea; abierto, cada categoría y cuántos tienen caravana. */
function PotreroFila({ g, abierto, onTocar, onVer }: { g: GrupoPotrero; abierto: boolean; onTocar: () => void; onVer: (categoria: Categoria | null) => void }) {
  const [nombre, ...resto] = (g.donde ?? '').split(', ')
  const fijo = [resto.join(', '), g.atender > 0 ? `${g.atender} para atender` : null].filter(Boolean).join(' · ')
  return (
    <li className="py-3 first:pt-0 last:pb-0">
      <button type="button" onClick={onTocar} aria-expanded={abierto} className="flex w-full items-center gap-3 text-left">
        <span className={cn('grid h-9 min-w-9 shrink-0 place-items-center rounded-full px-2 text-[13px] font-extrabold', g.potreroId ? 'bg-superficie-hundida text-texto' : 'border-[1.5px] border-dashed border-acento text-acento-texto')}>{g.potreroId ? nombre : '?'}</span>
        <span className="min-w-0 flex-1">
          <span className="block truncate text-[15px] font-semibold text-texto">
            {g.total.toLocaleString('es-AR')} {g.total === 1 ? 'animal' : 'animales'}
            {g.potreroId ? '' : ' sin potrero'}
          </span>
          {/* Lo que se acorta es el detalle de categorías; el campo y lo para atender se leen enteros (MOV-12). */}
          <span className={cn(BAJADA, 'flex min-w-0 whitespace-nowrap')}>
            <span className="min-w-0 truncate">
              {g.porCategoria
                .slice(0, 2)
                .map((c) => `${c.n.toLocaleString('es-AR')} ${c.categoria ? categoriaNombre(c.categoria, c.n).toLocaleLowerCase('es-AR') : 'sin categoría'}`)
                .join(', ') + (g.porCategoria.length > 2 ? '…' : '')}
            </span>
            {fijo && <span className="max-w-[70%] shrink-0 truncate">&nbsp;· {fijo}</span>}
          </span>
        </span>
        <Icono nombre="Desplegar" tamano={16} className={cn('shrink-0 text-texto-suave transition-transform', abierto && 'rotate-180')} />
      </button>
      {abierto && (
        <div className="mt-3 ml-12 flex flex-col gap-3">
          <span className="flex h-2 w-full gap-[2px] overflow-hidden rounded-full">
            {g.porCategoria.map((c) => (
              <span key={c.categoria ?? 'sin'} style={{ flexGrow: c.n, background: (c.categoria && COLOR[c.categoria]) || OTRO }} />
            ))}
          </span>
          {/* Cada categoría lleva directo a sus animales. */}
          <ul className="-my-1.5 flex flex-col">
            {g.porCategoria.map((c) => {
              const adentro = (
                <>
                  <span className="size-2.5 rounded-[3px]" style={{ background: (c.categoria && COLOR[c.categoria]) || OTRO }} />
                  <span className="flex-1">{c.categoria ? categoriaNombre(c.categoria, c.n) : 'Sin categoría'}</span>
                  <b className="tabular-nums">{c.n.toLocaleString('es-AR')}</b>
                </>
              )
              return (
                <li key={c.categoria ?? 'sin'}>
                  {c.categoria ? (
                    <button type="button" onClick={() => onVer(c.categoria)} className="flex min-h-11 w-full items-center gap-2 text-left text-[14px] text-texto">
                      {adentro}
                      <Icono nombre="Siguiente" tamano={16} className="shrink-0 text-texto-suave" />
                    </button>
                  ) : (
                    <span className="flex min-h-11 items-center gap-2 pr-6 text-[14px] text-texto">{adentro}</span>
                  )}
                </li>
              )
            })}
          </ul>
          <p className={BAJADA}>
            {g.conCaravana.toLocaleString('es-AR')} con caravana · {(g.total - g.conCaravana).toLocaleString('es-AR')} sin caravana
          </p>
          <button type="button" onClick={() => onVer(null)} className="flex h-11 items-center justify-center gap-1.5 self-start rounded-full border-[1.5px] border-principal/55 px-4 text-[13.5px] font-bold text-principal">
            Ver sus animales
            <Icono nombre="Siguiente" tamano={16} />
          </button>
        </div>
      )}
    </li>
  )
}

function Filtro({ activo, n, onClick, children }: { activo: boolean; n: number; onClick: () => void; children: React.ReactNode }) {
  return (
    <button type="button" onClick={onClick} aria-pressed={activo} className={cn('flex h-9 shrink-0 items-center gap-1.5 rounded-full border-[1.5px] px-3.5 text-[13.5px] font-bold whitespace-nowrap', activo ? 'border-principal bg-principal text-principal-texto' : 'border-borde bg-superficie text-texto')}>
      {children}
      <span className={cn('tabular-nums', activo ? 'text-principal-texto/80' : 'text-texto-suave')}>{n.toLocaleString('es-AR')}</span>
    </button>
  )
}

/** Un filtro puesto: se ve qué se está mirando y se saca con la ×. */
function Activo({ onQuitar, children }: { onQuitar: () => void; children: React.ReactNode }) {
  return (
    <span className="inline-flex h-8 items-center gap-1 rounded-full bg-principal-suave pr-1 pl-3 text-[13.5px] font-bold text-principal">
      {children}
      <button type="button" onClick={onQuitar} aria-label={`Sacar «${typeof children === 'string' ? children : 'filtro'}»`} className="grid size-6 place-items-center rounded-full">
        <Icono nombre="Cerrar" tamano={16} className="size-3.5" />
      </button>
    </span>
  )
}

function Chip({ estado }: { estado: Estado }) {
  const atender = estado === 'retiro' || estado === 'destetar' || estado === 'vender' || estado === 'vacia'
  return <span className={cn('shrink-0 rounded-full px-2.5 py-1 text-[12.5px] font-bold whitespace-nowrap', atender ? 'bg-estado-atencion-suave text-estado-atencion-texto' : 'bg-superficie-hundida text-texto-suave')}>{ESTADO_TEXTO[estado]}</span>
}
