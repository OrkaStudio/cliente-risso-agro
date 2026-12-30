import { lazy, Suspense, useEffect, useRef, useState, type ReactNode } from 'react'
import { useLocation, useNavigate, useSearchParams } from 'react-router-dom'
import { useQueryClient } from '@tanstack/react-query'
import { toast } from 'sonner'
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion'
import { BotonPrincipal, BotonChico, SUAVE } from '@/components/tropero/boton'
import { useAccion } from '@/components/tropero/use-accion'
import { CampoTexto } from '@/components/tropero/campo-texto'
import { Icono, type NombreIcono } from '@/components/tropero/icono'
import { PanelLateral } from '@/components/tropero/panel-lateral'
import { SumarCampo } from './sumar-campo'
import { Segmentos } from '@/components/tropero/segmentos'
import { MapErrorBoundary } from '@/components/map-error-boundary'
import { eliminarPotreroVacio, type CampoConPotreros } from '@/features/campos/api'
import { elegirCampo as elegirEnBarra, useAlElegirCampo, useCampoDesdeUrl, useCampoElegido, type CampoElegible } from '@/features/campos/campo-elegido'
import { CampoVisto } from '@/features/campos/campo-visto'
import { useActualizarCampo, useActualizarPotreroMapa, useCamposConPotreros, useInfraestructura, useUsoVisible } from '@/features/campos/hooks'
import { tipoCampoLabel } from '@/features/campos/labels'
import { usoDeEstado, usoToEstadoCiclo, type Uso } from '@/features/campos/use-campo-mapa'
import { useEmpresa } from '@/features/empresa/use-empresa'
import { usePermiso } from '@/features/empresa/use-permiso'
import { useAnimales } from '@/features/hacienda/hooks'
import { categoriaNombre, especiePorCategoria } from '@/features/hacienda/labels'
import { asignarDibujo, useMapa } from '@/features/mapa/api'
import { cerrarRendijas } from '@/features/mapa/estirar'
import { CargarLaborDialog } from '@/features/potrero/cargar-labor-dialog'
import { primerPendiente, useMapaPendiente } from '@/features/mapa/bloqueo'
import { estadoDe, hectareasDelBorde, partesDe, type CampoMapa, type LatLng } from '@/features/mapa/reglas'
import { hoyLocal } from '@/lib/fecha'
import { cn } from '@/lib/utils'
import { diasPorPotrero, type Dias } from './dias'
import { descansoPrevio, historiaDelPotrero, LABOR, type Hecho, type Labor, type MovimientoPotrero } from './historia'
import { MapaCampo, type Marca } from './mapa-campo'
import { antes, ddmm, useDatosDelCampo } from './datos-del-campo'
import { MapaCampos } from './mapa-campos'
import { ProgresoMapa } from './progreso-mapa'
import type { EntradaEditor } from './editor-campo'
import { AvisoCorto } from './aviso-corto'
import { BotonEliminarCampo, EliminarCampo } from './eliminar-campo'
import { EliminarPotrero } from './eliminar-potrero'
import { escribirNumero, numeroMal, partirNombre } from '@/features/campos/numero-potrero'
import { bordeDistinto, cruceHectareas, haCorta, leerHectareas, textoHectareas } from './hectareas'
import { AGUA, avisosDelCampo, lluviaDesde, PASTO, textoDias, ultimaPorPotrero, type Aviso, type Lluvia, type Observacion } from './panorama'
import { useQuienMira } from '@/features/empresa/use-quien-mira'
import { useNombres } from '@/features/empresa/use-nombres'
import { Autor } from '@/components/tropero/autor'

const TIPOS_MARCA: Marca['tipo'][] = ['molino', 'laguna', 'tranquera', 'manga']

const EditorCampo = lazy(() => import('./editor-campo'))

// Campos (rediseño, Figma «Mapa y potreros», nodo 1050:2). Arriba, el campo:
// cuál es, sus números y lo que pide atención. En el medio, el mapa (satélite
// con los potreros pintados por lo que tienen, o el croquis) y al lado lo del
// potrero tocado. Abajo, todos los potreros con lo que hay adentro de cada uno.
// Se dibuja aparte: mientras falte ubicar algo, o a pedido.

type Potrero = CampoConPotreros['potreros'][number]

