import { Fragment, useMemo, useState, useEffect } from 'react'
import { useSearchParams } from 'react-router-dom'
import { motion, useReducedMotion } from 'framer-motion'
import { toast } from 'sonner'
import { Boton } from '@/components/tropero/boton'
import { Icono } from '@/components/tropero/icono'
import { useAccion } from '@/components/tropero/use-accion'
import type { Vencimiento } from '@/features/agenda/api'
import { useLiquidar, useRevertirLiquidacion, useVencimientos } from '@/features/agenda/hooks'
import { fmtCompact } from '@/features/analitica/compute'
import { AnotarPlata } from '@/features/analitica/tropero/anotar-plata'
import { useCampoElegido } from '@/features/campos/campo-elegido'
import { CampoVisto } from '@/features/campos/campo-visto'
import { useEmpresa } from '@/features/empresa/use-empresa'
import { haceLabel, useParaAtender, type Nivel } from '@/features/inicio/para-atender-api'
import { SeSoluciono } from '@/features/inicio/tropero/el-dia'
import { hoyLocal } from '@/lib/fecha'
import { cn } from '@/lib/utils'
import { cheques, fechaDeCosa, keyDe, pendiente, semanasQueVienen, tituloDe, mesCorto, type Semana } from './agenda'
import { FilaTareaAgenda } from '@/features/tareas/fila-tarea'
import { useTareas } from '@/features/tareas/hooks'
import { Dia } from '@/features/analitica/tropero/revisar-movimientos'
import { AgendaCalendario } from './agenda-calendario'
import campoArriba from '@/assets/tropero/campo-de-arriba.webp'
import { Cabecera } from '@/components/tropero/cabecera'
import { Cosa } from './agenda-cosa'
import { PagarPanel } from './pagar-panel'
import { PanelLateral } from '@/components/tropero/panel-lateral'
import { avisoDelOtro, avisoVencidos, queRevisarDe, textosRevisar, vencidosSinMarcar, type QueRevisar } from './ya-pagaste'

type Filtro = 'todo' | 'pagos' | 'cobros' | 'cheques'
type Forma = 'calendario' | 'lista'
const CLAVE_FORMA = 'agenda-forma'
const leerForma = (): Forma => {
  try {
    return localStorage.getItem(CLAVE_FORMA) === 'lista' ? 'lista' : 'calendario'
  } catch {
    return 'calendario'
  }
}
const CURVA = [0.22, 1, 0.36, 1] as const
const pesos = (n: number) => `$${Math.round(n).toLocaleString('es-AR')}`
const COLOR_NIVEL: Record<Nivel, string> = { atender: 'bg-estado-problema', prevenir: 'bg-estado-atencion', nota: 'bg-neutro-400' }

/**
 * Agenda (Lau, 05/11, después de cuatro vueltas con el calendario): una sola
 * pantalla, por semana. Un productor tiene entre 5 y 20 cosas con fecha por mes
 * (sueldos, alquiler, cuotas, cheques, cobros de la consignataria): en una
 * grilla mensual el mes queda vacío. Por semana cada cosa se lee entera, con a
 * quién, de qué campo, con qué y el botón para resolverla.
 *
 * Lo vencido sin marcar casi siempre ya se pagó (nadie lo marca): no se grita
 * como deuda, se pregunta «¿Ya pagaste esto?» y se resuelve de una vez. Las
 * tareas del campo que dejó la recorrida van en esta semana. Cuotas, cheques y
 * lo ya pagado no son pestañas: las cuotas y los cheques lo dicen en su fila y
 * se filtran; lo pagado está en Plata.
 */
