import { FaltanGastos } from '@/features/analitica/tropero/faltan-gastos'
import { AlquilerPorEnlace } from '@/features/analitica/tropero/alquiler-por-enlace'
import { FaltaAlquiler } from '@/features/analitica/tropero/falta-alquiler'
import { useMemo, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { motion, useReducedMotion } from 'framer-motion'
import { Icono } from '@/components/tropero/icono'
import { CampoVisto } from '@/features/campos/campo-visto'
import { useCampoDesdeUrl, useCampoElegido } from '@/features/campos/campo-elegido'
import { actividadLabel, fmtCompact, gastosPorCategoria, montoExacto, porActividad, porCampo } from '@/features/analitica/compute'
import { useMovimientos, usePendientes } from '@/features/analitica/hooks'
import { useCampos } from '@/features/campos/hooks'
import { useGordoActual, useNovilloCanuelas } from '@/features/cotizaciones/hooks'
import { useEmpresa } from '@/features/empresa/use-empresa'
import { hoyLocal } from '@/lib/fecha'
import { cn } from '@/lib/utils'
import trigal from '@/assets/tropero/trigal.webp'
import { Cabecera } from '@/components/tropero/cabecera'
import { useDolarHistorico } from './dolar'
import { AnotarPlata } from './anotar-plata'
import { MesAMes } from './mes-a-mes'
import { ElegirPeriodo } from './elegir-periodo'
import { montoDeLoQueViene, sinContrato } from '@/features/agenda/tropero/agenda'
import { avisosParaMejorar, campanas as porCampana, comparacionCorta, contraDe, delPeriodo, gastosUsdPorCategoria, mesAMes, mesMasApretado, periodos, proximos, rangoDePeriodo, resumenPeriodo, type Aviso, type Periodo } from './plata'
import { usePermiso } from '@/features/empresa/use-permiso'
import { useNuevosPlata } from '@/features/analitica/hooks'
import { Chevron, PanelDeDondeSale, VerDeDondeSale } from './de-donde-sale'
import { origenes, type Origen } from './origen'

const CURVA = [0.22, 1, 0.36, 1] as const

const pesos = (n: number) => fmtCompact(n)
const conSigno = (n: number) => (n >= 0 ? `+${fmtCompact(n)}` : fmtCompact(n))
const diaYmes = (ymd: string) => {
  const d = new Date(`${ymd}T12:00:00`)
  // Con el mes: «Sábado 19» solo no dice si es este mes o el que viene.
  return d.toLocaleDateString('es-AR', { weekday: 'long', day: 'numeric', month: 'long' }).replace(/^\w/, (c) => c.toUpperCase())
}

/**
 * Plata (rediseño, Figma página 35 «Plata · La plata»). Arriba, cómo vienen los
 * últimos 12 meses y la comparación en dólares; después lo que viene, en qué se
 * va y qué rinde. El campo es el de la barra izquierda.
 */
export function PlataPage() {
  const cargaPlata = usePermiso('plata').carga
  const nuevos = useNuevosPlata(cargaPlata)
  const empresaId = useEmpresa().data?.empresa_id ?? ''
  const movs = useMovimientos()
  const pend = usePendientes()
  const dolar = useDolarHistorico()
  const pedido = useCampoDesdeUrl()
  const identidad = useCampoElegido()
  const campoId = pedido ?? identidad.elegido?.id ?? null
  const reducir = useReducedMotion()
  const navigate = useNavigate()
  const [vista, setVista] = useState<'actividad' | 'campo'>('campo')
  // Plata transparente (TASK-080): el número tocado y, debajo, sus movimientos.
  // Lo tocado vale para el campo, el período y la vista en que se tocó: si cambian, se cierra.
  const [tocado, setTocado] = useState<{ o: Origen; ctx: string } | null>(null)
  const setOrigen = (o: null) => setTocado(o)
  const tocar = (o: Origen) => setTocado((x) => (x?.o.clave === o.clave && x.ctx === ctx ? null : { o, ctx }))
  // El período elegido: uno de los tres de siempre o las fechas del calendario (Lau, 24/11).
  const [elegido, setElegido] = useState<Periodo | null>(null)
  const hoy = hoyLocal()
  const campos = useCampos()
  // El precio del gordo como en la barra de arriba: el más reciente, a igual fecha el manual.
  const manualQ = useGordoActual(empresaId)
  const canuelasQ = useNovilloCanuelas()
  const manual = manualQ.data
  const canuelas = canuelasQ.data
  const gordo = (canuelas && (!manual || canuelas.fecha > manual.fecha) ? canuelas.valor : manual?.valor) ?? null
  const serie = useMemo(() => dolar.data ?? [], [dolar.data])
  const todos = useMemo(() => periodos(hoy), [hoy])
  const periodo = elegido ?? todos[0]!

  const delCampo = useMemo(() => (movs.data ?? []).filter((m) => !campoId || m.campo_id === campoId), [movs.data, campoId])
  const pendientes = useMemo(() => (pend.data ?? []).filter((p) => !campoId || p.campoId === campoId), [pend.data, campoId])
  const anio = useMemo(() => resumenPeriodo(delCampo, periodo, serie), [delCampo, periodo, serie])
  const doce = useMemo(() => delPeriodo(delCampo, periodo.desde, periodo.hasta), [delCampo, periodo.desde, periodo.hasta])
  const filasCampana = useMemo(() => porCampana(delCampo, hoy, serie), [delCampo, hoy, serie])
  const todosGastos = useMemo(() => gastosPorCategoria(doce, 'caja'), [doce])
  const gastos = todosGastos.slice(0, 5)
  const totalGastos = todosGastos.reduce((s, g) => s + g.monto, 0) || 1
  const apretado = mesMasApretado(pendientes, hoy)
  const meses = useMemo(() => mesAMes(delCampo, pendientes, hoy), [delCampo, pendientes, hoy])
  const viene = proximos(pendientes, hoy, 4)
  const rinde = vista === 'campo' ? porCampo(doce, 'caja').map((c) => ({ ...c, key: c.campoId })) : porActividad(doce, 'caja').map((a) => ({ ...a, key: a.actividad, nombre: a.actividad === 'sin' ? 'Sin actividad' : actividadLabel[a.actividad] }))
  const maxRinde = Math.max(...rinde.map((r) => Math.abs(r.resultado)), 1)
  const hectareas = new Map((campos.data ?? []).map((c) => [c.id, c.hectareas]))
  const avisos = avisosParaMejorar({
    apretado,
    gordo,
    gastosAhora: gastosUsdPorCategoria(delCampo, periodo.desde, periodo.hasta, serie),
    gastosAntes: gastosUsdPorCategoria(delCampo, periodo.antesDesde, periodo.antesHasta, serie),
    campos: porCampo(doce, 'caja').map((c) => ({ campoId: c.campoId, nombre: c.nombre, resultado: c.resultado, gastos: c.gastos, ingresos: c.ingresos, hectareas: hectareas.get(c.campoId) ?? null })),
    periodo,
  })
  const ctx = `${campoId}|${periodo.desde}|${periodo.hasta}|${vista}`
  const origen = tocado?.ctx === ctx ? tocado.o : null
  const entra = (i: number) => (reducir ? {} : { initial: { opacity: 0, y: 10 }, animate: { opacity: 1, y: 0 }, transition: { duration: 0.4, delay: i * 0.06, ease: CURVA } })

  // Todo junto o nada (Lau, 07/11): si se muestra antes de tener el dólar, lo anotado y el gordo,
  // «Para mejorar» y «Mes a mes» aparecen y cambian solos (el parpadeo).
  if (movs.isLoading || pend.isLoading || dolar.isLoading || campos.isLoading || manualQ.isLoading || canuelasQ.isLoading) return <div className="mx-auto h-[400px] w-full ancho-pagina animate-pulse rounded-[24px] bg-superficie-hundida" aria-busy />
  if (movs.error) return <p className="text-texto-suave">No pudimos cargar la plata. Revisá la conexión y probá de nuevo.</p>

  const vacio = delCampo.length === 0
  const ganando = anio.resultado >= 0
  const comparacion = comparacionCorta(anio)
  const contra = contraDe(periodo)
  const verbo = periodo.enCurso ? (ganando ? 'Van ganando' : 'Van perdiendo') : ganando ? 'Ganaron' : 'Perdieron'

  const anotar = (abrir: () => void, texto: string, secundario = false) => (
    <button
      type="button"
      onClick={abrir}
      className={cn(
        'inline-flex h-12 items-center gap-3 rounded-full py-1 pr-1 text-[15.5px] font-bold transition-colors',
        secundario ? 'bg-acento px-5 text-acento-texto hover:opacity-90' : 'bg-principal pl-5 text-principal-texto hover:bg-terracota-600',
      )}
    >
      {texto}
      {!secundario && (
        <span className="grid size-10 place-items-center rounded-full bg-acento text-acento-texto">
          <Icono nombre="Agregar" tamano={16} />
        </span>
      )}
    </button>
  )

  return (
    <div className="mx-auto flex w-full ancho-pagina flex-col gap-8">
      {/* El encabezado, como el de cada sección (Lau, 06/11): el resultado del período y lo que se hace. */}
      <motion.div {...entra(0)}>
        <Cabecera imagen={trigal} posicion="50% 62%" encima={<CampoVisto campos={identidad.campos} elegido={identidad.campos.find((c) => c.id === campoId) ?? null} />} derecha={
            <>
              <Link to={`/analitica/movimientos?rango=${rangoDePeriodo(periodo)}`} className="inline-flex h-10 items-center gap-2 rounded-full border-[1.5px] border-borde bg-superficie px-4 text-[14.5px] font-bold text-texto hover:border-principal hover:text-principal">
                Ver los movimientos
                <Icono nombre="Siguiente" tamano={16} />
              </Link>
            </>
          }>
          <div className="flex flex-wrap items-center gap-3">
            <h1 className="t-pagina text-texto">Plata</h1>
            {!vacio && (
              <div className="self-end pb-1">
                <ElegirPeriodo periodos={todos} periodo={periodo} onElegir={setElegido} hoy={hoy} />
              </div>
            )}
          </div>
          {vacio ? (
            <p className="mt-3 text-[17px] text-texto-suave">Anotá el primer gasto y mirá cómo viene el campo.</p>
          ) : (
            <div className="mt-4 flex flex-wrap items-end gap-x-8 gap-y-3">
              {/* El número no es el botón: abajo, «Ver de dónde sale ›» (Lau, 10/12). */}
              <div>
                <p className="text-[14.5px] font-semibold text-texto-suave">{verbo}</p>
                <p className={cn('t-numero-hero', ganando ? 'text-estado-bien-texto' : 'text-estado-problema-texto')} title={montoExacto(Math.abs(anio.resultado))}>{pesos(Math.abs(anio.resultado))}</p>
                <VerDeDondeSale abierto={origen?.clave === 'resultado'} onTocar={() => tocar(origenes.resultado(doce))} etiqueta={`${verbo} ${pesos(Math.abs(anio.resultado))}`} className="-mb-2" />
              </div>
              {/* Entró y Salió: filas de lista, con la barra, el monto y el chevron al final. */}
              <div className="flex w-[340px] max-w-full flex-col gap-0.5">
                {[
                  { texto: 'Entró', valor: anio.entro, barra: 'bg-plata-entra', tono: 'text-estado-bien-texto', o: origenes.entro(doce) },
                  { texto: 'Salió', valor: anio.salio, barra: 'bg-plata-sale', tono: 'text-estado-problema-texto', o: origenes.salio(doce) },
                ].map((b) => {
                  const abierta = origen?.clave === b.o.clave
                  return (
                    <button
                      key={b.texto}
                      type="button"
                      onClick={() => tocar(b.o)}
                      aria-expanded={abierta}
                      aria-label={`${b.texto} ${pesos(b.valor)}: ver de dónde sale`}
                      className={cn('-mx-2.5 grid min-h-11 grid-cols-[48px_minmax(0,1fr)_auto_28px] items-center gap-3 rounded-[12px] py-1.5 pr-1 pl-2.5 text-left transition-colors hover:bg-superficie-hundida focus-visible:outline-2 focus-visible:outline-principal', abierta && 'bg-superficie-hundida')}
                    >
                      <span className="text-[14.5px] font-semibold text-texto-suave">{b.texto}</span>
                      <span aria-hidden className="h-2.5 overflow-hidden rounded-full bg-superficie-hundida">
                        <span className={cn('block h-full rounded-full', b.barra)} style={{ width: `${Math.max(b.valor > 0 ? 3 : 0, (b.valor / Math.max(anio.entro, anio.salio, 1)) * 100)}%` }} />
                      </span>
                      <span className={cn('t-cifra font-bold whitespace-nowrap', b.tono)} title={montoExacto(b.valor)}>{pesos(b.valor)}</span>
                      <Chevron abierto={abierta} />
                    </button>
                  )
                })}
                {comparacion && (
                  <p className="mt-1.5 h-[24px]">
                    <span className={cn('inline-flex h-full items-center gap-1 rounded-full px-2.5 text-[13px] font-bold whitespace-nowrap', comparacion.sube ? 'bg-estado-bien-suave text-estado-bien-texto' : 'bg-estado-problema-suave text-estado-problema-texto')}>
                      {comparacion.sube ? '▲' : '▼'} {comparacion.texto} {contra}
                    </span>
                  </p>
                )}
              </div>
            </div>
          )}
          {/* Lo que se hace con la plata, todo junto y a la vista. */}
          <div className="mt-5 flex flex-wrap gap-2.5">
            {empresaId && <span data-guia="analitica-cargar" className="contents"><AnotarPlata empresaId={empresaId} campoInicial={campoId ?? undefined} renderTrigger={(abrir) => anotar(() => abrir(), 'Anotar un movimiento')} /></span>}
          </div>
        </Cabecera>
        {/* Angosta: a lo ancho de la página, el monto queda lejos de lo que es. */}
        <div className="max-w-[760px]">
        </div>
      </motion.div>

      {/* Lo que cargaron otros y todavía no se miró (permisos, entrega 4). */}
      {(nuevos.data ?? 0) > 0 && (
        <motion.div {...entra(1)} className="flex flex-wrap items-center gap-4 rounded-[18px] border border-principal/30 bg-principal-suave/50 px-5 py-3.5">
          <span className="rounded-full bg-principal px-2.5 py-0.5 text-[13px] font-bold text-principal-texto">Nuevo</span>
          <p className="min-w-0 flex-1 text-[15px] font-semibold text-texto">
            {nuevos.data === 1 ? 'Alguien de tu equipo cargó un movimiento' : `Tu equipo cargó ${nuevos.data} movimientos`}
            <span className="block text-[13.5px] font-normal text-texto-suave">Ya cuentan en los números de abajo.</span>
          </p>
          <button type="button" onClick={() => navigate('/analitica/movimientos?nuevos=1')} className="inline-flex h-10 items-center rounded-full bg-principal px-4 text-[14.5px] font-bold text-principal-texto hover:bg-terracota-600">
            Revisarlos
          </button>
        </motion.div>
      )}

      <FaltanGastos campoId={campoId} />
      {empresaId && <FaltaAlquiler empresaId={empresaId} campoId={campoId} />}
      <AlquilerPorEnlace empresaId={empresaId} />

      {/* Para mejorar: lo que conviene mirar, cada cosa con adónde ir a hacer algo. */}
      {!vacio && avisos.length > 0 && (
        <motion.section {...entra(2)}>
          <h2 className="t-seccion pb-3 text-texto">Para mejorar</h2>
          <ul className="grid gap-3 sm:grid-cols-[repeat(auto-fit,minmax(190px,1fr))]">
            {avisos.map((a) => (
              <AvisoTarjeta key={a.id} aviso={a} onIr={() => {
                if (a.accion.campoId) identidad.elegir(a.accion.campoId)
                navigate(a.accion.a)
              }} />
            ))}
          </ul>
        </motion.section>
      )}

      {/* Mes a mes: lo que entró y salió, y lo anotado para los próximos meses. */}
      {!vacio && (
        <motion.section {...entra(2)} className="rounded-[22px] border border-borde bg-superficie px-7 pt-6 pb-3 shadow-[0_1px_0_rgba(19,27,22,0.04),0_12px_32px_-20px_rgba(19,27,22,0.25)]">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
            <h2 className="t-seccion text-texto">Mes a mes</h2>
            <p className="flex items-center gap-4 text-[13.5px] font-semibold text-texto-suave">
              <span className="flex items-center gap-1.5"><span aria-hidden className="size-2.5 rounded-[3px] bg-plata-entra" />Quedó a favor</span>
              <span className="flex items-center gap-1.5"><span aria-hidden className="size-2.5 rounded-[3px] bg-plata-sale" />En contra</span>
              <span className="flex items-center gap-1.5"><span aria-hidden className="size-2.5 rounded-[3px] bg-[repeating-linear-gradient(45deg,var(--texto-suave)_0_2px,transparent_2px_4px)]" />Anotado</span>
            </p>
          </div>
          <MesAMes meses={meses} apretado={apretado} marcado={origen?.clave.startsWith('mes:') ? origen.clave.slice(4) : null} onTocar={(ym) => tocar(origenes.mes(delCampo, ym))} />
        </motion.section>
      )}

      <div className="grid gap-10 lg:grid-cols-[minmax(0,1fr)_340px]">
        {/* Lo que viene: el mes más apretado y los próximos cobros y pagos. */}
        <motion.section {...entra(3)}>
          <div className="flex items-center justify-between gap-3 border-b border-borde pb-2">
            <h2 className="t-seccion text-texto">Lo que viene</h2>
            <button type="button" onClick={() => navigate('/agenda')} className="inline-flex h-9 items-center gap-1.5 rounded-full border-[1.5px] border-borde bg-superficie px-3.5 text-[14px] font-bold text-texto transition-colors hover:border-principal hover:text-principal">
              Ver la agenda
            </button>
          </div>
          {viene.length === 0 ? (
            <p className="py-6 text-[15px] text-texto-suave">No hay cobros ni pagos con fecha. Cuando anotes uno que vence, aparece acá y en la Agenda.</p>
          ) : (
            <ul>
              {viene.map((p) => (
                <Fila
                  key={p.id}
                  color={p.tipo === 'ingreso' ? 'bg-estado-bien' : 'bg-acento'}
                  titulo={sinContrato(p.descripcion ?? '')}
                  detalle={diaYmes(p.fechaVencimiento!)}
                  derecha={<span className={cn('t-cifra font-bold', p.tipo === 'ingreso' ? 'text-estado-bien-texto' : 'text-texto')}>{montoDeLoQueViene(p, (n) => montoExacto(n, true))}</span>}
                />
              ))}
            </ul>
          )}
        </motion.section>

        {/* En qué se va: las categorías de gasto de los últimos 12 meses. */}
        <motion.section {...entra(3)}>
          <h2 className="t-seccion border-b border-borde pb-2 text-texto">En qué se va</h2>
          {gastos.length === 0 ? (
            <p className="py-6 text-[15px] text-texto-suave">Cuando anotes gastos, acá ves en qué se va la plata.</p>
          ) : (
            <ul className="flex flex-col gap-0.5 pt-2">
              {gastos.map((g) => {
                const abierta = origen?.clave === `cat:${g.nombre}`
                const pct = Math.round((g.monto / totalGastos) * 100)
                return (
                  <li key={g.nombre}>
                    <button
                      type="button"
                      onClick={() => tocar(origenes.categoria(doce, g.nombre))}
                      aria-expanded={abierta}
                      aria-label={`${g.nombre} ${pesos(g.monto)}, ${pct} %: ver de dónde sale`}
                      className={cn('-mx-2.5 grid w-[calc(100%+20px)] min-h-11 grid-cols-[minmax(0,1fr)_auto_28px] items-center gap-x-3 gap-y-1.5 rounded-[12px] py-2 pr-1 pl-2.5 text-left transition-colors hover:bg-superficie-hundida focus-visible:outline-2 focus-visible:outline-principal', abierta && 'bg-superficie-hundida')}
                    >
                      <span className="truncate text-[14.5px] font-semibold text-texto">{g.nombre}</span>
                      <span className="shrink-0 text-[14.5px]">
                        <span className="cifra font-bold text-texto" title={montoExacto(g.monto)}>{pesos(g.monto)}</span>
                        <span className="cifra ml-1.5 text-texto-suave">{pct} %</span>
                      </span>
                      <Chevron abierto={abierta} className="row-span-2" />
                      <span aria-hidden className="col-span-2 block h-2 overflow-hidden rounded-full bg-superficie-hundida">
                        <span className="block h-full rounded-full bg-plata-sale" style={{ width: `${Math.max(3, (g.monto / totalGastos) * 100)}%` }} />
                      </span>
                    </button>
                  </li>
                )
              })}
            </ul>
          )}
        </motion.section>
      </div>

      {/* Qué rinde: por campo o por actividad, en los últimos 12 meses. */}
      <motion.section {...entra(4)}>
        <div className="flex items-center justify-between gap-3 border-b border-borde pb-3">
          <h2 className="t-seccion text-texto">Qué rinde</h2>
          <div role="tablist" aria-label="Qué rinde" className="flex gap-1 rounded-full bg-superficie-hundida p-1">
            {(['campo', 'actividad'] as const).map((v) => (
              <button key={v} type="button" role="tab" aria-selected={vista === v} onClick={() => setVista(v)} className={cn('h-9 rounded-full px-4 text-[14.5px] font-bold transition-colors', vista === v ? 'bg-principal text-principal-texto' : 'text-texto hover:bg-superficie')}>
                {v === 'campo' ? 'Por campo' : 'Por actividad'}
              </button>
            ))}
          </div>
        </div>
        {rinde.length === 0 ? (
          <p className="py-6 text-[15px] text-texto-suave">Con lo que entra y sale de cada {vista === 'campo' ? 'campo' : 'actividad'}, acá ves cuál deja plata.</p>
        ) : (
          <ul>
            {rinde.map((r) => {
              const ancho = (Math.abs(r.resultado) / maxRinde) * 50
              const o = vista === 'campo' ? origenes.campo(doce, r.key, r.nombre) : origenes.actividad(doce, r.key, r.nombre)
              const abierta = origen?.clave === o.clave
              return (
                <li key={r.key} className="border-b border-borde/70 last:border-b-0">
                <button
                  type="button"
                  onClick={() => tocar(o)}
                  aria-expanded={abierta}
                  aria-label={`${r.nombre} ${conSigno(r.resultado)}: ver de dónde sale`}
                  className={cn('grid min-h-11 w-full grid-cols-[minmax(0,220px)_minmax(0,1fr)_110px_28px] items-center gap-5 py-3.5 pr-1 pl-3 text-left transition-colors hover:bg-superficie-hundida focus-visible:outline-2 focus-visible:outline-principal', abierta && 'bg-superficie-hundida')}
                >
                  <div className="min-w-0">
                    <p className="truncate text-[15.5px] font-bold text-texto">{r.nombre}</p>
                    <p className="truncate text-[13.5px] text-texto-suave">Entró {pesos(r.ingresos)}; salió {pesos(r.gastos)}</p>
                  </div>
                  <div className="relative h-3">
                    <span aria-hidden className="absolute inset-y-[-6px] left-1/2 w-px bg-texto/30" />
                    <span
                      aria-hidden
                      className={cn('absolute inset-y-0 rounded-[4px]', r.resultado >= 0 ? 'left-1/2 bg-plata-entra' : 'right-1/2 bg-plata-sale')}
                      style={{ width: `${Math.max(1, ancho)}%` }}
                    />
                  </div>
                  <span className={cn('t-cifra text-right font-bold', r.resultado >= 0 ? 'text-estado-bien-texto' : 'text-estado-problema-texto')} title={montoExacto(r.resultado, true)}>{conSigno(r.resultado)}</span>
                  <Chevron abierto={abierta} />
                </button>
                </li>
              )
            })}
          </ul>
        )}
        {vista === 'actividad' && rinde.some((r) => r.key === 'sin') && <p className="pt-3 text-[13.5px] text-texto-suave">Lo «sin actividad» se reparte cuando le digas a cada gasto si es de cría, invernada o agricultura.</p>}
      </motion.section>

      {/* Campaña por campaña: julio a junio, en pesos y en dólares. */}
      {filasCampana.length > 0 && (
        <motion.section {...entra(5)}>
          <h2 className="t-seccion border-b border-borde pb-3 text-texto">Campaña por campaña</h2>
          <table className="w-full text-left">
            <thead>
              <tr className="text-[13px] text-texto-suave">
                <th className="py-2.5 font-semibold">Campaña</th>
                <th className="py-2.5 text-right font-semibold">Entró</th>
                <th className="py-2.5 text-right font-semibold">Salió</th>
                <th className="py-2.5 text-right font-semibold">Resultado</th>
                <th className="py-2.5 text-right font-semibold">En dólares</th>
              </tr>
            </thead>
            <tbody>
              {filasCampana.map((c, i) => {
                const antes = filasCampana[i + 1]
                const cambio = c.usd != null && antes?.usd != null && !c.enCurso && antes.usd !== 0 ? (c.usd - antes.usd) / Math.abs(antes.usd) : null
                return (
                  <tr key={c.nombre} className="border-t border-borde/70">
                    <td className="py-3.5 text-[15.5px] font-bold text-texto">
                      {c.nombre}
                      {c.enCurso && <span className="ml-2 text-[13px] font-semibold text-texto-suave">hasta hoy</span>}
                    </td>
                    <td className="t-cifra py-3.5 text-right text-texto" title={montoExacto(c.entro)}>{pesos(c.entro)}</td>
                    <td className="t-cifra py-3.5 text-right text-texto" title={montoExacto(c.salio)}>{pesos(c.salio)}</td>
                    <td className={cn('t-cifra py-3.5 text-right font-bold', c.resultado >= 0 ? 'text-estado-bien-texto' : 'text-estado-problema-texto')} title={montoExacto(c.resultado, true)}>{conSigno(c.resultado)}</td>
                    <td className="t-cifra py-3.5 text-right text-texto">
                      {c.usd == null ? '—' : `${c.usd >= 0 ? '+' : '−'}US$ ${Math.round(Math.abs(c.usd) / 1000).toLocaleString('es-AR')} mil`}
                      {cambio != null && <span className={cn('ml-2 text-[14px] font-bold', cambio >= 0 ? 'text-estado-bien-texto' : 'text-estado-problema-texto')}>{cambio >= 0 ? '▲' : '▼'} {Math.round(Math.abs(cambio) * 100)} %</span>}
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </motion.section>
      )}

      {/* La key cambia al abrir: arranca de cero y sale con su animación. */}
      {/* De dónde sale cualquier número: en un panel al costado (Lau, 10/12). */}
      <PanelDeDondeSale origen={origen} onCerrar={() => setOrigen(null)} />
    </div>
  )
}

function Fila({ color, titulo, detalle, derecha }: { color: string; titulo: string; detalle: string; derecha: React.ReactNode }) {
  return (
    <li className="flex items-center gap-4 border-b border-borde/70 py-3 last:border-b-0">
      <span aria-hidden className={cn('h-9 w-1 shrink-0 rounded-full', color)} />
      <div className="min-w-0 flex-1">
        <p className="truncate text-[15.5px] font-bold text-texto">{titulo}</p>
        <p className="truncate text-[13.5px] text-texto-suave">{detalle}</p>
      </div>
      <div className="shrink-0">{derecha}</div>
    </li>
  )
}

function AvisoTarjeta({ aviso, onIr }: { aviso: Aviso; onIr: () => void }) {
  const max = Math.max(aviso.barras[0].valor, aviso.barras[1].valor, 1)
  return (
    <li className="flex flex-col rounded-[20px] border border-borde bg-superficie p-5">
      {/* De qué se trata (chico) y lo importante en una sola línea: las tres tarjetas quedan parejas. */}
      <span className={cn('flex max-w-full items-center gap-2 truncate text-[13px] font-bold tracking-[0.03em] uppercase', aviso.tono === 'mal' ? 'text-estado-problema-texto' : 'text-estado-atencion-texto')}>
        <span className={cn('size-2 shrink-0 rounded-full', aviso.tono === 'mal' ? 'bg-estado-problema' : 'bg-estado-atencion')} />
        {aviso.tema}
      </span>
      <p className={cn('t-numero mt-2.5 truncate', aviso.tono === 'mal' ? 'text-estado-problema-texto' : 'text-texto')}>{aviso.titulo}</p>
      {/* Las dos cifras, para verlo sin leer. */}
      <div className="mt-4 flex flex-col gap-2.5">
        {aviso.barras.map((b) => (
          <div key={b.texto}>
            <p className="flex items-baseline justify-between text-[13.5px]">
              <span className="font-semibold text-texto-suave">{b.texto}</span>
              <b className={cn('t-cifra', b.tono === 'entra' ? 'text-estado-bien-texto' : b.tono === 'sale' ? 'text-estado-problema-texto' : 'text-texto')}>{b.muestra}</b>
            </p>
            <span className="mt-1 block h-2 rounded-full bg-superficie-hundida">
              <span className={cn('block h-full rounded-full', b.tono === 'entra' ? 'bg-plata-entra' : b.tono === 'sale' ? 'bg-plata-sale' : 'bg-neutro-300')} style={{ width: `${Math.max(2, (b.valor / max) * 100)}%` }} />
            </span>
          </div>
        ))}
      </div>
      <p className="mt-3 line-clamp-2 min-h-[2lh] flex-1 text-[14px] leading-snug text-texto-suave">{aviso.detalle}</p>
      <button type="button" onClick={onIr} className="mt-4 inline-flex h-10 w-fit items-center gap-1.5 rounded-full border-[1.5px] border-principal px-4 text-[14px] font-bold text-principal hover:bg-principal hover:text-principal-texto">
        {aviso.accion.texto}
        <Icono nombre="Siguiente" tamano={16} />
      </button>
    </li>
  )
}