/** El color de lo que tiene cada potrero: el mismo en el mapa, el croquis, la leyenda y la lista. */
const COLOR: Record<Uso, string> = {
  ganadero: 'var(--color-principal)',
  agricola: 'var(--color-trigo-400)',
  // Azul grisáceo calmo: el verde se perdía contra el pasto del satélite (Lau, 09/11).
  vacio: '#8aa5c4',
}
const USO_TEXTO: Record<Uso, string> = { ganadero: 'Con hacienda', agricola: 'Sembrado', vacio: 'Descansa' }
const ha = (n: number) => n.toLocaleString('es-AR', { maximumFractionDigits: 1 })
export function CamposPage() {
  const quien = useQuienMira()
  const { data: membresia } = useEmpresa()
  const empresaId = membresia?.empresa_id ?? ''
  const camposQ = useCamposConPotreros()
  const verUso = useUsoVisible()
  const mapaQ = useMapa(empresaId || undefined)
  const identidad = useCampoElegido()
  const qc = useQueryClient()
  const animalesQ = useAnimales()
  const campos = camposQ.data ?? []
  // El campo lo elige la barra izquierda; un link con ?campo= (tutorial, asistente) lo elige ahí.
  const pedido = useCampoDesdeUrl()
  const pendienteMapa = useMapaPendiente()
  // Primero el mapa (Lau, 30/10): mientras falte terminar un campo, Campos abre ése, uno por uno.
  const aTerminar = pendienteMapa && mapaQ.data ? primerPendiente(mapaQ.data) : null
  // El que se está armando se recuerda en esta visita: al dibujar el último potrero se ve su cierre.
  const [armando, setArmando] = useState<string | null>(null)
  if (aTerminar && armando !== aTerminar.id) setArmando(aTerminar.id)
  // Elegir otro campo en la barra (o desde un link) manda: se deja el que se estaba armando
  // (Lau, 07/12: «puse confirmar los potreros y como que me volvió para atrás»).
  // «Todos tus campos» es la vista general; sin el mapa, se arma el primero (el tutorial).
  const todos = !pedido && !identidad.elegido && campos.length > 1 && !pendienteMapa && !armando
  const campoId = todos ? '' : (aTerminar?.id ?? armando ?? (pedido && campos.some((c) => c.id === pedido) ? pedido : identidad.elegido?.id) ?? campos[0]?.id ?? '')
  // La barra no se toca: lo elegido es un filtro del productor, no del tutorial (Lau, 02/11).
  const campo = campos.find((c) => c.id === campoId)
  const mapa = mapaQ.data?.find((c) => c.id === campoId)
  const datosQ = useDatosDelCampo(empresaId, campoId, campo?.potreros.map((p) => p.id) ?? [])
  const infraQ = useInfraestructura(campoId)
  const [potreroId, setPotreroId] = useState<string | null>(null)
  // Un link con ?potrero= (el Inicio, un link viejo a /potrero/:id) elige su campo en la barra y abre su tarjeta.
  const [params, setParams] = useSearchParams()
  const pedidoPotrero = params.get('potrero')
  const delPedido = pedidoPotrero ? campos.find((c) => c.potreros.some((p) => p.id === pedidoPotrero)) : undefined
  if (pedidoPotrero && delPedido && potreroId !== pedidoPotrero) setPotreroId(pedidoPotrero)
  useEffect(() => {
    if (!pedidoPotrero || !camposQ.data) return
    if (delPedido) elegirEnBarra(delPedido.id)
    setParams(
      (p) => {
        p.delete('potrero')
        return p
      },
      { replace: true },
    )
  }, [pedidoPotrero, delPedido, camposQ.data, setParams])
  const [dibujar, setDibujar] = useState(false)
  /** La acción elegida en «Corregir el campo» o «Corregir el potrero»: al terminarla se vuelve al panel. */
  const [entrada, setEntrada] = useState<EntradaEditor | null>(null)

  // Las rendijas entre potreros (tiras de pocos metros que quedan porque dos dibujos del mismo alambrado no
  // coinciden justo) se cierran solas: cada una va al potrero de al lado (Lau, 15/12). Sólo quien puede
  // dibujar el campo, y nunca en medio de una corrección.
  const rendijasCerradas = useRef<string | null>(null)
  useEffect(() => {
    if (!mapa || !quien.dueno || dibujar) return
    const dibujadosAhora = mapa.potreros.flatMap((p) => (p.poligono ? [{ id: p.id, nombre: p.nombre, poligono: p.poligono as LatLng[] }] : []))
    const cambian = cerrarRendijas(partesDe(mapa), dibujadosAhora)
    if (!cambian.size) return
    const firma = `${mapa.id}:${[...cambian].map(([id, u]) => `${id}/${u.length}`).join()}`
    if (rendijasCerradas.current === firma) return
    rendijasCerradas.current = firma
    void Promise.all([...cambian].map(([id, u]) => asignarDibujo(id, u)))
      .then(() => qc.invalidateQueries({ queryKey: ['mapa'] }))
      .catch(() => undefined)
  }, [mapa, quien.dueno, dibujar, qc])
  const [ultimoVisto, setUltimoVisto] = useState<string | null>(null)
  // De un mapa a otro (todos ↔ un campo, o de campo en campo, se elija donde se elija) la cámara viaja, y la
  // tarjeta nueva espera a que casi llegue.
  const vista = todos ? 'todos' : campoId
  const [viaje, setViaje] = useState({ vista, viene: false })
  if (viaje.vista !== vista) setViaje({ vista, viene: viaje.vista !== '' })
  const pendiente = pendienteMapa
  // Llegó desde una sección que todavía no se abrió: se dice por qué, hasta el primer paso.
  const bloqueada = (useLocation().state as { bloqueada?: string } | null)?.bloqueada
  const [panel, setPanel] = useState<'campo' | 'potrero' | 'eliminar' | null>(null)
  /** El potrero se abrió desde la lista de «Corregir el campo»: al cerrarlo se vuelve ahí. */
  const [desdeCampo, setDesdeCampo] = useState(false)
  // Elegir otro campo en la barra (o desde un link): se deja el que se estaba armando (Lau, 07/12) y no queda
  // nada seleccionado del campo anterior (Lau, 10/12: el potrero elegido pintaba todo el campo nuevo).
  useAlElegirCampo(() => {
    setArmando(null)
    // Si el campo lo eligió un link a un potrero (desde el Inicio, `?potrero=`), ese potrero queda abierto.
    if (new URLSearchParams(window.location.search).has('potrero')) return
    setPotreroId(null)
    setPanel(null)
  })

  useEffect(() => {
    const esc = (e: KeyboardEvent) => e.key === 'Escape' && !panel && setPotreroId(null)
    window.addEventListener('keydown', esc)
    return () => window.removeEventListener('keydown', esc)
  }, [panel])

  const hoy = hoyLocal()
  const dias = diasPorPotrero(
    campo?.potreros.map((p) => p.id) ?? [],
    (animalesQ.data ?? []).filter((a) => a.estado === 'activo' && a.id).map((a) => ({ id: a.id!, potreroId: a.potrero_id, alta: a.created_at ?? hoy })),
    datosQ.data?.movimientos ?? [],
    hoy,
  )
  const ultima = ultimaPorPotrero(datosQ.data?.observaciones ?? [])
  // Sólo los tipos que el mapa sabe dibujar: el bot carga más (tanques, bebederos, eléctricos) y quedan
  // apagados en la app hasta que los muestre.
  const marcas: Marca[] = (infraQ.data ?? []).flatMap((m) => (TIPOS_MARCA.includes(m.tipo as Marca['tipo']) ? [{ id: m.id, tipo: m.tipo as Marca['tipo'], lat: m.lat, lng: m.lng }] : []))

  // El último campo abierto: al volver a «Todos», el mapa se aleja desde ahí.
  if (!todos && campoId && ultimoVisto !== campoId) setUltimoVisto(campoId)
  const volviendo = todos ? ultimoVisto : null
  if (camposQ.isLoading || mapaQ.isLoading) return <div className="mx-auto h-[560px] w-full max-w-[1280px] animate-pulse rounded-[24px] bg-superficie-hundida" aria-busy />
  if (camposQ.error) return <p className="text-texto-suave">No pudimos cargar los campos. Revisá la conexión y probá de nuevo.</p>
  // El mapa entra justo en la pantalla: `lg:-mb-14` le saca el aire que el shell
  // deja abajo para la burbuja del Asistente (acá flota sobre el mapa, no tapa nada).
  if (todos)
    return (
      <div className="mx-auto flex w-full max-w-[1400px] min-[2100px]:max-w-[1720px] flex-col gap-3 lg:h-[calc(100dvh-57px-80px)] lg:-mb-14">
        {/* El encabezado, con la misma letra que el resto: «Estás viendo» chico y el título grande (Lau, 09/11). */}
        <div className="flex items-end justify-between gap-3">
          <div>
            <CampoVisto campos={identidad.campos} elegido={null} />
            <h1 className="t-pagina mt-1.5 text-texto">Campos</h1>
          </div>
          <SumarCampo empresaId={empresaId} clase="inline-flex h-10 items-center gap-2 rounded-full border-[1.5px] border-principal bg-superficie px-4 text-[14.5px] font-bold text-principal hover:bg-principal-suave" onCreado={(id) => (qc.invalidateQueries({ queryKey: ['mapa'] }), identidad.elegir(id))} />
        </div>
        <MarcoMapa
          clave="todos"
          viene={viaje.viene}
          mapa={
            <MapErrorBoundary>
              <MapaCampos
                campos={(mapaQ.data ?? []).map((c) => {
                  const m = identidad.campos.find((x) => x.id === c.id)
                  return { campo: c, letra: m?.letra ?? '', color: m?.color ?? '#a9552c' }
                })}
                onElegir={identidad.elegir}
                margenDerecho={420}
                desde={volviendo}
              />
            </MapErrorBoundary>
          }
          tarjeta={<TarjetaTodos campos={mapaQ.data ?? []} identidad={identidad.campos} onElegir={identidad.elegir} />}
        />
      </div>
    )
  if (!campo || !mapa)
    return (
      <div className="mx-auto flex max-w-[520px] flex-col items-center gap-4 py-16 text-center">
        <h1 className="t-pagina text-texto">Todavía no hay campos</h1>
        <SumarCampo empresaId={empresaId} clase={BOTON} onCreado={(id) => (qc.invalidateQueries({ queryKey: ['mapa'] }), identidad.elegir(id))} />
      </div>
    )

  const estado = estadoDe(mapa)
  const listo = estado.tipo === 'listo'
  // Mientras el campo no esté armado, Campos es el mapa para armarlo (antes era otra pantalla, /mapa).
  // Armar el mapa es del dueño (Lau, 16/11): un invitado ve lo que haya, sin el editor.
  const editando = quien.dueno && (dibujar || !listo)
  const potrero = campo.potreros.find((p) => p.id === potreroId) ?? null
  const usoDe = (id: string): Uso => {
    const p = campo.potreros.find((x) => x.id === id)
    return p ? verUso(p) : 'vacio'
  }
  const dibujados = new Set(mapa.potreros.filter((p) => p.poligono).map((p) => p.id))
  const avisos = avisosDelCampo(
    campo.potreros.map((p) => ({ id: p.id, nombre: p.nombre, dibujado: dibujados.has(p.id) })),
    ultima,
  )
  const lluvia30 = lluviaDesde(datosQ.data?.lluvias ?? [], antes(hoy, 30))
  const elegirCampo = (id: string) => {
    identidad.elegir(id)
    setPotreroId(null)
    setDibujar(false)
  }
  const tocar = (id: string) => setPotreroId((x) => (x === id ? null : id))
  // Desde los paneles de corregir: el editor arranca en esa acción y, al terminar, vuelve a «Corregir el campo».
  const dibujarDesdePanel = (a: EntradaEditor) => {
    setPanel(null)
    setDesdeCampo(false)
    setPotreroId(null)
    setEntrada(a)
    setDibujar(true)
  }
  const volverAlPanel = () => {
    setDibujar(false)
    setEntrada(null)
    setPanel('campo')
  }
  const lugar = [tipoCampoLabel[campo.tipo], campo.ubicacion.localidad].filter(Boolean).join(' · ')

  return (
    <div className="mx-auto flex w-full max-w-[1400px] min-[2100px]:max-w-[1720px] flex-col gap-3 lg:h-[calc(100dvh-57px-80px)] lg:-mb-14">
      {/* Arriba: qué campo se está viendo (se elige en la barra izquierda) y sumar otro. */}
      <div className="relative flex items-end justify-between gap-3">
        <div>
          <CampoVisto campos={identidad.campos} elegido={identidad.campos.find((c) => c.id === campo.id) ?? null} />
          <h1 className="t-pagina mt-1.5 text-texto">Campos</h1>
        </div>
        {/* En la misma fila: lo que falta para abrir la app, sin quitarle alto al mapa. */}
        {aTerminar && mapaQ.data && <ProgresoMapa campos={mapaQ.data} actual={aTerminar} />}
        {/* Quien no es el dueño y el campo no está dibujado: se dice arriba del mapa, al medio (Lau, 25/11). */}
        {!quien.dueno && !listo && !editando && (
          <p className="mx-auto mb-1 hidden items-center gap-2.5 rounded-full bg-superficie px-4 py-2 text-[14px] text-texto shadow-[inset_0_0_0_1px_var(--borde)] md:inline-flex lg:absolute lg:bottom-1 lg:left-1/2 lg:-translate-x-1/2 lg:whitespace-nowrap">
            <span className="size-2 shrink-0 rounded-full bg-estado-atencion" />
            El dueño todavía está dibujando este campo. Cuando lo termine, vas a ver cada potrero.
          </p>
        )}
        <SumarCampo empresaId={empresaId} clase="inline-flex h-10 items-center gap-2 rounded-full border-[1.5px] border-principal bg-superficie px-4 text-[14.5px] font-bold text-principal hover:bg-principal-suave" onCreado={(id) => (qc.invalidateQueries({ queryKey: ['mapa'] }), elegirCampo(id))} />
      </div>

      {/* El mapa, con una sola tarjeta: el campo, o el potrero tocado */}
      <MarcoMapa
        clave={campo.id}
        viene={viaje.viene}
        guia="campos-mapa"
        clase={editando ? 'max-lg:h-[calc(100dvh-190px)]' : undefined}
        mapa={
          editando ? (
            <MapErrorBoundary>
              <Suspense fallback={<div className="size-full animate-pulse bg-tinta" aria-busy />}>
                <EditorCampo
                  key={campo.id}
                  campo={campo}
                  mapa={mapa}
                  campos={mapaQ.data ?? []}
                  empresaId={empresaId}
                  pendiente={pendiente}
                  nota={bloqueada ? `${bloqueada} se abre cuando tu campo esté en el mapa.` : undefined}
                  onEmpezo={() => (setDibujar(true), setArmando(campoId))}
                  onSalir={listo ? (entrada ? volverAlPanel : () => setDibujar(false)) : null}
                  onSeguirCon={elegirCampo}
                  entrada={entrada}
                  onVolver={entrada ? volverAlPanel : undefined}
                />
              </Suspense>
            </MapErrorBoundary>
          ) : (
            <MapaCampo campo={mapa} elegido={potreroId} onElegir={tocar} onFondo={() => setPotreroId(null)} color={(p) => COLOR[usoDe(p.id)]} dato={() => null} marcas={marcas} margenDerecho={420} />
          )
        }
        tarjeta={
          editando ? null : (
            // Campo ↔ potrero: el contenido se cruza, no cambia de golpe.
            <AnimatePresence mode="wait" initial={false}>
            <motion.div
              key={potrero ? potrero.id : 'campo'}
              className="flex flex-col gap-4"
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -6 }}
              transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
            >
            {potrero ? (
              <DetallePotrero
                key={potrero.id}
                p={potrero}
                campoNombre={campo.nombre}
                dias={dias.get(potrero.id) ?? null}
                obs={ultima.get(potrero.id) ?? null}
                lluvias={datosQ.data?.lluvias ?? []}
                movimientos={datosQ.data?.movimientos ?? []}
                historia={historiaDelPotrero(potrero.id, datosQ.data?.observaciones ?? [], datosQ.data?.movimientos ?? [], datosQ.data?.labores ?? [], datosQ.data?.hacienda ?? [])}
                labores={(datosQ.data?.labores ?? []).filter((l) => l.potreroId === potrero.id)}
                onCerrar={() => setPotreroId(null)}
                onCorregir={() => setPanel('potrero')}
              />
            ) : (
              <ResumenCampo
                campo={campo}
                listo={listo}
                lugar={lugar}
                lluvia={datosQ.data ? Math.round(lluvia30) : null}
                avisos={avisos}
                onAviso={(id) => (id ? setPotreroId(id) : quien.dueno && setDibujar(true))}
                onCorregir={() => setPanel('campo')}
                haBorde={mapa.contorno ? hectareasDelBorde(partesDe(mapa)) : null}
              />
            )}
            </motion.div>
            </AnimatePresence>
          )
        }
      >
        {/* Volver a la vista de todos: el mapa se aleja desde este campo (el zoom al revés). */}
        {campos.length > 1 && !pendienteMapa && !editando && (
          <button type="button" onClick={() => identidad.elegir(null)} className={cn('absolute top-4 left-4 z-[600] inline-flex h-11 items-center gap-2 rounded-full bg-superficie py-1 pr-5 pl-1.5 text-[15px] font-bold text-texto shadow-[0_8px_24px_-6px_rgba(19,27,22,0.4)] hover:text-principal', SUAVE)}>
            <span className="grid size-8 place-items-center rounded-full bg-principal text-principal-texto">
              <Icono nombre="Atrás" tamano={16} />
            </span>
            {quien.todosLosCampos}
          </button>
        )}
        {!editando && listo && (
          <div className="absolute bottom-3 left-3 z-[500] flex flex-wrap gap-3 rounded-full bg-superficie/95 px-3.5 py-1.5 text-[13px] font-semibold text-texto shadow-sm">
            {(['ganadero', 'agricola', 'vacio'] as Uso[]).map((u) => (
              <span key={u} className="inline-flex items-center gap-1.5">
                <span className="size-3 rounded-[4px]" style={{ background: COLOR[u] }} />
                {USO_TEXTO[u]}
              </span>
            ))}
          </div>
        )}
      </MarcoMapa>

      <CorregirCampo
        campo={campo}
        abierto={panel === 'campo'}
        onCerrar={() => setPanel(null)}
        empresaId={empresaId}
        conBorde={!!mapa.contorno}
        haBorde={mapa.contorno ? hectareasDelBorde(partesDe(mapa)) : null}
        onAccion={dibujarDesdePanel}
        onPotrero={(id) => (setPotreroId(id), setDesdeCampo(true), setPanel('potrero'))}
        onEliminar={() => setPanel('eliminar')}
      />
      {panel === 'eliminar' && quien.dueno && (
        <EliminarCampo campo={mapa} campos={mapaQ.data ?? []} onCerrar={() => setPanel('campo')} onListo={() => (setPanel(null), setPotreroId(null), elegirEnBarra(null), void qc.invalidateQueries())} />
      )}
      {potrero && (
        <CorregirPotrero
          campoId={campo.id}
          p={potrero}
          abierto={panel === 'potrero'}
          onCerrar={() => (setPanel(desdeCampo ? 'campo' : null), setDesdeCampo(false))}
          dibujado={dibujados.has(potrero.id)}
          onAccion={dibujarDesdePanel}
          dueno={quien.dueno}
          otros={campo.potreros.filter((x) => x.id !== potrero.id).map((x) => x.nombre)}
          onEliminado={() => (setPanel(desdeCampo ? 'campo' : null), setDesdeCampo(false), setPotreroId(null))}
        />
      )}
    </div>
  )
}