export function AgendaPage() {
  const venc = useVencimientos()
  // Las tareas del campo (10/12): del bot y del asistente; acá se ven el día que vencen y se marcan hechas.
  const tareasQ = useTareas()
  const empresaId = useEmpresa().data?.empresa_id ?? ''
  const { campos, elegido } = useCampoElegido()
  const arreglarQ = useParaAtender()
  const reducir = useReducedMotion()
  const hoy = hoyLocal()
  const [abierto, setAbierto] = useState<Vencimiento | null>(null)
  const [filtro, setFiltro] = useState<Filtro>('todo')
  const [cuantas, setCuantas] = useState(5)
  // El calendario es lo principal (Lau, 05/11); la lista por semana, la otra forma. Se recuerda en este navegador.
  // Un link con ?mes=2026-12 (desde «Para mejorar» de Plata) abre el calendario en ese mes.
  const [paramsMes] = useSearchParams()
  const mesPedido = /^\d{4}-\d{2}$/.test(paramsMes.get('mes') ?? '') ? paramsMes.get('mes') : null
  const [forma, setForma] = useState<Forma>(() => (mesPedido ? 'calendario' : leerForma()))
  const elegirForma = (f: Forma) => {
    setForma(f)
    try {
      localStorage.setItem(CLAVE_FORMA, f)
    } catch {
      /* sin storage: queda en esta visita */
    }
  }
  // Desde el Inicio: ?revisar=pagos abre «¿Ya pagaste esto?» y ?revisar=cobros «¿Ya cobraste esto?» (AGE-04).
  // El viejo ?revisar=1 abre el que tenga cosas, primero los pagos.
  const [revisar, setRevisar] = useState(() => {
    const pedido = new URLSearchParams(window.location.search).get('revisar')
    return { abierto: pedido !== null, pedido: pedido ?? 'pagos' }
  })
  const abrirRevisar = (que: QueRevisar) => setRevisar({ abierto: true, pedido: que })
  const cerrarRevisar = () => setRevisar((r) => ({ ...r, abierto: false }))
  // Si el detalle se abrió desde «¿Ya pagaste esto?», tiene «Volver a la lista».
  const [desdeRevisar, setDesdeRevisar] = useState(false)

  const todos = useMemo(() => (venc.data ?? []).filter((v) => !elegido || v.campoId === elegido.id), [venc.data, elegido])
  const items = useMemo(
    () => todos.filter((v) => (filtro === 'pagos' ? v.tipo === 'gasto' : filtro === 'cobros' ? v.tipo === 'ingreso' : filtro === 'cheques' ? v.medio === 'cheque' : true)),
    [todos, filtro],
  )
  const vencidos = useMemo(() => todos.filter((v) => pendiente(v) && v.fechaVencimiento! < hoy).sort((a, b) => a.fechaVencimiento!.localeCompare(b.fechaVencimiento!)), [todos, hoy])
  // Las tareas no son plata: van con «Todo» y no con los filtros de pagos, cobros o cheques.
  const tareasVistas = useMemo(() => (filtro === 'todo' ? (tareasQ.data ?? []) : []), [filtro, tareasQ.data])
  const semanas = useMemo(() => semanasQueVienen(items, hoy, cuantas, tareasVistas), [items, hoy, cuantas, tareasVistas])
  const cuatro = semanasQueVienen(todos, hoy, 4)
  const sale4 = cuatro.reduce((s, x) => s + x.sale, 0)
  const entra4 = cuatro.reduce((s, x) => s + x.entra, 0)
  // Lo vencido sin marcar, pagos por un lado y cobros por el otro (AGE-04): cada uno con su panel.
  const sinMarcar = useMemo(() => vencidosSinMarcar(todos, hoy), [todos, hoy])
  const que = queRevisarDe(revisar.pedido, { pagos: sinMarcar.pagos.length, cobros: sinMarcar.cobros.length }) ?? 'pagos'
  const otro: QueRevisar = que === 'pagos' ? 'cobros' : 'pagos'
  const textos = textosRevisar(que)
  const tareas = useMemo(
    () =>
      (arreglarQ.data?.potreros ?? [])
        .filter((p) => !elegido || p.campoId === elegido.id)
        .flatMap((p) => p.avisos.map((a) => ({ p, a })))
        .sort((x, y) => x.a.urgencia - y.a.urgencia),
    [arreglarQ.data, elegido],
  )
  const enCartera = filtro === 'cheques' ? cheques(todos, hoy) : null

  // Un link del Inicio (`/agenda?mov=<id>`) abre ese pago o cobro.
  const [params, setParams] = useSearchParams()
  const movId = params.get('mov')
  const delLink = movId ? (venc.data?.find((x) => x.id === movId) ?? null) : null
  if (delLink && abierto?.id !== delLink.id) setAbierto(delLink)
  useEffect(() => {
    if (!movId || !venc.data) return
    setParams(
      (p) => {
        p.delete('mov')
        return p
      },
      { replace: true },
    )
  }, [movId, venc.data, setParams])

  const entra = (i: number) => (reducir ? {} : { initial: { opacity: 0, y: 10 }, animate: { opacity: 1, y: 0 }, transition: { duration: 0.4, delay: i * 0.05, ease: CURVA } })

  return (
    <div className="ancho-pagina mx-auto flex w-full flex-col gap-5">
      {/* El encabezado, como el del Inicio (Lau, 08/11): qué es, cuánto se mueve y lo vencido. Nada más. */}
      <motion.div {...entra(0)}>
        <Cabecera imagen={campoArriba} posicion="50% 50%" encima={<CampoVisto campos={campos} elegido={elegido} />}>
          <h1 className="t-pagina text-texto">Agenda</h1>
          <p className="mt-2 max-w-[600px] text-[17px] leading-snug text-texto-suave">
            {sale4 || entra4 ? (
              <>
                En las próximas 4 semanas pagás <b className="t-cifra text-estado-problema-texto">{fmtCompact(sale4)}</b> y cobrás <b className="t-cifra text-estado-bien-texto">{fmtCompact(entra4)}</b>.
              </>
            ) : (
              'No hay nada por pagar ni cobrar en las próximas 4 semanas.'
            )}
          </p>
          {vencidos.length > 0 && (
            <div className="mt-3 flex flex-wrap gap-2">
              {(['pagos', 'cobros'] as const).map(
                (q) =>
                  sinMarcar[q].length > 0 && (
                    <button key={q} type="button" onClick={() => abrirRevisar(q)} className="group inline-flex h-10 items-center gap-2.5 rounded-full bg-estado-problema-suave pr-3 pl-4 text-[14.5px] font-bold text-estado-problema-texto transition-colors hover:bg-[#f0cfc9]">
                      <span className="size-2 rounded-full bg-estado-problema" />
                      {avisoVencidos(q, sinMarcar[q].length)}
                      <span className="font-semibold text-estado-problema-texto/75">· Revisarlos</span>
                      <span className="grid size-6 place-items-center rounded-full bg-estado-problema text-superficie transition-transform group-hover:translate-x-0.5">
                        <Icono nombre="Siguiente" tamano={16} />
                      </span>
                    </button>
                  ),
              )}
            </div>
          )}
        </Cabecera>
      </motion.div>

      {/* Las herramientas, arriba de lo que manejan: qué mostrar y cómo verlo a la izquierda, anotar a la derecha. */}
      {/* Sin cajas (Lau, 08/11: demasiadas burbujas): pestañas de texto con su subrayado; la única caja, anotar. */}
      <motion.div {...entra(1)} className="flex flex-wrap items-end justify-between gap-3 border-b border-borde">
        <div className="flex flex-wrap items-end gap-8">
        <div role="radiogroup" aria-label="Qué mostrar" className="flex flex-wrap gap-6">
          {(
            [
              ['todo', 'Todo'],
              ['pagos', 'Lo que pago'],
              ['cobros', 'Lo que cobro'],
              ['cheques', 'Cheques'],
            ] as [Filtro, string][]
          ).map(([v, t]) => (
            <button key={v} type="button" role="radio" aria-checked={filtro === v} onClick={() => setFiltro(v)} className={cn('-mb-px border-b-2 pb-3 text-[15px] font-bold transition-colors', filtro === v ? 'border-principal text-texto' : 'border-transparent text-texto-suave hover:text-texto')}>
              {t}
            </button>
          ))}
        </div>
        <span aria-hidden className="mb-3 h-5 w-px bg-borde" />
        <div role="radiogroup" aria-label="Verlo como" className="flex gap-6">
          {(
            [
              ['calendario', 'Calendario', 'Agenda'],
              ['lista', 'Lista por semana', 'Comprobante'],
            ] as const
          ).map(([v, t, ic]) => (
            <button key={v} type="button" role="radio" aria-checked={forma === v} onClick={() => elegirForma(v)} className={cn('-mb-px inline-flex items-center gap-2 border-b-2 pb-3 text-[15px] font-bold transition-colors', forma === v ? 'border-principal text-texto' : 'border-transparent text-texto-suave hover:text-texto')}>
              <Icono nombre={ic} tamano={16} />
              {t}
            </button>
          ))}
        </div>
        </div>
        {empresaId && (
          <AnotarPlata
            empresaId={empresaId}
            campoInicial={elegido?.id}
            vence
            renderTrigger={(abrir) => (
              <button type="button" onClick={() => abrir()} className="mb-2 inline-flex h-10 items-center gap-2.5 rounded-full bg-principal py-1 pr-1 pl-4 text-[14.5px] font-bold text-principal-texto hover:bg-terracota-600">
                Anotar un pago o un cobro
                <span className="grid size-8 place-items-center rounded-full bg-acento text-acento-texto">
                  <Icono nombre="Agregar" tamano={16} />
                </span>
              </button>
            )}
          />
        )}
      </motion.div>
      {enCartera && (
        <p className="-mt-2 text-[15px] text-texto-suave">
          Cheques: tenés <b className="t-cifra text-estado-bien-texto">{fmtCompact(enCartera.enCartera)}</b> para cobrar y diste <b className="t-cifra text-estado-problema-texto">{fmtCompact(enCartera.emitidos)}</b> que te van a debitar.
        </p>
      )}

      <PanelLateral chico abierto={revisar.abierto} onCerrar={cerrarRevisar} titulo={textos.titulo} bajada={textos.bajada} ancho>
        {venc.isLoading ? (
          <div className="h-40 animate-pulse rounded-[16px] bg-superficie-hundida" aria-busy />
        ) : sinMarcar[que].length > 0 ? (
          <YaPagaste key={`${que}-${sinMarcar[que].map((v) => v.id).join()}`} que={que} vencidos={sinMarcar[que]} hoy={hoy} onAbrir={(v) => (setRevisar({ abierto: false, pedido: que }), setDesdeRevisar(true), setAbierto(v))} />
        ) : (
          <p className="text-[15.5px] text-texto">{textos.vacio}</p>
        )}
        {/* El otro panel, si también tiene cosas: se pasa sin cerrar. */}
        {!venc.isLoading && sinMarcar[otro].length > 0 && (
          <button type="button" onClick={() => abrirRevisar(otro)} className="group mt-4 flex w-full items-center justify-between gap-3 rounded-[14px] border-[1.5px] border-borde bg-superficie px-4 py-3 text-left text-[15px] font-bold text-texto hover:border-principal hover:text-principal">
            {avisoDelOtro(que, sinMarcar[otro].length)}
            <span className="shrink-0 font-semibold text-principal">Verlos</span>
          </button>
        )}
      </PanelLateral>

      {forma === 'calendario' ? (
        venc.isLoading ? (
          <div className="h-[520px] animate-pulse rounded-[24px] bg-superficie-hundida" aria-busy />
        ) : (
          <AgendaCalendario key={mesPedido ?? 'hoy'} mesInicial={mesPedido ?? undefined} items={items} tareas={tareasVistas} hoy={hoy} empresaId={empresaId} campoId={elegido?.id} onAbrir={setAbierto} />
        )
      ) : (
        <>
      {/* Las semanas: una sola superficie, cada semana una franja. */}
      <motion.section aria-label="Las próximas semanas" className="overflow-hidden rounded-[24px] border border-borde bg-superficie">
        {venc.isLoading ? (
          <div className="h-[320px] animate-pulse bg-superficie-hundida" aria-busy />
        ) : venc.error ? (
          <p className="p-6 text-texto-suave">No pudimos cargar la Agenda. Revisá la conexión y probá de nuevo.</p>
        ) : (
          tramos(semanas, filtro === 'todo' ? tareas : []).map((t) =>
            t.vacias ? <SemanasVacias key={t.vacias[0]!.desde} semanas={t.vacias} /> : <FranjaSemana key={t.s.desde} s={t.s} hoy={hoy} tareas={t.tareas} empresaId={empresaId} onAbrir={setAbierto} />,
          )
        )}
        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-borde px-6 py-4">
          <p className="text-[14.5px] text-texto-suave">Lo que ya pagaste o cobraste está en Plata, en los movimientos.</p>
          <button type="button" onClick={() => setCuantas((c) => c + 4)} className="h-11 rounded-full border-[1.5px] border-principal px-5 text-[15px] font-bold text-principal hover:bg-principal-suave">
            Ver 4 semanas más
          </button>
        </div>
      </motion.section>

        </>
      )}

      {empresaId && <PagarPanel item={abierto} empresaId={empresaId} onCerrar={() => (setAbierto(null), setDesdeRevisar(false))} onVolver={desdeRevisar ? () => (setAbierto(null), setDesdeRevisar(false), setRevisar((r) => ({ ...r, abierto: true }))) : undefined} />}
    </div>
  )
}