const BOTON = `inline-flex h-10 items-center gap-2 rounded-full border-[1.5px] border-principal bg-superficie px-4 text-[14.5px] font-bold text-principal hover:bg-principal-suave ${SUAVE}`

function Numero({ n, texto }: { n: string; texto: string }) {
  return (
    <div>
      <dd className="t-numero text-texto">{n}</dd>
      <dt className="mt-1 text-[13px] text-texto-suave">{texto}</dt>
    </div>
  )
}

function ResumenCampo({
  campo,
  listo,
  lugar,
  lluvia,
  avisos,
  onAviso,
  onCorregir,
  haBorde,
}: {
  campo: CampoConPotreros
  listo: boolean
  lugar: string
  lluvia: number | null
  avisos: Aviso[]
  onAviso: (potreroId: string | null) => void
  onCorregir: () => void
  /** Lo que mide el borde dibujado, para avisar si no da el total cargado. */
  haBorde: number | null
}) {
  const hacienda = usePermiso('hacienda')
  const quien = useQuienMira()
  const verUso = useUsoVisible()
  const usos = (['ganadero', 'agricola', 'vacio'] as Uso[])
    .map((u) => [u, campo.potreros.filter((p) => verUso(p) === u)] as const)
    .map(([u, ps]) => ({ u, ha: ps.reduce((t, p) => t + (p.hectareas ?? 0), 0), n: ps.length }))
    .filter((x) => x.n > 0)
  const enUsos = usos.reduce((t, x) => t + x.ha, 0)
  const resto = Math.round((campo.totalHa - enUsos) * 10) / 10
  const sinPotrero = enUsos > 0 && resto >= 0.5 ? resto : 0
  const bordeMide = bordeDistinto(campo.totalHa, haBorde)
  return (
    <>
      <div>
        {lugar && <p className="text-[14px] font-semibold text-texto-suave">{lugar}</p>}
        <h2 className="t-seccion text-texto">{campo.nombre}</h2>
      </div>
      <dl className="flex gap-6">
        <Numero n={ha(campo.totalHa)} texto="hectáreas" />
        {/* Sin Hacienda, las cabezas no se muestran: la base no deja contarlas y un 0 sería falso. */}
        {hacienda.ve && <Numero n={campo.totalCabezas.toLocaleString('es-AR')} texto="cabezas" />}
        {lluvia != null && <Numero n={`${lluvia} mm`} texto="lluvia, 30 días" />}
      </dl>
      {usos.length > 0 && (
        <div>
          <p className="text-[14px] font-semibold text-texto">En qué están las {ha(campo.totalHa)} hectáreas</p>
          <div className="mt-2 flex h-2.5 gap-1 overflow-hidden rounded-full">
            {usos.map((x) => (
              <span key={x.u} className="h-full rounded-full" style={{ flexGrow: x.ha || x.n, background: COLOR[x.u] }} />
            ))}
            {sinPotrero > 0 && <span className="h-full rounded-full bg-borde" style={{ flexGrow: sinPotrero }} />}
          </div>
          <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-[13.5px] text-texto-suave">
            {usos.map((x) => (
              <span key={x.u} className="inline-flex items-center gap-1.5">
                <span className="size-2 rounded-full" style={{ background: COLOR[x.u] }} />
                {USO_TEXTO[x.u]} {haCorta(x.ha)} ha
              </span>
            ))}
            {/* El total lo carga el usuario (TRO-79): lo que los potreros no cubren se ve, no se esconde. */}
            {sinPotrero > 0 && (
              <span className="inline-flex items-center gap-1.5">
                <span className="size-2 rounded-full bg-borde" />
                Sin potrero {haCorta(sinPotrero)} ha
              </span>
            )}
          </div>
        </div>
      )}
      {/* El borde dibujado no da el total cargado: el mapa muestra una franja sin potrero y hay que decirlo (Lau, 14/12). */}
      {bordeMide != null && quien.dueno && (
        <AvisoCorto testId="tarjeta-borde-mide" tono="aviso" fuerte={`El borde dibujado mide ${haCorta(bordeMide)} ha`} accion={{ texto: 'Corregir', onClick: onCorregir }} />
      )}
      {avisos.length > 0 && (
        <ul className="flex flex-col gap-1.5" aria-label="Lo que pide atención">
          {avisos.map((a) => (
            <li key={a.texto}>
              <button type="button" onClick={() => onAviso(a.potreroId)} className={cn('flex w-full items-center gap-2 rounded-[12px] px-3 py-2 text-left text-[14px] font-semibold', a.tono === 'problema' ? 'bg-estado-problema-suave text-estado-problema-texto' : 'bg-estado-atencion-suave text-estado-atencion-texto')}>
                <span className={cn('size-2 shrink-0 rounded-full', a.tono === 'problema' ? 'bg-estado-problema' : 'bg-estado-atencion')} />
                {a.texto}
              </button>
            </li>
          ))}
        </ul>
      )}
      {/* En la compu, lo de «el dueño lo está armando» va arriba del mapa; en el celular queda acá. */}
      <p className={cn('text-[14px] text-texto-suave', !listo && !quien.dueno && 'md:hidden')}>{listo ? 'Tocá un potrero para ver qué hay adentro y desde cuándo.' : quien.dueno ? 'Cuando estén todos los potreros dibujados, el mapa muestra qué tiene cada uno.' : 'El dueño todavía está armando este campo en el mapa. Cuando lo termine, vas a ver cada potrero.'}</p>
      {/* El nombre, la tenencia y el dibujo del campo son del dueño (permisos, 13/11). */}
      {quien.dueno && (
        <button type="button" onClick={onCorregir} className={cn(BOTON, 'self-start')}>
          <Icono nombre="Editar" tamano={16} /> Corregir el campo
        </button>
      )}
    </>
  )
}