/** «¿Ya pagaste esto?» o «¿Ya cobraste esto?»: lo vencido sin marcar de un tipo, tildado, para resolverlo de una vez. */
function YaPagaste({ que, vencidos, hoy, onAbrir }: { que: QueRevisar; vencidos: Vencimiento[]; hoy: string; onAbrir: (v: Vencimiento) => void }) {
  const textos = textosRevisar(que)
  const liquidar = useLiquidar()
  const revertir = useRevertirLiquidacion()
  const [tildados, setTildados] = useState<Set<string>>(() => new Set())
  const elegidos = vencidos.filter((v) => tildados.has(v.id))

  async function marcar() {
    {
      // El día que vencía: es cuando casi seguro se pagó.
      for (const v of elegidos) await liquidar.mutateAsync({ id: v.id, fecha: v.fechaVencimiento! })
      return () => toast.success(`Listo: ${textos.listo(elegidos.length)}`, {
        description: elegidos.length === 1 ? 'Pasó a Plata con la fecha en que vencía.' : 'Pasaron a Plata con la fecha en que vencían.',
        action: { label: 'Deshacer', onClick: () => elegidos.forEach((v) => revertir.mutate({ id: v.id, fechaVencimiento: v.fechaVencimiento, fechaCobroPago: v.fechaVencimiento })) },
      })
    }
  }
  // «Listo» en el botón (o el motivo si no sale); después el aviso con su Deshacer.
  const marcarAccion = useAccion(marcar)

  return (
    <section aria-label={que === 'pagos' ? 'Pagos vencidos sin marcar' : 'Cobros vencidos sin marcar'}>
      <Boton accion={marcarAccion} disabled={marcarAccion.estado === 'reposo' && !elegidos.length} className="mb-2 h-12 w-full rounded-full px-6 text-[15.5px] font-bold disabled:opacity-40">
        {elegidos.length ? textos.marcar(elegidos.length) : textos.tildar}
      </Boton>
      <button type="button" onClick={() => setTildados(elegidos.length === vencidos.length ? new Set() : new Set(vencidos.map((v) => v.id)))} className="mb-1 h-10 rounded-full border-[1.5px] border-borde bg-superficie px-4 text-[14.5px] font-bold text-texto hover:border-principal hover:text-principal">
        {elegidos.length === vencidos.length ? 'Destildar todas' : 'Tildar todas'}
      </button>
      <ul className="divide-y divide-borde">
        {vencidos.map((v) => {
          const si = tildados.has(v.id)
          const cobro = v.tipo === 'ingreso'
          const dias = Math.round((Date.parse(`${hoy}T12:00:00`) - Date.parse(`${v.fechaVencimiento}T12:00:00`)) / 86_400_000)
          return (
            <li key={v.id} className="flex items-center gap-1 py-1.5">
              {/* El tilde con un área grande para tocar; el resto de la fila abre el detalle. */}
              <button
                type="button"
                role="checkbox"
                aria-checked={si}
                aria-label={`${si ? 'Destildar' : 'Tildar'}: ${tituloDe(v)}`}
                onClick={() =>
                  setTildados((t) => {
                    const n = new Set(t)
                    if (si) n.delete(v.id)
                    else n.add(v.id)
                    return n
                  })
                }
                className="group/tilde grid size-12 shrink-0 place-items-center rounded-[14px] transition-colors hover:bg-principal-suave"
              >
                <span className={cn('grid size-7 place-items-center rounded-[8px] border-2 transition-colors', si ? 'border-principal bg-principal text-principal-texto' : 'border-texto/40 bg-superficie group-hover/tilde:border-principal')}>{si && <Icono nombre="Guardar" tamano={16} />}</span>
              </button>
              <button type="button" onClick={() => onAbrir(v)} className="group flex min-w-0 flex-1 items-center gap-4 rounded-[14px] border-[1.5px] border-transparent px-3 py-2.5 text-left transition-colors hover:border-principal/50 hover:bg-principal-suave/70">
                <span className="w-12 shrink-0 text-[14px] font-semibold text-texto-suave">
                  {Number(v.fechaVencimiento!.slice(8))} {mesCorto(v.fechaVencimiento!)}
                </span>
                {/* El concepto entero, en los renglones que haga falta (AGE-04: se cortaba). El panel ya dice si es pago o cobro. */}
                <span className="min-w-0 flex-1">
                  <span className="block text-[16px] leading-snug font-semibold [overflow-wrap:anywhere] text-texto group-hover:text-principal">{tituloDe(v)}</span>
                  <span className="mt-0.5 block text-[14px] leading-snug [overflow-wrap:anywhere] text-texto-suave">{[v.contraparte, v.campo, `venció hace ${dias} ${dias === 1 ? 'día' : 'días'}`].filter(Boolean).join(' · ')}</span>
                </span>
                <span className={cn('t-cifra shrink-0', cobro ? 'text-estado-bien-texto' : 'text-estado-problema-texto')}>
                  {cobro ? '+' : '−'}
                  {pesos(v.monto)}
                </span>
                <span className="grid size-8 shrink-0 place-items-center rounded-full text-texto-suave transition-colors group-hover:bg-principal group-hover:text-principal-texto">
                  <Icono nombre="Siguiente" tamano={16} />
                </span>
              </button>
            </li>
          )
        })}
      </ul>
    </section>
  )
}