function DetallePotrero({
  p,
  campoNombre,
  dias,
  obs,
  lluvias,
  movimientos,
  historia,
  labores,
  onCerrar,
  onCorregir,
}: {
  p: Potrero
  campoNombre: string
  dias: Dias
  obs: Observacion | null
  lluvias: Lluvia[]
  movimientos: MovimientoPotrero[]
  historia: Hecho[]
  labores: Labor[]
  onCerrar: () => void
  onCorregir: () => void
}) {
  const hacienda = usePermiso('hacienda')
  const campos = usePermiso('campos')
  const verUso = useUsoVisible()
  const { autor } = useNombres()
  const navigate = useNavigate()
  const [verHistoria, setVerHistoria] = useState(false)
  const [labor, setLabor] = useState(false)
  const hoy = hoyLocal()
  const uso = verUso(p)
  const adentro = dias && 'adentro' in dias ? dias.adentro : null
  const entrada = adentro != null ? antes(hoy, adentro) : null
  const descanso = entrada ? descansoPrevio(p.id, entrada, movimientos) : null
  const carga = p.cabezas && p.hectareas ? (p.cabezas / p.hectareas).toLocaleString('es-AR', { maximumFractionDigits: 1 }) : '—'
  // Volver: de la historia al potrero; del potrero a todo el campo (también con Esc o tocando afuera del campo).
  const volver = (
    <button
      type="button"
      onClick={verHistoria ? () => setVerHistoria(false) : onCerrar}
      className={cn('-mt-1 -ml-1 inline-flex h-9 items-center gap-1.5 self-start rounded-full bg-superficie-hundida pr-3.5 pl-2.5 text-[14px] font-bold text-texto hover:bg-borde', SUAVE)}
    >
      <span className="rotate-180">
        <Icono nombre="Siguiente" tamano={16} />
      </span>
      {verHistoria ? `Volver al ${p.nombre}` : `Ver todo ${campoNombre}`}
    </button>
  )

  if (verHistoria)
    return (
      <>
        {volver}
        <div className="flex items-start justify-between gap-3">
          <div>
            <h2 className="t-seccion text-texto">Lo que pasó en el {p.nombre}</h2>
            <p className="mt-1 text-[14px] text-texto-suave">{[p.hectareas ? `${ha(p.hectareas)} ha` : null, hacienda.ve && p.cabezas ? `${p.cabezas} cabezas` : null].filter(Boolean).join(', ')}</p>
          </div>
          </div>
        {historia.length === 0 ? (
          <p className="text-[14.5px] text-texto-suave">Todavía no hay nada anotado en este potrero.</p>
        ) : (
          <ol className="flex flex-col">
            {historia.slice(0, 30).map((h, i) => (
              <li key={i} className="grid grid-cols-[52px_12px_minmax(0,1fr)] gap-x-3">
                <span className="t-cifra-chica pt-0.5 text-right font-bold text-texto">{ddmm(h.fecha)}</span>
                <span className="flex flex-col items-center">
                  <span className={cn('mt-1.5 size-2.5 rounded-full', h.tipo === 'recorrida' ? 'bg-salvia' : h.tipo === 'labor' ? 'bg-trigo-400' : 'bg-principal')} />
                  {i < Math.min(historia.length, 30) - 1 && <span className="w-px flex-1 bg-borde" />}
                </span>
                <div className="pb-4">
                  <p className="text-[15px] font-bold text-texto">{h.titulo}</p>
                  {h.detalle && <p className="text-[14px] text-texto-suave">{h.detalle}</p>}
                  {autor(h.createdBy, h.canal, h.createdAt) && <p className="mt-1 text-[13px] text-texto"><Autor {...autor(h.createdBy, h.canal, h.createdAt)!} /></p>}
                </div>
              </li>
            ))}
          </ol>
        )}
      </>
    )

  return (
    <>
      {volver}
      <div className="flex items-start justify-between gap-3">
        <div>
          {uso === 'agricola' && p.fechaSiembra ? (
            <>
              <p className="text-[14px] text-texto-suave">{[p.nombre, p.cultivo?.toLowerCase(), p.hectareas ? `${ha(p.hectareas)} ha` : null].filter(Boolean).join(', ')}</p>
              <h2 className="titulo-display text-[48px] leading-[0.95] text-texto">Día {Math.max(0, Math.round((Date.parse(hoy) - Date.parse(p.fechaSiembra)) / 86_400_000))}</h2>
            </>
          ) : (
            <>
              <h2 className="titulo-display text-[64px] leading-[0.9] text-texto">{p.nombre}</h2>
              <p className="mt-2 text-[15px] text-texto-suave">{[p.hectareas ? `${ha(p.hectareas)} ha` : null, uso === 'ganadero' ? 'hacienda' : uso === 'agricola' ? (p.cultivo ?? 'sembrado') : 'descansa'].filter(Boolean).join(', ')}</p>
            </>
          )}
        </div>
      </div>

      {uso === 'ganadero' && hacienda.ve && (
        <>
          <dl className="flex gap-6">
            <Numero n={String(p.cabezas)} texto="cabezas" />
            <Numero n={adentro != null ? `${adentro} d` : '—'} texto="adentro" />
            <Numero n={carga} texto="cab/ha" />
          </dl>
          {adentro != null && descanso != null && (
            <div>
              <div className="flex h-2 gap-1 overflow-hidden rounded-full">
                <span className="h-full rounded-full" style={{ flexGrow: descanso || 1, background: COLOR.vacio }} />
                <span className="h-full rounded-full bg-principal" style={{ flexGrow: adentro || 1 }} />
              </div>
              <div className="mt-1.5 flex justify-between text-[13.5px]">
                <span className="text-texto-suave">Descansó {descanso} días</span>
                <span className="text-principal">{adentro} días adentro</span>
              </div>
            </div>
          )}
          {p.porCategoria.length > 0 && <QueHay cats={p.porCategoria} />}
        </>
      )}

      {uso === 'agricola' && p.fechaSiembra && (
        <div>
          <div className="h-2 overflow-hidden rounded-full bg-superficie-hundida">
            {p.fechaCosechaEstimada && (
              <span
                className="block h-full rounded-full bg-trigo-400"
                style={{ width: `${Math.min(100, Math.max(4, (100 * (Date.parse(hoy) - Date.parse(p.fechaSiembra))) / Math.max(1, Date.parse(p.fechaCosechaEstimada) - Date.parse(p.fechaSiembra))))}%` }}
              />
            )}
          </div>
          <div className="mt-1.5 flex justify-between text-[13px] text-texto-suave">
            <span>Sembrado el {ddmm(p.fechaSiembra)}</span>
            {p.fechaCosechaEstimada && <span>Cosecha cerca del {ddmm(p.fechaCosechaEstimada)}</span>}
          </div>
        </div>
      )}

      {uso === 'vacio' && dias && 'descansa' in dias && <p className="text-[15px] font-semibold text-texto">{textoDias(dias)}</p>}

      {(() => {
        const desde = entrada ?? (uso === 'agricola' ? p.fechaSiembra : dias && 'descansa' in dias ? antes(hoy, dias.descansa) : null)
        const mm = desde ? lluviaDesde(lluvias, desde) : 0
        return mm > 0 ? (
          <p className="flex items-center gap-2.5 rounded-[14px] bg-fondo px-4 py-2.5 text-[14.5px] text-texto">
            <Icono nombre="Lluvia" tamano={16} className="text-texto-suave" />
            <span>
              <b>{Math.round(mm)} mm</b> {entrada ? 'desde que entraron' : uso === 'agricola' ? 'desde la siembra' : 'en el descanso'}
            </span>
          </p>
        ) : null
      })()}

      {obs && (obs.agua === 'baja' || obs.agua === 'seca' || obs.pasto === 'escaso' || obs.pasto === 'pelado' || obs.electrico === 'cortado') && (
        <div className="rounded-[14px] bg-estado-problema-suave px-4 py-2.5 text-[14.5px] text-estado-problema-texto">
          <b>En la recorrida del {ddmm(obs.fecha)}:</b>{' '}
          {[obs.electrico === 'cortado' && 'eléctrico cortado', (obs.agua === 'baja' || obs.agua === 'seca') && `agua ${AGUA[obs.agua].toLowerCase()}`, (obs.pasto === 'escaso' || obs.pasto === 'pelado') && `pasto ${PASTO[obs.pasto].toLowerCase()}`].filter(Boolean).join(', ')}
          {obs.novedad && <span className="block text-[13.5px]">«{obs.novedad}»</span>}
        </div>
      )}

      {uso === 'agricola' && labores.length > 0 && (
        <div>
          <p className="text-[13.5px] font-semibold text-texto-suave">Lo último</p>
          <ul className="mt-1 flex flex-col divide-y divide-borde">
            {labores.slice(0, 3).map((l, i) => (
              <li key={i} className="flex items-baseline justify-between gap-3 py-1.5 text-[14.5px]">
                <b className="text-texto">{LABOR[l.tipo]}</b>
                <span className="flex-1 truncate text-right text-[13px] text-texto-suave">{l.cultivo ?? l.nota ?? ''}</span>
                <b className="cifra text-texto">{ddmm(l.fecha)}</b>
              </li>
            ))}
          </ul>
        </div>
      )}

      <div className="mt-auto flex flex-col items-start gap-2">
        {uso === 'ganadero' && hacienda.ve && p.cabezas > 0 && (
          <button type="button" onClick={() => navigate(`/hacienda?potrero=${p.id}`)} className="inline-flex h-11 items-center gap-2.5 rounded-full bg-principal py-1 pr-1 pl-4 text-[15px] font-bold text-principal-texto hover:bg-terracota-600">
            Ver {p.cabezas === 1 ? 'el animal' : `las ${p.cabezas}`}
            <span className="grid size-9 place-items-center rounded-full bg-acento text-acento-texto">
              <Icono nombre="Siguiente" tamano={16} />
            </span>
          </button>
        )}
        {uso === 'agricola' && campos.carga && (
          <button type="button" onClick={() => setLabor(true)} className="inline-flex h-11 items-center gap-2.5 rounded-full bg-principal py-1 pr-1 pl-4 text-[15px] font-bold text-principal-texto hover:bg-terracota-600">
            Anotar una labor
            <span className="grid size-9 place-items-center rounded-full bg-acento text-acento-texto">
              <Icono nombre="Agregar" tamano={16} />
            </span>
          </button>
        )}
        <div className="flex flex-wrap gap-2">
          <button type="button" onClick={() => setVerHistoria(true)} className={BOTON_CHICO}>
            Ver la historia del {p.nombre}
          </button>
          {/* Corregir el estado del potrero: quien carga Campos (el dibujo y el nombre, sólo el dueño). */}
          {campos.carga && (
            <button type="button" onClick={onCorregir} className={BOTON_CHICO}>
              Corregir
            </button>
          )}
        </div>
      </div>
      <CargarLaborDialog potreroId={p.id} potreroNombre={p.nombre} open={labor} onOpenChange={setLabor} />
    </>
  )
}

const ICONO_CAT = (c: Potrero['porCategoria'][number]['categoria']): NombreIcono =>
  c === 'ternero' || c === 'ternera' ? 'Ternero' : especiePorCategoria[c] === 'ovino' ? 'Oveja' : especiePorCategoria[c] === 'equino' ? 'Caballo' : 'Vaca'

/** Lo que hay adentro, de un vistazo: cada categoría con su ícono, cuántas y cuánto pesa en el potrero. */
function QueHay({ cats }: { cats: Potrero['porCategoria'] }) {
  const orden = [...cats].sort((a, b) => b.cabezas - a.cabezas)
  const max = Math.max(1, ...orden.map((c) => c.cabezas))
  return (
    <ul className="flex flex-col gap-2" aria-label="Qué hay adentro">
      {orden.map((c) => (
        <li key={c.categoria} className="grid grid-cols-[36px_minmax(0,1fr)_auto] items-center gap-3">
          <span className="grid size-9 place-items-center rounded-[10px] bg-principal-suave text-principal">
            <Icono nombre={ICONO_CAT(c.categoria)} />
          </span>
          <span className="flex min-w-0 flex-col gap-1">
            <span className="text-[14.5px] font-semibold text-texto">{categoriaNombre(c.categoria, c.cabezas)}</span>
            <span className="h-1.5 overflow-hidden rounded-full bg-superficie-hundida">
              <span className="block h-full rounded-full bg-principal" style={{ width: `${(100 * c.cabezas) / max}%` }} />
            </span>
          </span>
          <b className="t-cifra min-w-[2ch] text-right font-bold text-texto">{c.cabezas}</b>
        </li>
      ))}
    </ul>
  )
}