type Tarea = { p: { key: string; observacionId: string; potrero: string; campo: string; cabezas: number; hace: number }; a: { key: string; tipo: Parameters<typeof SeSoluciono>[0]['senal']['tipo']; nivel: Nivel; titulo: string } }

/** Las semanas en tramos: las que tienen algo, de a una; las vacías seguidas, juntas en una línea. */
function tramos(semanas: Semana[], tareas: Tarea[]) {
  const out: ({ s: Semana; tareas: Tarea[]; vacias?: undefined } | { vacias: Semana[] })[] = []
  semanas.forEach((s, i) => {
    const t = i === 0 ? tareas : []
    if (s.cosas.length || t.length) return void out.push({ s, tareas: t })
    const prev = out[out.length - 1]
    if (prev?.vacias) prev.vacias.push(s)
    else out.push({ vacias: [s] })
  })
  return out
}

/** Una o varias semanas sin nada: una línea fina, que no compita con lo que sí hay. */
function SemanasVacias({ semanas }: { semanas: Semana[] }) {
  const a = semanas[0]!
  const b = semanas[semanas.length - 1]!
  const titulo = semanas.length === 1 ? a.titulo : `Del ${Number(a.desde.slice(8))} de ${mesCorto(a.desde)} al ${Number(b.hasta.slice(8))} de ${mesCorto(b.hasta)}`
  return (
    <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1 border-b border-borde bg-superficie-hundida/40 px-5 py-3.5 last:border-b-0">
      <span className="text-[15px] font-bold text-texto-suave">{titulo}</span>
      <span className="text-[14.5px] text-texto-suave/80">Nada que pagar ni cobrar.</span>
    </div>
  )
}