const BOTON_CHICO = 'inline-flex h-9 items-center rounded-full border-[1.5px] border-principal px-3.5 text-[14px] font-bold text-principal hover:bg-principal-suave'

/** Una herramienta del dibujo: qué hace y, abajo, a qué toca. */
function Herramienta({ icono, texto, detalle, activo, onClick }: { icono: NombreIcono; texto: string; detalle: string; activo?: boolean; onClick: () => void }) {
  return (
    <button
      type="button"
      aria-pressed={activo}
      aria-label={texto}
      aria-description={detalle}
      onClick={onClick}
      className={cn(
        'flex min-h-[68px] flex-col items-center justify-center gap-0.5 rounded-[16px] border-[1.5px] border-principal px-1.5 py-1.5 text-center',
        SUAVE,
        activo ? 'bg-principal text-superficie' : 'bg-superficie text-principal hover:bg-principal-suave',
      )}
    >
      <Icono nombre={icono} tamano={16} />
      <span className="text-[13.5px] leading-tight font-bold">{texto}</span>
      <span className={cn('text-[11.5px] leading-tight', activo ? 'text-superficie/80' : 'text-texto-suave')}>{detalle}</span>
    </button>
  )
}

function CorregirCampo({
  campo,
  abierto,
  onCerrar,
  empresaId,
  conBorde,
  haBorde,
  onAccion,
  onPotrero,
  onEliminar,
}: {
  campo: CampoConPotreros
  onEliminar: () => void
  abierto: boolean
  onCerrar: () => void
  empresaId: string
  /** Sin borde dibujado no hay borde que corregir ni a qué sumarle una parte. */
  conBorde: boolean
  /** Lo que mide el borde dibujado: si no da el total cargado, se avisa (Lau, 14/12). */
  haBorde: number | null
  onAccion: (a: EntradaEditor) => void
  onPotrero: (id: string) => void
}) {
  const verUso = useUsoVisible()
  const sumaPotreros = Math.round(campo.potreros.reduce((t, p) => t + (p.hectareas ?? 0), 0) * 10) / 10
  const inicialHa = () => textoHectareas(campo.hectareas ?? (sumaPotreros > 0 ? sumaPotreros : null))
  const [nombre, setNombre] = useState(campo.nombre)
  const [tipo, setTipo] = useState(campo.tipo)
  const [hectareas, setHectareas] = useState(inicialHa)
  const [abiertoAntes, setAbiertoAntes] = useState(false)
  const mut = useActualizarCampo()
  const qc = useQueryClient()
  if (abierto !== abiertoAntes) {
    setAbiertoAntes(abierto)
    if (abierto) {
      setNombre(campo.nombre)
      setTipo(campo.tipo)
      setHectareas(inicialHa())
    }
  }
  // El total del campo lo carga el usuario y se puede corregir por cualquier equivocación (Lau, 14/12).
  const nHa = leerHectareas(hectareas)
  const haMal = nHa === null || !Number.isFinite(nHa) || nHa <= 0
  const haAntes = campo.hectareas == null ? null : Number(campo.hectareas)
  const cambia = nombre.trim() !== campo.nombre || tipo !== campo.tipo || (!haMal && nHa !== haAntes)
  const cruce = haMal ? null : cruceHectareas(nHa, campo.potreros.map((p) => p.hectareas))
  const borde = haMal ? null : bordeDistinto(nHa, haBorde)
  async function guardar() {
    await mut.mutateAsync({ id: campo.id, nombre: nombre.trim(), tipo, hectareas: nHa, actividad: campo.actividad })
    qc.invalidateQueries({ queryKey: ['mapa', empresaId] })
    qc.invalidateQueries({ queryKey: ['campo-mapa'] })
    return () => toast.success('Listo: el campo quedó corregido')
  }
  const guardarAccion = useAccion(guardar, { alTerminar: onCerrar })
  const guardando = guardarAccion.estado === 'cargando'
  const potreros = [...campo.potreros].sort((a, b) => a.nombre.localeCompare(b.nombre, 'es', { numeric: true }))
  const sinDibujo = new Set(campo.sinDibujar)
  const dibujadosIds = potreros.filter((p) => !sinDibujo.has(p.nombre)).map((p) => p.id)
  const [elegir, setElegir] = useState<'borde-potrero' | 'dividir' | null>(null)
  const suman = campo.potreros.reduce((t, p) => t + (p.hectareas ?? 0), 0)
  const potrerosSuman = suman > 0 ? Math.round(suman * 10) / 10 : null
  return (
    <PanelLateral chico
      abierto={abierto}
      onCerrar={onCerrar}
      titulo="Corregir el campo"
      bajada="Si algo quedó mal cargado, cambialo acá."
      pie={
        <BotonPrincipal icono="Siguiente" accion={guardarAccion} disabled={guardarAccion.estado === 'reposo' && (!cambia || !nombre.trim() || haMal)}>
          {guardando ? 'Guardando…' : 'Guardar'}
        </BotonPrincipal>
      }
    >
      <fieldset disabled={guardarAccion.ocupado} className="flex min-w-0 flex-col gap-4">
        {/* Nombre y «es» en una línea: así las herramientas entran sin bajar en una notebook. */}
        <div className="grid grid-cols-[minmax(0,1fr)_auto] items-end gap-3">
        <CampoTexto etiqueta="Nombre" value={nombre} onChange={(e) => setNombre(e.target.value)} />
        <div className="flex flex-col gap-2">
          <span className="text-[14px] font-semibold text-texto">Es</span>
          <Segmentos
            etiqueta="Propio o alquilado"
            valor={tipo}
            onCambio={setTipo}
            opciones={[
              { valor: 'propio', texto: 'Propio' },
              { valor: 'alquilado', texto: 'Alquilado' },
            ]}
          />
        </div>
        </div>
        <div className="flex flex-col gap-2">
          <CampoTexto
            etiqueta="Hectáreas del campo"
            inputMode="decimal"
            unidad="ha"
            value={hectareas}
            onChange={(e) => setHectareas(e.target.value)}
            error={hectareas.trim() && haMal ? 'Escribí un número mayor que cero.' : undefined}
          />
          {/*
            Los tres números a la vista cuando no coinciden (Lau, 15/12): «cargaste 60, el borde mide 70 y los potreros
            suman 71» se entendía mal en dos avisos chicos. Sin borde distinto ni potreros de más, alcanza con una línea.
          */}
          {cruce && (borde != null || cruce.tipo === 'sobra') ? (
            <div data-testid="hectareas-no-coinciden" role="status" className="flex flex-col gap-3 rounded-[16px] border-[1.5px] border-estado-atencion bg-estado-atencion-suave p-3.5 text-estado-atencion-texto">
              <p className="flex items-center gap-2 text-[15.5px] font-bold">
                <Icono nombre="Ayuda" tamano={24} />
                Las hectáreas no coinciden
              </p>
              <dl className="grid grid-cols-3 divide-x divide-estado-atencion/25 rounded-[12px] bg-superficie py-2 text-center text-texto">
                {[
                  { que: 'Cargaste', ha: nHa },
                  { que: 'Mide el borde', ha: haBorde },
                  { que: 'Suman los potreros', ha: potrerosSuman },
                ].map((x) => (
                  <div key={x.que} className="flex flex-col px-1">
                    <dt className="text-[12.5px] leading-tight text-texto-suave">{x.que}</dt>
                    <dd className="text-[19px] font-bold tabular-nums">{x.ha != null ? `${haCorta(x.ha)} ha` : '—'}</dd>
                  </div>
                ))}
              </dl>
              <span data-testid="cruce-hectareas" className="sr-only">
                {cruce.fuerte} · {cruce.detalle}
              </span>
              {/* Qué hacer, en una línea: el botón para corregir el borde ya está justo abajo. */}
              {borde != null ? (
                <div data-testid="borde-mide" className="flex items-center gap-3">
                  <span className="sr-only">El borde dibujado mide {haCorta(borde)} ha.</span>
                  <p className="flex-1 text-[13.5px] leading-snug">Si el borde está bien, usá lo que mide. Si no, corregí el borde abajo.</p>
                  <BotonChico type="button" onClick={() => setHectareas(textoHectareas(Math.round(borde)))}>
                    Usar {haCorta(borde)} ha
                  </BotonChico>
                </div>
              ) : (
                <p className="text-[13.5px] leading-snug">Revisá las hectáreas de cada potrero en la lista de abajo.</p>
              )}
            </div>
          ) : (
            cruce && <AvisoCorto testId="cruce-hectareas" tono={cruce.tipo === 'coincide' ? 'bien' : 'aviso'} fuerte={cruce.fuerte} detalle={cruce.detalle} />
          )}
        </div>

        {/* Las herramientas a la vista, separadas por a qué tocan (Lau, 15/12): dividir estaba escondido adentro de cada potrero. */}
        {conBorde && (
          <section className="flex flex-col gap-2" aria-label="El campo">
            <h3 className="text-[12.5px] font-bold tracking-[0.06em] text-texto-suave uppercase">El campo entero</h3>
            <div className="grid grid-cols-2 gap-2">
              <Herramienta icono="Editar" texto="Corregir el borde" detalle="Mover el alambrado de afuera" onClick={() => onAccion({ e: 'borde-campo' })} />
              <Herramienta icono="Agregar" texto="Agrandar el campo" detalle="Tierra que todavía no está" onClick={() => onAccion({ e: 'otra-parte' })} />
            </div>
          </section>
        )}

        <section className="flex flex-col gap-2" aria-label="Los potreros">
          <h3 className="text-[12.5px] font-bold tracking-[0.06em] text-texto-suave uppercase">Los potreros</h3>
          <div className={cn('grid gap-2', dibujadosIds.length ? 'grid-cols-3' : 'grid-cols-1')}>
            <Herramienta icono="Agregar" texto="Dibujar un potrero" detalle="Adentro del campo" onClick={() => onAccion({ e: 'dibujar' })} />
            {dibujadosIds.length > 0 && (
              <>
                <Herramienta icono="Editar" texto="Achicar o agrandar" detalle="Mover su alambrado" activo={elegir === 'borde-potrero'} onClick={() => setElegir(elegir === 'borde-potrero' ? null : 'borde-potrero')} />
                <Herramienta icono="Alambrado" texto="Dividir en dos" detalle="Uno queda nuevo" activo={elegir === 'dividir'} onClick={() => setElegir(elegir === 'dividir' ? null : 'dividir')} />
              </>
            )}
          </div>
          <AnimatePresence initial={false}>
          {elegir && (
            <motion.div
              key="elegir"
              initial={{ opacity: 0, height: 0 }}
              animate={{ opacity: 1, height: 'auto' }}
              exit={{ opacity: 0, height: 0 }}
              transition={{ duration: 0.3, ease: [0.22, 1, 0.36, 1] }}
              className="overflow-hidden"
              onAnimationComplete={(d) => (d as { height?: string }).height === 'auto' && document.querySelector('[data-testid="elegir-potrero"]')?.scrollIntoView({ block: 'nearest', behavior: 'smooth' })}
            >
            <div data-testid="elegir-potrero" className="flex flex-col gap-2 rounded-[14px] bg-principal-suave/60 p-3">
              <p className="text-[14.5px] font-bold text-texto">{elegir === 'dividir' ? '¿Cuál dividís?' : '¿A cuál le movés el alambrado?'}</p>
              <div role="group" aria-label="Elegí el potrero" className="flex flex-wrap gap-2">
                {potreros
                  .filter((p) => dibujadosIds.includes(p.id))
                  .map((p) => (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() => (setElegir(null), onAccion(elegir === 'dividir' ? { e: 'dividir', id: p.id } : { e: 'borde-potrero', id: p.id }))}
                      className={cn('flex min-h-11 min-w-14 items-center justify-center gap-1.5 rounded-full border-[1.5px] border-principal bg-superficie px-3.5 text-[15px] font-bold text-principal hover:bg-principal hover:text-superficie', SUAVE)}
                    >
                      {p.nombre}
                      {p.hectareas ? <span className="text-[13px] font-semibold opacity-70">{ha(p.hectareas)} ha</span> : null}
                    </button>
                  ))}
              </div>
            </div>
            </motion.div>
          )}
          </AnimatePresence>
        </section>

        {potreros.length > 0 && (
          <section className="flex flex-col gap-2" aria-label="Potreros">
            <h3 className="text-[12.5px] font-bold tracking-[0.06em] text-texto-suave uppercase">Tocá uno para ver o corregir sus datos</h3>
            <ul className="overflow-hidden rounded-[18px] border-[1.5px] border-borde bg-superficie">
              {potreros.map((p) => {
                const uso = verUso(p)
                const que = sinDibujo.has(p.nombre)
                  ? 'sin dibujar'
                  : uso === 'ganadero'
                    ? p.cabezas > 0
                      ? `${p.cabezas} cabezas`
                      : 'Con hacienda'
                    : uso === 'agricola'
                      ? (p.cultivo ?? 'Sembrado')
                      : 'Descansa'
                return (
                  <li key={p.id} className="border-t border-borde first:border-t-0">
                    <button type="button" onClick={() => onPotrero(p.id)} className={cn('flex min-h-12 w-full items-center gap-3 px-4 text-left text-[15px] hover:bg-principal-suave', SUAVE)}>
                      <span className="size-2.5 shrink-0 rounded-[3px]" style={{ background: COLOR[uso] }} />
                      <span className="min-w-8 font-bold text-texto">{p.nombre}</span>
                      <span className="truncate text-texto-suave">{[p.hectareas ? `${ha(p.hectareas)} ha` : null, que].filter(Boolean).join(' · ')}</span>
                      <Icono nombre="Siguiente" tamano={16} className="ml-auto shrink-0 text-principal" />
                    </button>
                  </li>
                )
              })}
            </ul>
          </section>
        )}
        <div className="border-t border-borde pt-4">
          <BotonEliminarCampo onClick={onEliminar} />
        </div>
      </fieldset>
    </PanelLateral>
  )
}

function CorregirPotrero({
  campoId,
  p,
  abierto,
  onCerrar,
  dibujado,
  onAccion,
  dueno,
  otros,
  onEliminado,
}: {
  campoId: string
  p: Potrero
  abierto: boolean
  onCerrar: () => void
  /** Tiene dibujo: se corrige el borde o se divide (Lau, 14/12: «dibujarlo de nuevo» confundía). Sin dibujo, sólo dibujarlo. */
  dibujado: boolean
  onAccion: (a: EntradaEditor) => void
  /** Cambiarle el número y eliminarlo son sólo del dueño, como el dibujo. */
  dueno: boolean
  /** Los nombres de los demás potreros del campo: el número no se repite, y si es el único no se elimina. */
  otros: string[]
  onEliminado: () => void
}) {
  const [uso, setUso] = useState<Uso>(usoDeEstado(p.estadoCiclo))
  const [hectareas, setHectareas] = useState(p.hectareas != null ? String(p.hectareas) : '')
  const [cultivo, setCultivo] = useState(p.cultivo ?? '')
  const actual = partirNombre(p.nombre)
  const [numero, setNumero] = useState(actual.numero)
  const [abiertoAntes, setAbiertoAntes] = useState(false)
  const mut = useActualizarPotreroMapa(campoId)
  const qc = useQueryClient()
  if (abierto !== abiertoAntes) {
    setAbiertoAntes(abierto)
    if (abierto) {
      setUso(usoDeEstado(p.estadoCiclo))
      setHectareas(p.hectareas != null ? String(p.hectareas) : '')
      setCultivo(p.cultivo ?? '')
      setNumero(actual.numero)
    }
  }
  const nombre = `${numero}${actual.letra}`
  const nombreMal = numeroMal(numero, actual.letra, otros)
  const nHa = leerHectareas(hectareas)
  const haMal = nHa != null && (!Number.isFinite(nHa) || nHa <= 0)
  async function guardar() {
    await mut.mutateAsync({ id: p.id, nombre: dueno && nombre !== p.nombre ? nombre : undefined, estadoCiclo: usoToEstadoCiclo(uso, p.estadoCiclo), hectareas: nHa, cultivo: uso === 'agricola' ? cultivo.trim() || null : null })
    qc.invalidateQueries({ queryKey: ['mapa'] })
    qc.invalidateQueries({ queryKey: ['campos-con-potreros'] })
    qc.invalidateQueries({ queryKey: ['campo-mapa'] })
    return () => toast.success(dueno && nombre !== p.nombre ? `Listo: el ${p.nombre} ahora es el ${nombre}` : `Listo: el ${p.nombre} quedó corregido`)
  }
  const guardarAccion = useAccion(guardar, { alTerminar: onCerrar })
  return (
    <PanelLateral chico
      abierto={abierto}
      onCerrar={onCerrar}
      titulo={`Corregir el ${p.nombre}`}
      bajada="Lo que está mal cargado. La hacienda se mueve desde Hacienda."
      pie={
        <BotonPrincipal icono="Siguiente" accion={guardarAccion} disabled={guardarAccion.estado === 'reposo' && (haMal || (dueno && nombreMal != null))}>
          Guardar
        </BotonPrincipal>
      }
    >
      <div className="flex flex-col gap-5">
        {dueno && (
          <CampoTexto etiqueta="Número del potrero" inputMode="numeric" unidad={actual.letra} value={numero} onChange={(e) => setNumero(escribirNumero(e.target.value))} error={nombreMal ?? undefined} />
        )}
        <div className="flex flex-col gap-2">
          <span className="text-[14px] font-semibold text-texto">Qué tiene</span>
          <Segmentos
            etiqueta="Qué tiene"
            valor={uso}
            onCambio={setUso}
            opciones={[
              { valor: 'ganadero', texto: 'Hacienda' },
              { valor: 'agricola', texto: 'Sembrado' },
              { valor: 'vacio', texto: 'Descanso' },
            ]}
          />
        </div>
        <CampoTexto etiqueta="Hectáreas" inputMode="decimal" unidad="ha" value={hectareas} onChange={(e) => setHectareas(e.target.value)} error={haMal ? 'Escribí un número mayor que cero.' : undefined} />
        {uso === 'agricola' && <CampoTexto etiqueta="Cultivo" placeholder="Trigo, soja, pastura…" value={cultivo} onChange={(e) => setCultivo(e.target.value)} />}
        <section className="flex flex-col gap-2" aria-label="El dibujo">
          <h3 className="text-[12.5px] font-bold tracking-[0.06em] text-texto-suave uppercase">El dibujo</h3>
          <div className={cn('grid gap-2', dibujado ? 'grid-cols-2' : 'grid-cols-1')}>
            {(dibujado
              ? ([
                  { icono: 'Editar', texto: 'Corregir el borde', a: { e: 'borde-potrero', id: p.id } },
                  { icono: 'Alambrado', texto: 'Dividirlo en dos potreros', a: { e: 'dividir', id: p.id } },
                ] as const)
              : ([{ icono: 'Agregar', texto: 'Dibujarlo en el satélite', a: { e: 'redibujar', id: p.id } }] as const)
            ).map((x) => (
              <button
                key={x.texto}
                type="button"
                onClick={() => onAccion(x.a)}
                className={cn('flex min-h-[76px] flex-col items-center justify-center gap-1.5 rounded-[16px] border-[1.5px] border-principal bg-superficie px-1.5 py-2 text-center text-[13.5px] leading-tight font-bold text-principal hover:bg-principal-suave', SUAVE)}
              >
                <Icono nombre={x.icono} tamano={24} />
                {x.texto}
              </button>
            ))}
          </div>
        </section>
        {dueno && <EliminarPotrero key={`${p.id}-${abierto}`} nombre={p.nombre} cabezas={p.cabezas} unico={otros.length === 0} eliminar={() => eliminarPotreroVacio(p.id)} alTerminar={async () => (onEliminado(), void qc.invalidateQueries())} />}
      </div>
    </PanelLateral>
  )
}