/**
 * Una semana con cosas, como un mes de Movimientos (Lau, 24/11): arriba cuál es y cuánto
 * pagás y cobrás; debajo cada día como separador y sus cosas en filas.
 */
function FranjaSemana({ s, hoy, tareas, empresaId, onAbrir }: { s: Semana; hoy: string; tareas: Tarea[]; empresaId: string; onAbrir: (v: Vencimiento) => void }) {
  const rango = `${Number(s.desde.slice(8))} de ${mesCorto(s.desde)} al ${Number(s.hasta.slice(8))} de ${mesCorto(s.hasta)}`
  const actual = s.desde <= hoy && hoy <= s.hasta
  const titulo = s.titulo.startsWith('Del') ? rango.charAt(0).toUpperCase() + rango.slice(1) : s.titulo
  return (
    <div className="border-b border-borde last:border-b-0">
      <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 bg-superficie px-5 py-4">
        <h2 className="flex flex-wrap items-baseline gap-x-2 text-[17px] font-bold text-texto">
          {titulo}
          {!s.titulo.startsWith('Del') && <span className="font-medium text-texto-suave">{rango}</span>}
          {actual && <span className="self-center rounded-full bg-principal-suave px-2 py-0.5 text-[11.5px] font-bold text-principal">Ahora</span>}
        </h2>
        {(s.sale > 0 || s.entra > 0) && (
          <p className="flex gap-3 text-[13.5px] text-texto-suave">
            {s.sale > 0 && (
              <span>
                Pagás <b className="t-cifra text-texto">{fmtCompact(s.sale)}</b>
              </span>
            )}
            {s.entra > 0 && (
              <span>
                Cobrás <b className="t-cifra text-estado-bien-texto">{fmtCompact(s.entra)}</b>
              </span>
            )}
          </p>
        )}
      </div>
      <ul className="flex flex-col divide-y divide-borde/60 border-t border-borde/60">
        {s.cosas.map((x, i) => {
          const f = fechaDeCosa(x)
          const nuevoDia = i === 0 || fechaDeCosa(s.cosas[i - 1]!) !== f
          return (
            <Fragment key={keyDe(x)}>
              {nuevoDia && <Dia ymd={f} />}
              {x.tipo === 'plata' ? <Cosa v={x.v} hoy={hoy} onAbrir={onAbrir} /> : <FilaTareaAgenda t={x.t} hoy={hoy} />}
            </Fragment>
          )
        })}
        {tareas.length > 0 && (
          <li role="presentation" className="bg-fondo/60 px-5 pt-3 pb-1.5 text-[12px] font-bold tracking-[0.04em] text-texto-suave uppercase">
            En el campo
          </li>
        )}
        {tareas.map((t) => (
          <li key={`${t.p.key}-${t.a.key}`} className="flex items-center gap-3.5 px-5 py-3.5">
            <span aria-hidden className="grid size-9 shrink-0 place-items-center rounded-full bg-superficie-hundida">
              <span className={cn('size-2.5 rounded-full', COLOR_NIVEL[t.a.nivel])} />
            </span>
            <div className="min-w-0 flex-1">
              <p className="truncate text-[15px] font-semibold text-texto">
                {t.a.titulo} en el {t.p.potrero}
              </p>
              <p className="mt-0.5 truncate text-[13px] text-texto-suave">{[t.p.campo, t.p.cabezas > 0 ? `${t.p.cabezas} animales adentro` : null, `lo vio la recorrida ${haceLabel(t.p.hace)}`].filter(Boolean).join(' · ')}</p>
            </div>
            <SeSoluciono senal={{ potreroId: t.p.key, observacionId: t.p.observacionId, tipo: t.a.tipo }} empresaId={empresaId} />
          </li>
        ))}
      </ul>
    </div>
  )
}