/**
 * El mapa con su tarjeta. Es el mismo marco para «Todos tus campos» y para un campo: al pasar de uno a otro la
 * tarjeta que estaba se va deslizándose, en vez de desaparecer de golpe, y la nueva entra con fundido cuando
 * la cámara casi llegó (Lau, 12/11).
 */
function MarcoMapa({ clave, viene, mapa, tarjeta, guia, clase, children }: { clave: string; /** Se llega desde otro mapa, con viaje de cámara. */ viene: boolean; mapa: ReactNode; tarjeta: ReactNode; guia?: string; clase?: string; children?: ReactNode }) {
  const reducir = useReducedMotion()
  const demora = viene && !reducir ? 0.85 : 0.12
  return (
    <section data-guia={guia} className={cn('relative isolate min-h-[560px] flex-1 overflow-hidden rounded-[24px] border border-borde bg-tinta', clase)}>
      <div className="absolute inset-0">{mapa}</div>
      {children}
      <AnimatePresence mode="popLayout">
        {tarjeta && (
          <motion.aside
            key={clave}
            className="relative z-[500] m-3 flex flex-col gap-4 rounded-[22px] bg-superficie p-5 shadow-[0_12px_40px_rgba(19,27,22,0.22)] lg:absolute lg:top-3 lg:right-3 lg:m-0 lg:max-h-[calc(100%-24px)] lg:w-[380px] lg:overflow-y-auto"
            initial={{ opacity: 0, x: 28, scale: 0.98 }}
            animate={{ opacity: 1, x: 0, scale: 1 }}
            exit={{ opacity: 0, x: 28, pointerEvents: 'none', transition: { duration: 0.24, ease: 'easeOut' } }}
            transition={{ type: 'spring', stiffness: 220, damping: 30, delay: demora, opacity: { duration: 0.35, delay: demora } }}
          >
            {tarjeta}
          </motion.aside>
        )}
      </AnimatePresence>
    </section>
  )
}

/**
 * «Todos tus campos» (Lau, 29/10): todos juntos sobre el satélite y, al lado,
 * lo que suman y cada campo con lo suyo. Tocar uno lo elige, como en la barra.
 */
function TarjetaTodos({ campos, identidad, onElegir }: { campos: CampoMapa[]; identidad: CampoElegible[]; onElegir: (id: string) => void }) {
  const hacienda = usePermiso('hacienda')
  const quien = useQuienMira()
  const marca = (id: string) => identidad.find((c) => c.id === id)
  const cabezas = (c: CampoMapa) => c.potreros.reduce((n, p) => n + p.cabezas, 0)
  const hectareas = (c: CampoMapa) => c.hectareas ?? c.potreros.reduce((n, p) => n + (p.hectareas ?? 0), 0)
  const totalHa = campos.reduce((n, c) => n + hectareas(c), 0)
  const totalCab = campos.reduce((n, c) => n + cabezas(c), 0)
  return (
    <>
      <h2 className="t-seccion text-texto">{quien.dueno ? 'Tus' : 'Los'} {campos.length} campos</h2>
      <div className="flex gap-7">
        <p className="flex flex-col">
          <span className="t-numero">{ha(totalHa)}</span>
          <span className="mt-1 text-[13.5px] text-texto-suave">hectáreas</span>
        </p>
        {hacienda.ve && (
          <p className="flex flex-col">
            <span className="t-numero">{totalCab.toLocaleString('es-AR')}</span>
            <span className="mt-1 text-[13.5px] text-texto-suave">cabezas</span>
          </p>
        )}
      </div>
      <ul className="flex flex-col overflow-hidden rounded-[16px] border border-borde">
        {campos.map((c) => {
          const m = marca(c.id)
          const listo = estadoDe(c).tipo === 'listo'
          return (
            <li key={c.id} className="border-b border-borde/70 last:border-b-0">
              <button type="button" onClick={() => onElegir(c.id)} className={cn('group flex w-full items-center gap-3 px-3.5 py-3 text-left hover:bg-fondo', SUAVE)}>
                <span className="grid size-[24px] shrink-0 place-items-center rounded-[7px] text-[11.5px] font-extrabold text-white" style={{ background: m?.color }}>
                  {m?.letra}
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-[15px] font-bold text-texto">{c.nombre}</span>
                  <span className="t-cifra-mini block text-texto-suave">
                    {ha(hectareas(c))} ha{hacienda.ve && ` · ${cabezas(c)} cab`}
                  </span>
                </span>
                {!listo && <span className={cn('shrink-0 rounded-full px-2.5 py-1 text-[12px] font-bold', quien.dueno ? 'bg-principal-suave text-principal' : 'bg-superficie-hundida text-texto-suave')}>{quien.dueno ? 'Falta el mapa' : 'Sin mapa todavía'}</span>}
                <Icono nombre="Siguiente" tamano={16} className="shrink-0 text-texto-suave transition-transform group-hover:translate-x-0.5" />
              </button>
            </li>
          )
        })}
      </ul>
      <p className="text-[13.5px] text-texto-suave">Tocá un campo, acá o en el mapa, para ver sus potreros.</p>
    </>
  )
}
