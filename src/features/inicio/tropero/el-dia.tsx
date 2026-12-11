import { Tooltip } from '@base-ui/react/tooltip'
import { createContext, useContext, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useQueryClient } from '@tanstack/react-query'
import { motion, useReducedMotion } from 'framer-motion'
import { BotonChico } from '@/components/tropero/boton'
import { useMovimiento } from '@/components/tropero/boton-movimiento'
import { Giro } from '@/components/tropero/boton-partes'
import { useAccion } from '@/components/tropero/use-accion'
import { Icono, type NombreIcono } from '@/components/tropero/icono'
import tranquera from '@/assets/tropero/tranquera.webp'
import { Cabecera as CabeceraSeccion } from '@/components/tropero/cabecera'
import { WHATSAPP_TROPERO } from '@/features/acceso/reglas'
import { useAuth } from '@/features/auth/auth-context'
import { useCampoClima, type OpcionClima } from '@/features/cotizaciones/campo-clima'
import { useClima, usePronostico } from '@/features/cotizaciones/hooks'
import type { DiaPronostico } from '@/features/cotizaciones/api'
import { esDueno, nivelDe, puedeCargar, puedeVer, veePlata } from '@/features/empresa/secciones'
import { FilaTareaInicio } from '@/features/tareas/fila-tarea'
import { useTareas } from '@/features/tareas/hooks'
import { tareasParaAtender } from '@/features/tareas/tareas'
import { hoyLocal } from '@/lib/fecha'
import { LoQueMandaste } from './lo-que-mandaste'
import { LoQueSeCargo } from './lo-que-se-cargo'
import { botonFila } from './boton-fila'
import { ConMas, FilaPlegable } from './fila-plegable'
import { FraseEnPastillas } from './frase-celu'
import { frasesDelDia, type CampoDeLaFrase, type Renglon } from './frase-del-dia'
import { useNombres } from '@/features/empresa/use-nombres'
import { useFilasCargadas, useVisitaAnterior } from '../use-lo-cargado'
import { bajadaCargado, type Destino } from '../lo-cargado'
import { useEmpresa } from '@/features/empresa/use-empresa'
import { WmoIcon } from '@/features/cotizaciones/wmo-icon'
import { cn } from '@/lib/utils'
import { useVencimientos } from '@/features/agenda/hooks'
import { PagarPanel } from '@/features/agenda/tropero/pagar-panel'
import type { CategoriaConteo, Vencimiento } from '../api'
import { usePanoramaInicio } from '../hooks'
import { invalidarAvisos, useDeshacerMarca, useMarcarSenal } from '../marcar-senal'
import { useParaAtender } from '../para-atender-api'
import { lineaDeOtrasEspecies, rotuloDeLaPiramide, totalesDelRodeo } from './rodeo-totales'
import { delCampo, enCarriles, escenaDelClima, cosasParaHoy, franjasDelRodeo, lineaDePlata, plataCorta, potrerosParaMirar, proximos30, saludo, textoPotrerosParaMirar, textosVencidos, vencidosDe, type Cosa, type PuntoPlata } from './dia'
import { useCampoElegido, type CampoElegible } from '@/features/campos/campo-elegido'
import { CampoVisto } from '@/features/campos/campo-visto'
import { useCamposConPotreros } from '@/features/campos/hooks'
import { caraSinHacienda, type CaraSinHacienda } from '@/features/hacienda/tropero/sin-hacienda'
import { EscenaClima } from './escena-clima'
import { useGanadoCampania, useLluviaDelMes, useUltimaLluviaCargada } from './use-dia'
import { RecorridaPanel } from './recorrida-panel'
import { useQuienMira } from '@/features/empresa/use-quien-mira'
import { usePermiso } from '@/features/empresa/use-permiso'

const CURVA = [0.22, 1, 0.36, 1] as const
const TARJETA = 'rounded-[20px] border border-borde bg-superficie px-6 py-5'
/**
 * La escala del Inicio: todos los paneles usan estos tamaños, así un ajuste se
 * hace una vez y no panel por panel.
 */
const T = {
  /** Título de cada panel. */
  titulo: 't-seccion text-texto',
  /** La línea de «para qué sirve» debajo del título. */
  bajada: 'text-[14px] text-texto-suave',
  /** Nombres, filas y etiquetas dentro de un gráfico. */
  texto: 'text-[15px] text-texto',
  /** Fechas, aclaraciones y ejes. */
  chico: 'text-[13px] text-texto-suave',
  /** Un número destacado dentro de un panel. */
  numero: 't-numero',
  /** Un número de fila (pronóstico, montos de una lista). */
  numeroChico: 't-cifra font-bold',
} as const

/**
 * Inicio · El día (página 35). Pensado desde el productor que abre la compu a
 * la mañana: primero, si hay algo que atender (y qué); después, el pulso del
 * campo en cuatro números que llevan a su lugar (hacienda, plata, lluvia,
 * recorrida); y a la vista, sin bajar, la lista para atender y los cobros y
 * pagos. El detalle (croquis, rodeo, clima) va abajo, para el que lo busca.
 */
export function ElDia() {
  const { user } = useAuth()
  const { data: membresia } = useEmpresa()
  const plata = veePlata(membresia)
  // Cada bloque, sólo si la persona ve esa sección (permisos, 13/11). Lo que no ve
  // no se muestra: un «Nunca se recorrió» sobre datos que no puede leer sería falso.
  const veCampos = puedeVer(membresia, 'campos')
  const veHacienda = puedeVer(membresia, 'hacienda')
  const mandaPlata = !!membresia && nivelDe(membresia, 'plata') === 'solo_manda'
  const mandaCampos = !!membresia && nivelDe(membresia, 'campos') === 'solo_manda'
  const panorama = usePanoramaInicio()
  const camposQ = useCamposConPotreros()
  const atender = useParaAtender()
  // Las tareas del bot y del asistente (10/12): las de hoy o vencidas, de quien mira (el dueño, todas).
  const tareasQ = useTareas()
  const inicio = useCampoElegido()
  const campoId = inicio.elegido?.id ?? null
  // El clima del campo elegido; con todos, el que se eligió para el clima.
  const { actual, opciones, cargando: cargandoCampos } = useCampoClima()
  const lugar = (campoId ? opciones.find((o) => o.id === campoId) : null) ?? actual
  const pronostico = usePronostico(lugar?.ubicacion ?? null)
  const lluvia = useLluviaDelMes(lugar?.ubicacion ?? null)
  const cargada = useUltimaLluviaCargada(lugar?.id ?? null)
  const ganado = useGanadoCampania(campoId)
  // Lo que se cargó (Lau eligió la muestra C, 07/12): al lado de «Para atender hoy».
  const empresaId = membresia?.empresa_id ?? ''
  const { nombreDe } = useNombres()
  const [haceUnDia] = useState(() => new Date(Date.now() - 86_400_000).toISOString())
  const cargado = useFilasCargadas({ empresaId, campoId, ve: { campos: veCampos, hacienda: veHacienda, plata } })
  const anterior = useVisitaAnterior(user?.id ?? null, empresaId)
  const reducir = useReducedMotion()
  const navigate = useNavigate()
  // El pago que se está marcando, sobre el Inicio (con los datos que usa la Agenda).
  // Se guarda el pago entero (no sólo el id): al marcarlo sale de la lista de pendientes y,
  // si se buscara ahí, el panel se cerraría antes de mostrar el «Listo».
  const vencAgenda = useVencimientos()
  const [itemPago, setItemPago] = useState<NonNullable<typeof vencAgenda.data>[number] | null>(null)
  // La última recorrida, abierta sobre el Inicio (INI-03): antes la tarjeta sólo bajaba la página.
  const [verRecorrida, setVerRecorrida] = useState(false)
  const abrirPago = (id: string) => {
    const v = vencAgenda.data?.find((x) => x.id === id)
    if (!v) return false
    setItemPago(v)
    return true
  }

  const irA = (d: Destino) => {
    if (d.a === 'animal') navigate(`/hacienda/${d.id}`)
    else if (d.a === 'potrero') navigate(`/campos?potrero=${d.id}`)
    else if (d.a === 'pago') {
      if (!abrirPago(d.id)) navigate(`/agenda?mov=${d.id}`)
    }
    else if (d.a === 'movimiento') navigate(`/analitica/movimientos${d.texto ? `?q=${encodeURIComponent(d.texto)}` : ''}`)
    else document.getElementById('clima')?.scrollIntoView({ behavior: 'smooth', block: 'start' })
  }

  if (panorama.isLoading || atender.isLoading) return <div className="h-[132px] animate-pulse rounded-[22px] bg-superficie-hundida" aria-busy />
  if (panorama.error || !panorama.data) return <p className="text-texto-suave">No pudimos cargar el Inicio. Revisá la conexión y probá de nuevo.</p>

  const v = delCampo(campoId, panorama.data, atender.data)
  // Un campo agrícola sin hacienda (Lau, 16/11): lo sembrado en lugar de las cabezas
  // y sin el rodeo vacío. Con «Todos», sólo si todos son agrícolas; uno ganadero sin
  // animales sigue viendo la hacienda (le falta cargarla).
  const camposDeLaVista = (camposQ.data ?? []).filter((c) => !campoId || c.id === campoId)
  const agricola = v.totalCabezas === 0 && camposDeLaVista.length > 0 ? sembradoDe(camposDeLaVista.map(caraSinHacienda)) : null
  // Con Campos en «Ve» se ve lo que hay que atender, pero «Mandar la recorrida» es cargar: lleva a mirar el campo.
  const cargaCampos = puedeCargar(membresia, 'campos')
  // Con la Plata en «Ve», marcar «Ya lo pagué» es cargar: abre el pago para mirarlo (ahí dice quién lo marca).
  const cargaPlata = puedeCargar(membresia, 'plata')
  // Todas las de hoy: la bienvenida las cuenta por campo y el panel las lista (4 a la vista y «Ver N más»).
  const hoy = hoyLocal()
  const tareas = tareasParaAtender(tareasQ.data ?? [], hoy, user?.id ?? null, esDueno(membresia))
  const cosas = cosasParaHoy(veCampos ? v.potreros : [], plata ? v.vencimientos : [], veCampos ? v.sinRecorrer : [], 60, tareas, hoy).map((c) =>
    !cargaCampos && c.accion.to.startsWith('whatsapp:') ? { ...c, accion: { texto: 'Ver el campo', to: '/campos' } }
    : !cargaPlata && c.accion.to.startsWith('/agenda?mov=') ? { ...c, accion: { ...c.accion, texto: 'Ver' } }
    : c,
  )
  // Lo nuevo que cargaron otros desde la visita anterior (o, la primera vez, en el último día).
  const desdeNuevas = anterior ?? haceUnDia
  const cargasNuevas = cargado.filas.filter((x) => x.cuando > desdeNuevas && x.createdBy && x.createdBy !== user?.id)
  const camposDeLaFrase: CampoDeLaFrase[] = inicio.elegido ? [inicio.elegido] : inicio.campos
  const renglones = frasesDelDia({ cosas, cargas: cargasNuevas, campos: camposDeLaFrase, nombreDe })
  const crudo = String(user?.user_metadata?.nombre ?? '').trim().split(/\s+/)[0] ?? ''
  const nombre = crudo.charAt(0).toLocaleUpperCase('es-AR') + crudo.slice(1)
  const manana = pronostico.data?.[1]
  const entra = (i: number) =>
    reducir ? {} : { initial: { opacity: 0, y: 10 }, animate: { opacity: 1, y: 0 }, transition: { duration: 0.4, delay: i * 0.06, ease: CURVA } }

  return (
    <AbrirPago.Provider value={abrirPago}>
    <div className="mx-auto flex w-full ancho-pagina flex-col gap-5">
      <motion.div {...entra(0)}>
        <Cabecera veAlgo={veCampos || plata || veHacienda} titulo={saludo(new Date().getHours(), nombre)} renglones={renglones} camposDeLaFrase={camposDeLaFrase} campos={inicio.campos} elegido={inicio.elegido} />
      </motion.div>

      {/* Una sola franja, cuatro celdas: se lee como un tablero, no como cuatro cajas. */}
      <motion.div
        {...entra(1)}
        className={cn('grid grid-cols-2 overflow-hidden rounded-[20px] border border-borde bg-superficie [&>*]:border-borde max-lg:[&>*:nth-child(-n+2)]:border-b max-lg:[&>*:nth-child(odd)]:border-r lg:[&>*+*]:border-l', ['', 'lg:grid-cols-1', 'lg:grid-cols-2', 'lg:grid-cols-3', 'lg:grid-cols-4'][1 + Number(veHacienda) + Number(plata) + Number(veCampos)])}
      >
        {veHacienda && (agricola ? <PulsoSembrado {...agricola} /> : <PulsoHacienda total={v.totalCabezas} campos={campoId ? 1 : inicio.campos.length} cats={v.porCategoria} nacimientos={v.nacimientos} />)}
        {/* La plata sólo para quien el dueño se la habilitó (Configuración → Personas). */}
        {plata && <PulsoPlata vencimientos={v.vencimientos} ganado={ganado.data ?? null} />}
        <PulsoLluvia
          lugar={lugar?.nombre ?? null}
          mm={lluvia.data ?? null}
          // Sin un campo con ubicación no hay a quién preguntarle el clima: antes quedaba en «…» para siempre.
          estado={lluvia.isError ? 'error' : lluvia.data !== undefined ? 'listo' : lugar || cargandoCampos ? 'cargando' : 'sin-lugar'}
          manana={manana ?? null}
          cargada={cargada.data ?? null}
        />
        {/* Los mismos potreros que nombra la frase y lista «Para atender» (MOV-04): antes contaba también las novedades sueltas.
            La tarjeta abre la recorrida (INI-03). */}
        {veCampos && <PulsoRecorrida ultima={v.ultimaRecorridaHace} potreros={potrerosParaMirar(v.potreros)} sinRecorrer={v.sinRecorrer} carga={cargaCampos} onAbrir={() => setVerRecorrida(true)} />}
      </motion.div>

      {/* Quien sólo manda: cómo mandar y lo último que mandó (permisos, 14/11). */}
      {(mandaPlata || mandaCampos) && (
        <motion.div {...entra(2)}>
          <LoQueMandaste plata={mandaPlata} campos={mandaCampos} />
        </motion.div>
      )}

      {/* Dos paneles (Lau, opción B del 10/12): lo que hay que atender y lo que cargó tu gente. Siempre a la par (11/12):
          el mismo alto de fila y el «Ver N más» al pie de cada uno. */}
      {(veCampos || plata || veHacienda) && (
        <motion.div {...entra(2)} className="grid items-stretch gap-5 lg:grid-cols-2">
          {(veCampos || plata || tareas.length > 0) && <ParaAtenderHoy cosas={cosas} empresaId={empresaId} hoy={hoy} />}
          <section id="lo-cargado" aria-labelledby="lo-cargado-titulo" className={cn('flex min-w-0 scroll-mt-6 flex-col overflow-hidden rounded-[20px] border border-borde bg-superficie', !(veCampos || plata) && 'lg:col-span-2')}>
            <div className="flex flex-wrap items-baseline gap-x-3 gap-y-0.5 border-b border-borde px-6 py-4">
              <h2 id="lo-cargado-titulo" className={T.titulo}>Lo que se cargó</h2>
              <span className={T.bajada}>{bajadaCargado(cargado.filas, anterior, user?.id ?? null)}</span>
            </div>
            <LoQueSeCargo filas={cargado.filas} anterior={anterior} yo={user?.id ?? null} onIr={irA} cargando={cargado.isLoading} />
          </section>
        </motion.div>
      )}

      {/* El campo hoy: el rodeo y el clima en un solo panel, divididos por una línea. */}
      <motion.div
        {...entra(3)}
        className={cn('grid overflow-hidden rounded-[20px] border border-borde bg-superficie', veHacienda && !agricola && 'lg:grid-cols-[minmax(0,1fr)_360px]')}
      >
        {veHacienda && !agricola && <EstructuraDelRodeo cats={v.porCategoria} total={v.totalCabezas} campo={inicio.elegido?.nombre ?? null} />}
        <div className={cn('border-borde', veHacienda && !agricola && 'max-lg:border-t lg:border-l')}>
          <Clima lugar={lugar} />
        </div>
      </motion.div>


      {/* Sólo para quien tiene la plata habilitada (permisos, 13/11): antes salía en $0. */}
      {plata && (
        <motion.div {...entra(4)}>
          <LaPlata vencimientos={v.vencimientos} />
        </motion.div>
      )}
    </div>
    {membresia?.empresa_id && <PagarPanel item={itemPago} empresaId={membresia.empresa_id} onCerrar={() => setItemPago(null)} />}
    {/* «Para mirar» con la misma lista que cuenta la tarjeta (MOV-04). */}
    {veCampos && <RecorridaPanel abierto={verRecorrida} onCerrar={() => setVerRecorrida(false)} campoId={campoId} potreros={potrerosParaMirar(v.potreros)} />}
    </AbrirPago.Provider>
  )
}

/** Ir a una sección del Inicio («#clima») o a otra pantalla («/agenda»). */
/** Abre el pago o cobro de un vencimiento sobre el Inicio (Lau, 18/11): «Ya lo pagué» antes
 *  llevaba a la Agenda y al terminar quedabas ahí. Lo da ElDia; sin él, se navega como siempre. */
const AbrirPago = createContext<((id: string) => boolean) | null>(null)

function useIr() {
  const navigate = useNavigate()
  const abrirPago = useContext(AbrirPago)
  return (destino: string) => {
    // «/agenda?mov=<id>»: el pago se marca acá mismo, en el panel, y la fila se va del Inicio.
    const mov = destino.match(/^\/agenda\?mov=([^&]+)$/)?.[1]
    if (mov && abrirPago?.(mov)) return
    // «whatsapp:texto»: el WhatsApp de Troppero con el mensaje empezado (la recorrida se cuenta ahí).
    if (destino.startsWith('whatsapp:')) return void window.open(`https://wa.me/${WHATSAPP_TROPERO}?text=${encodeURIComponent(destino.slice(9))}`, '_blank', 'noopener')
    if (destino.startsWith('#')) document.getElementById(destino.slice(1))?.scrollIntoView({ behavior: 'smooth', block: 'start' })
    else navigate(destino)
  }
}

// ===== La cabecera: el saludo, lo importante en chips y los accesos =====


function Cabecera({
  veAlgo = true,
  titulo,
  renglones,
  camposDeLaFrase,
  campos,
  elegido,
}: {
  titulo: string
  renglones: Renglon[]
  camposDeLaFrase: CampoDeLaFrase[]
  campos: CampoElegible[]
  elegido: CampoElegible | null
  veAlgo?: boolean
}) {
  return (
    // La tranquera y el camino (Figma 233:113): el mismo encabezado de todas las secciones. Debajo del saludo, lo que
    // hay que saber de cada campo (Lau, 10/12, opción B); para actuar están los paneles.
    <CabeceraSeccion imagen={tranquera} posicion="50% 42%" encima={<CampoVisto campos={campos} elegido={elegido} />}>
      <h1 className="t-pagina text-texto">{titulo}</h1>
      {veAlgo && (
        <div className="mt-5 max-w-[720px]">
          {/* Las mismas pastillas del celular, que pasan solas (Lau, 11/12, opción 2). */}
          <FraseEnPastillas renglones={renglones} campos={camposDeLaFrase} grande />
        </div>
      )}
    </CabeceraSeccion>
  )
}

// ===== El pulso del campo: cuatro números, cada uno lleva a su lugar =====

const NUMERO = 't-numero text-texto'

/**
 * Una tarjeta del pulso, leída en orden (Lau, 08/11): 1) el número grande;
 * 2) el estado, en una etiqueta de color si pide atención; 3) de qué es y el
 * detalle, en chico. El ícono, en el color de su tema.
 */
function Pulso({
  titulo,
  icono,
  tinte,
  destino,
  onAbrir,
  pie,
  pieTono = null,
  children,
}: {
  titulo: string
  icono: NombreIcono
  /** El círculo del ícono: el color del tema de la tarjeta. */
  tinte: string
  destino: string
  /** Si está, la tarjeta abre algo sobre el Inicio en vez de ir a `destino`. */
  onAbrir?: () => void
  pie: React.ReactNode
  /** Si el pie pide atención, va en una etiqueta de ese color. */
  pieTono?: 'problema' | 'atencion' | 'bien' | null
  children: React.ReactNode
}) {
  const ir = useIr()
  return (
    <button type="button" onClick={() => (onAbrir ? onAbrir() : ir(destino))} className="group flex min-h-[136px] flex-col px-5 py-4 text-left transition-colors hover:bg-superficie-hundida/50">
      <span className="flex items-center gap-2.5 text-[13.5px] font-semibold text-texto-suave">
        <span className={cn('grid size-7 shrink-0 place-items-center rounded-full', tinte)}>
          <Icono nombre={icono} tamano={16} />
        </span>
        {titulo}
        <span className="ml-auto text-principal opacity-0 transition-opacity group-hover:opacity-100">
          <Icono nombre="Siguiente" tamano={16} />
        </span>
      </span>
      <span className="mt-3 flex-1">{children}</span>
      <span
        className={cn(
          'mt-2.5 w-fit text-[13px] leading-snug',
          pieTono === 'problema' && 'font-bold text-estado-problema-texto',
          pieTono === 'atencion' && 'font-bold text-estado-atencion-texto',
          pieTono === 'bien' && 'font-bold text-estado-bien-texto',
          !pieTono && 'text-texto-suave',
        )}
      >
        {pie}
      </span>
    </button>
  )
}

function PulsoHacienda({ total, campos, cats, nacimientos }: { total: number; campos: number; cats: CategoriaConteo[]; nacimientos: number }) {
  const quien = useQuienMira()
  const franjas = franjasDelRodeo(cats)
  return (
    <Pulso
      titulo="Hacienda"
      icono="Vaca"
      tinte="bg-principal-suave text-principal"
      destino="/hacienda"
      pieTono={nacimientos > 0 ? 'atencion' : null}
      pie={nacimientos > 0 ? `+${nacimientos} nacimientos sin caravana` : campos > 1 ? `En ${quien.dueno ? 'tus' : 'los'} ${campos} campos` : 'Ver por potrero'}
    >
      <span className="flex items-baseline gap-2">
        <span className={NUMERO}>{total.toLocaleString('es-AR')}</span>
        <span className="text-[14px] font-semibold text-texto-suave">cabezas</span>
      </span>
      {franjas.length > 0 && (
        <span className="mt-3 flex h-1.5 gap-1">
          {franjas.map((f) => (
            <span key={f.nombre} className={cn('rounded-full', f.clase)} style={{ flexGrow: f.cabezas }} />
          ))}
        </span>
      )}
    </Pulso>
  )
}

/** Lo sembrado de los campos agrícolas de la vista (null si alguno no es agrícola). */
function sembradoDe(caras: CaraSinHacienda[]): { hectareas: number; sembrado: { cultivo: string; hectareas: number }[] } | null {
  if (!caras.every((c) => c.tipo === 'agricola')) return null
  const porCultivo = new Map<string, number>()
  let hectareas = 0
  for (const c of caras) {
    if (c.tipo !== 'agricola') continue
    hectareas += c.hectareas
    for (const x of c.sembrado) porCultivo.set(x.cultivo, (porCultivo.get(x.cultivo) ?? 0) + x.hectareas)
  }
  return { hectareas, sembrado: [...porCultivo].map(([cultivo, ha]) => ({ cultivo, hectareas: ha })).sort((a, b) => b.hectareas - a.hectareas) }
}

const ha = (n: number) => `${Math.round(n).toLocaleString('es-AR')} ha`

function PulsoSembrado({ hectareas, sembrado }: { hectareas: number; sembrado: { cultivo: string; hectareas: number }[] }) {
  const total = sembrado.reduce((s, x) => s + x.hectareas, 0)
  return (
    <Pulso
      titulo="Sembrado"
      icono="Campos"
      tinte="bg-estado-bien-suave text-estado-bien-texto"
      destino="/campos"
      pieTono={null}
      pie={sembrado.length ? sembrado.slice(0, 2).map((x) => `${x.cultivo} ${ha(x.hectareas)}`).join(' · ') : `${ha(hectareas)} de campo, nada sembrado`}
    >
      <span className="flex items-baseline gap-2">
        <span className={NUMERO}>{Math.round(total).toLocaleString('es-AR')}</span>
        <span className="text-[14px] font-semibold text-texto-suave">ha</span>
      </span>
    </Pulso>
  )
}

function PulsoPlata({ vencimientos, ganado }: { vencimientos: Vencimiento[]; ganado: number | null }) {
  const p30 = proximos30(vencimientos)
  // Pagos y cobros aparte, con la misma cuenta que el celular (MOV-04 y PLA-04): antes decía
  // «16 vencidos · $71M» con los cobros en la cantidad y sólo los pagos en el monto.
  const vencidos = textosVencidos(vencidosDe(vencimientos))
  const hayVencidos = vencidos.pagos !== null || vencidos.cobros !== null
  return (
    <Pulso
      titulo="Próximos 30 días"
      icono="Plata"
      tinte={p30 < 0 ? 'bg-estado-problema-suave text-estado-problema-texto' : 'bg-estado-bien-suave text-estado-bien-texto'}
      destino="/agenda"
      pieTono={hayVencidos ? 'problema' : null}
      pie={
        hayVencidos ? (
          <>
            {vencidos.pagos && <span className="block">{vencidos.pagos}</span>}
            {vencidos.cobros && <span className="block">{vencidos.cobros}</span>}
          </>
        ) : ganado !== null && ganado !== 0 ? (
          `Desde julio: ${plataCorta(ganado, true)}`
        ) : (
          'Nada vencido'
        )
      }
    >
      <span className={cn(NUMERO, p30 < 0 ? 'text-estado-problema-texto' : 'text-estado-bien-texto')}>
        {p30 === 0 ? '$0' : plataCorta(p30, true)}
      </span>
      <span className="mt-1 block truncate text-[12.5px] text-texto-suave">cobros menos pagos</span>
    </Pulso>
  )
}

/**
 * Mientras llega un dato: el lugar que va a ocupar, sin texto (INI-04, auditoría del 7/12: durante unos
 * segundos se leían «…mm», «Calculando la lluvia…» y «—», que parecían datos rotos).
 */
function Hueso({ className }: { className?: string }) {
  return <span aria-hidden className={cn('block animate-pulse rounded-[8px] bg-superficie-hundida', className)} />
}

type EstadoClima = 'cargando' | 'error' | 'listo' | 'sin-lugar'

/**
 * La lluvia del campo: el pronóstico es el dato principal; lo cargado (el pluviómetro) va abajo, si hay (Lau, 01/12).
 * «Cargando» y «sin datos» se dicen distinto (ronda 4, E2: un «—» no decía si faltaba el dato o todavía no llegaba):
 * cargando es el esqueleto; «—» sólo cuando el clima no respondió o el campo no tiene ubicación.
 */
function PulsoLluvia({ lugar, mm, estado, manana, cargada }: {
  lugar: string | null; mm: number | null; estado: EstadoClima
  manana: DiaPronostico | null; cargada: { mm: number; fecha: string } | null
}) {
  const pluviometro = cargada ? `Tu pluviómetro: ${cargada.mm.toLocaleString('es-AR')} mm el ${cargada.fecha.slice(8, 10)}/${cargada.fecha.slice(5, 7)}` : null
  const cargando = estado === 'cargando' && mm === null
  return (
    <Pulso
      titulo={lugar ? `Lluvia en ${lugar}` : 'Lluvia'}
      icono="Lluvia"
      tinte="bg-sky-soft text-sky"
      destino="#clima"
      pieTono={!pluviometro && manana && manana.lluviaProb >= 40 ? 'atencion' : null}
      pie={
        pluviometro ??
        (manana ? (
          manana.lluviaProb >= 40 ? `Mañana ${manana.lluviaProb} % de lluvia` : `Mañana ${manana.max}°, sin lluvia`
        ) : estado === 'error' ? (
          'El clima no respondió'
        ) : estado === 'sin-lugar' ? (
          'Falta la ubicación del campo'
        ) : cargando ? (
          <Hueso className="h-3.5 w-28" />
        ) : (
          'Pronóstico abajo'
        ))
      }
    >
      {cargando ? (
        <span aria-busy className="flex flex-col gap-2">
          <span className="sr-only">Cargando la lluvia</span>
          <Hueso className="h-[34px] w-24" />
          <Hueso className="h-3 w-36" />
        </span>
      ) : (
        <>
          <span className="flex items-baseline gap-2">
            <span className={NUMERO}>{mm !== null ? `≈${mm}` : '—'}</span>
            <span className="text-[14px] font-semibold text-texto-suave">mm</span>
          </span>
          <span className="mt-1 block truncate text-[12.5px] text-texto-suave">
            {mm !== null ? 'en 30 días, según el pronóstico' : estado === 'sin-lugar' ? 'sin campo con ubicación' : 'sin datos del clima ahora'}
          </span>
        </>
      )}
    </Pulso>
  )
}

function PulsoRecorrida({ ultima, potreros, sinRecorrer, carga, onAbrir }: { ultima: number | null; potreros: { nivel: string }[]; sinRecorrer: { campo: string }[]; carga: boolean; onAbrir: () => void }) {
  // Todavía no hubo ninguna: no es una alarma (un campo recién empezado) ni «todo en orden».
  if (ultima === null)
    return (
      <Pulso titulo="Última recorrida" icono="Recorrida" tinte="bg-superficie-hundida text-texto-suave" destino="#para-atender" pieTono={null} pie={carga ? 'La primera la mandás por WhatsApp' : 'Todavía no hay ninguna'}>
        <span className={NUMERO}>Todavía no</span>
      </Pulso>
    )
  // Más de dos semanas sin recorrer: el número en color de atención.
  const vieja = ultima > 14
  // No «Dejó N potreros»: no son todos de la última recorrida, cada potrero cuenta con su última observación (MOV-04).
  const pie = textoPotrerosParaMirar(potreros.length) ?? (sinRecorrer.length > 0 ? `${sinRecorrer[0]!.campo} sin recorrer` : 'Todo en orden')
  // Rojo si alguno es para atender ya; si todos son para prevenir, en atención (como en la frase del día).
  const tono = potreros.some((p) => p.nivel === 'atender') ? 'problema' : potreros.length > 0 || sinRecorrer.length > 0 ? 'atencion' : 'bien'
  return (
    <Pulso
      titulo="Última recorrida"
      icono="Recorrida"
      tinte={vieja ? 'bg-estado-atencion-suave text-estado-atencion-texto' : 'bg-estado-bien-suave text-estado-bien-texto'}
      destino="#para-atender"
      // Abre la recorrida: qué se vio y cuáles quedaron para mirar (INI-03).
      onAbrir={onAbrir}
      pieTono={tono}
      pie={pie}
    >
      {ultima <= 1 ? (
        <span className={cn(NUMERO, vieja && 'text-estado-atencion-texto')}>{ultima === 0 ? 'Hoy' : 'Ayer'}</span>
      ) : (
        <span className="flex items-baseline gap-2">
          <span className="text-[14px] font-semibold text-texto-suave">hace</span>
          <span className={cn(NUMERO, vieja && 'text-estado-atencion-texto')}>{ultima}</span>
          <span className="text-[14px] font-semibold text-texto-suave">días</span>
        </span>
      )}
    </Pulso>
  )
}

// ===== Para atender hoy: tarjetas que se entienden sin leer =====

const TONO = {
  problema: { icono: 'bg-estado-problema-suave text-estado-problema-texto', dato: 'text-estado-problema-texto' },
  atencion: { icono: 'bg-estado-atencion-suave text-estado-atencion-texto', dato: 'text-texto-suave' },
  aviso: { icono: 'bg-superficie-hundida text-texto-suave', dato: 'text-texto-suave' },
} as const

function ParaAtenderHoy({ cosas, empresaId, hoy }: { cosas: Cosa[]; empresaId: string; hoy: string }) {
  return (
    <section id="para-atender" aria-labelledby="atender-hoy" className="flex min-w-0 scroll-mt-6 flex-col overflow-hidden rounded-[20px] border border-borde bg-superficie">
      <div className="flex flex-wrap items-baseline gap-x-3 gap-y-0.5 border-b border-borde px-6 py-4">
        <h2 id="atender-hoy" className={T.titulo}>
          Para atender
        </h2>
        {cosas.length > 1 && <span className={T.bajada}>De lo más urgente a lo que puede esperar</span>}
      </div>
      {cosas.length === 0 ? (
        <div className="flex items-center gap-4 px-6 py-5">
          <span className="grid size-11 place-items-center rounded-full bg-estado-bien-suave text-estado-bien-texto">
            <Icono nombre="Guardar" />
          </span>
          <div>
            <p className="t-tarjeta text-texto">Todo en orden</p>
            <p className="text-[14px] text-texto-suave">Lo que deje la recorrida o venza en la agenda aparece acá.</p>
          </div>
        </div>
      ) : (
        <ConMas items={cosas} render={(c) => (c.tarea ? <FilaTareaInicio key={c.key} t={c.tarea} hoy={hoy} /> : <FilaCosa key={c.key} c={c} empresaId={empresaId} />)} />
      )}
    </section>
  )
}

/** Una cosa para atender (opción B, 10/12): la fila dice qué es; al abrirla, qué hacer. */
function FilaCosa({ c, empresaId }: { c: Cosa; empresaId: string }) {
  const ir = useIr()
  const t = TONO[c.tono]
  const cobro = c.plata?.cobro
  return (
    <li>
      <FilaPlegable
        icono={<Icono nombre={c.icono} />}
        iconoClase={t.icono}
        titulo={c.plata ? mayuscula(c.que) : <><b className="font-heading font-extrabold">{c.lugar}</b> · {c.que}</>}
        meta={mayuscula(c.datos.join(' · '))}
        metaClase={c.tono === 'problema' ? 'font-semibold text-estado-problema-texto' : undefined}
        monto={c.plata?.monto ? `${cobro ? '+' : ''}${plataCorta(cobro ? c.plata.monto : -c.plata.monto)}` : null}
        montoClase={cobro ? 'text-estado-bien-texto' : undefined}
      >
        <button type="button" className={botonFila(true)} onClick={() => ir(c.accion.to)}>
          {c.accion.texto}
        </button>
        {c.senal && <SeSoluciono senal={c.senal} empresaId={empresaId} />}
      </FilaPlegable>
    </li>
  )
}

const mayuscula = (x: string) => x.charAt(0).toUpperCase() + x.slice(1)

/** «Se solucionó»: marca la señal de la recorrida. Queda confirmada en el lugar («Solucionado»)
 *  con «Deshacer» (deshacer existe de verdad: useDeshacerMarca); la lista se refresca después.
 *  Si algo no sale, el botón gira, se sacude y dice el motivo (el compacto, sólo con el ícono). */
export function SeSoluciono({ senal, empresaId, compacto = false }: { senal: NonNullable<Cosa['senal']>; empresaId: string; compacto?: boolean }) {
  const qc = useQueryClient()
  const marcar = useMarcarSenal()
  const deshacer = useDeshacerMarca()
  const [marca, setMarca] = useState<string | null>(null)
  const marcarAccion = useAccion(
    async () => {
      const id = await marcar.mutateAsync({ empresaId, potreroId: senal.potreroId, observacionId: senal.observacionId, tipo: senal.tipo, estado: 'resuelto' })
      setMarca(id)
      // Primero se ve la confirmación; la lista se actualiza un rato después.
      window.setTimeout(() => invalidarAvisos(qc, senal.potreroId), 6000)
    },
    { sinListo: true },
  )
  const deshacerAccion = useAccion(
    async () => {
      if (!marca) return 'falta'
      await deshacer.mutateAsync(marca)
      setMarca(null)
    },
    { sinListo: true },
  )
  const refMarcar = useMovimiento(marcarAccion)
  const refDeshacer = useMovimiento(deshacerAccion)
  // Marcarlo solucionado es cargar en Campos (permisos, 13/11).
  const { carga } = usePermiso('campos')
  if (!carga) return null
  if (marca)
    return (
      <span className="flex shrink-0 items-center justify-center gap-1 text-[13.5px] font-bold text-estado-bien-texto">
        <Icono nombre="Guardar" tamano={16} /> {compacto ? '' : 'Solucionado'}
        <button
          ref={refDeshacer}
          type="button"
          aria-busy={deshacerAccion.estado === 'cargando' || undefined}
          className="inline-flex items-center gap-1 rounded-full px-2 py-1 text-[13px] text-principal hover:bg-principal-suave"
          onClick={() => void deshacerAccion.correr()}
        >
          {deshacerAccion.estado === 'cargando' && <Giro className="size-3.5" />}
          {deshacerAccion.estado === 'motivo' ? deshacerAccion.motivo : deshacerAccion.estado === 'fallo' ? 'Probar de nuevo' : 'Deshacer'}
        </button>
      </span>
    )
  const fallo = marcarAccion.estado === 'motivo' || marcarAccion.estado === 'fallo'
  return (
    <button
      ref={refMarcar}
      type="button"
      onClick={() => void marcarAccion.correr()}
      aria-busy={marcarAccion.estado === 'cargando' || undefined}
      aria-label={fallo ? `No salió: ${marcarAccion.estado === 'motivo' ? marcarAccion.motivo : 'probá de nuevo'}` : 'Se solucionó'}
      title={marcarAccion.estado === 'motivo' ? marcarAccion.motivo : 'Se solucionó'}
      className={compacto ? 'inline-grid size-9 shrink-0 place-items-center rounded-full border-[1.5px] border-neutro-300 bg-superficie text-texto hover:bg-superficie-hundida' : botonFila()}
    >
      {marcarAccion.estado === 'cargando' ? <Giro className="size-4" /> : <Icono nombre={fallo ? 'Reintentar' : 'Guardar'} tamano={16} />}
      {!compacto && (marcarAccion.estado === 'motivo' ? marcarAccion.motivo : marcarAccion.estado === 'fallo' ? 'Probar de nuevo' : 'Se solucionó')}
    </button>
  )
}

// ===== La plata de los próximos 30 días: una línea de tiempo =====

const MES = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic']
const HORIZONTE = 30
/** Ancho de la columna de lo vencido, a la izquierda de la línea. */
const VENCIDO = 190

/** Lo que ocupa cada burbuja a lo ancho (con su monto y su nombre), para repartirlas sin que se pisen. */
const ANCHO_ETIQUETA = 124
/** Alto de un carril: la burbuja más grande, su monto y su nombre, y aire. */
const CARRIL = 104

function LaPlata({ vencimientos }: { vencimientos: Vencimiento[] }) {
  const navigate = useNavigate()
  const l = lineaDePlata(vencimientos, HORIZONTE)
  const hoy = new Date()
  const fechaDe = (dia: number) => {
    const d = new Date(hoy)
    d.setDate(d.getDate() + dia)
    return `${d.getDate()} ${MES[d.getMonth()]}`
  }
  // El ancho real de la línea: las posiciones se calculan en píxeles para repartir en carriles.
  const [ancho, setAncho] = useState(900)
  const medir = (el: HTMLDivElement | null) => {
    if (!el) return
    const ro = new ResizeObserver(([e]) => setAncho(Math.round(e!.contentRect.width)))
    ro.observe(el)
  }
  const largo = Math.max(200, ancho - VENCIDO - 38)
  const xDe = (dia: number) => VENCIDO + 16 + (largo * Math.max(0, dia)) / HORIZONTE
  // Lo del mismo día y del mismo lado, en una burbuja («3 pagos»): el detalle, al pasar el mouse.
  const juntos = (lista: PuntoPlata[]) => {
    const m = new Map<string, PuntoPlata[]>()
    for (const p of lista) m.set(`${p.dia}-${p.cobro}`, [...(m.get(`${p.dia}-${p.cobro}`) ?? []), p])
    return [...m.values()].map((g) => (g.length === 1 ? g[0]! : { ...g[0]!, id: g.map((x) => x.id).join('+'), monto: g.reduce((t, x) => t + x.monto, 0), descripcion: `${g.length} ${g[0]!.cobro ? 'cobros' : 'pagos'}: ${g.map((x) => x.descripcion).join(', ')}`, grupo: g }))
  }
  const futuros = juntos(l.futuros)
  // Tamaño por monto (área ∝ plata), entre 16 y 48 px.
  const maxFuturo = Math.max(1, ...futuros.map((p) => p.monto))
  const tam = (m: number) => 16 + 32 * Math.sqrt(m / maxFuturo)
  // Ninguna burbuja a la izquierda del eje: ahí está la columna de lo vencido.
  const reparto = (lista: PuntoPlata[]) => enCarriles(lista.map((p) => ({ id: p.id, x: xDe(p.dia), ancho: Math.max(tam(p.monto), ANCHO_ETIQUETA) })), 10, VENCIDO + 4)
  const arriba = reparto(futuros.filter((p) => p.cobro))
  const abajo = reparto(futuros.filter((p) => !p.cobro))
  // Arriba se deja lugar para los carriles; abajo, además, la fila de fechas pegada a la línea.
  const alto = Math.max(1, arriba.carriles) * CARRIL + 16
  const altoAbajo = 34 + Math.max(1, abajo.carriles) * CARRIL
  const lugarDe = new Map([...arriba.ubicadas, ...abajo.ubicadas].map((u) => [u.id, u]))
  // Con muchos pagos, los que no entran cerca de su día quedan a la derecha de todo:
  // el gráfico se estira y scrollea él solo, nunca la página (Lau, 16/11).
  const anchoGrafico = Math.max(ancho, ...[...arriba.ubicadas, ...abajo.ubicadas].map((u) => u.xb + ANCHO_ETIQUETA / 2 + 16))
  const vacio = l.futuros.length === 0 && l.vencidos.length === 0
  // Lo vencido no es todo pérdida: lo que no se pagó y lo que no se cobró van separados.
  const sinPagar = l.vencidos.filter((p) => !p.cobro).reduce((t, p) => t + p.monto, 0)
  const sinCobrar = l.vencidos.filter((p) => p.cobro).reduce((t, p) => t + p.monto, 0)
  // Uno solo abre «¿Lo pagaste?»; varios del mismo día, la Agenda en ese mes.
  const ir = useIr()
  const abrir = (p: PuntoPlata & { grupo?: PuntoPlata[] }) => (p.grupo ? navigate(`/agenda?mes=${(p.fecha ?? '').slice(0, 7)}`) : ir(`/agenda?mov=${p.id}`))

  return (
    <section className={TARJETA} aria-labelledby="la-plata">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h2 id="la-plata" className={cn(T.titulo)}>
            La plata de los próximos 30 días
          </h2>
          <p className={T.bajada}>Arriba lo que entra, abajo lo que sale. El tamaño es el monto; pasá el mouse para ver cada uno.</p>
        </div>
        <BotonChico type="button" onClick={() => navigate('/agenda')}>
          Ver en Agenda
        </BotonChico>
      </div>

      <div className="mt-5 flex flex-wrap items-end gap-x-10 gap-y-3">
        <Cifra nombre="Entra" valor={plataCorta(l.entra)} clase="text-estado-bien-texto" />
        <Cifra nombre="Sale" valor={plataCorta(-l.sale)} clase="text-estado-problema-texto" />
        <Cifra nombre="Queda" valor={plataCorta(l.queda, true)} clase={l.queda >= 0 ? 'text-texto' : 'text-estado-problema-texto'} />
        {sinPagar > 0 && <span className="mb-1.5 inline-flex items-center gap-2 text-[14.5px] font-bold text-estado-problema-texto"><span className="size-2 rounded-full bg-estado-problema" />{plataCorta(sinPagar)} vencido sin pagar</span>}
        {sinCobrar > 0 && <span className="mb-1.5 inline-flex items-center gap-2 text-[14.5px] font-bold text-estado-bien-texto"><span className="size-2 rounded-full bg-estado-bien" />{plataCorta(sinCobrar)} vencido sin cobrar</span>}
      </div>

      {vacio ? (
        <p className="mt-6 rounded-[14px] bg-superficie-hundida/60 px-5 py-4 text-[15px] text-texto-suave">Nada por cobrar ni por pagar en los próximos 30 días.</p>
      ) : (
        <Tooltip.Provider delay={150} closeDelay={60}>
          <div ref={medir} className="mt-6 overflow-x-auto overflow-y-hidden">
          <div className="relative" style={{ height: alto + altoAbajo, width: anchoGrafico }}>
            {/* Lo vencido: una lista de botones (cada uno abre «¿Lo pagaste?»), de lo más grande a lo más chico. */}
            <div className="absolute inset-y-0 left-0 flex flex-col gap-1.5 rounded-[12px] bg-superficie-hundida/70 px-2.5 py-3" style={{ width: VENCIDO - 12 }}>
              <p className="px-1.5 text-[14px] font-bold text-texto">Vencido</p>
              {l.vencidos.length === 0 ? (
                <p className="px-1.5 text-[13px] text-texto-suave">Nada</p>
              ) : (
                <ul className="flex flex-col gap-1.5">
                  {[...l.vencidos]
                    .sort((x, y) => y.monto - x.monto)
                    .slice(0, 4)
                    .map((p) => (
                      <li key={p.id}>
                        <ConDetalle p={p} hoy={hoy}>
                          <button type="button" onClick={() => abrir(p)} className="group flex w-full items-center gap-2 rounded-[10px] border border-borde bg-superficie px-2.5 py-2 text-left transition-colors hover:border-principal" aria-label={`${p.cobro ? 'Cobro' : 'Pago'} vencido de ${plataCorta(p.monto)}: ${p.descripcion}`}>
                            <span className="min-w-0 flex-1">
                              <span className={cn('t-cifra-chica block font-bold', p.cobro ? 'text-estado-bien-texto' : 'text-estado-problema-texto')}>
                                {p.cobro ? '+' : '−'}
                                {plataCorta(p.monto)}
                              </span>
                              <span className="block truncate text-[12.5px] text-texto-suave">{p.descripcion}</span>
                            </span>
                            <span className="shrink-0 text-texto-suave transition-colors group-hover:text-principal">
                              <Icono nombre="Siguiente" tamano={16} />
                            </span>
                          </button>
                        </ConDetalle>
                      </li>
                    ))}
                  {l.vencidos.length > 4 && (
                    <li>
                      <BotonChico type="button" onClick={() => navigate('/agenda?revisar=1')} className="mt-1 min-h-8 self-start px-3 py-1 text-[13.5px]">
                        Ver los {l.vencidos.length}
                      </BotonChico>
                    </li>
                  )}
                </ul>
              )}
            </div>
            {/* El eje: hoy → 30 días, con las fechas pegadas abajo (los pagos van más abajo, nunca encima). */}
            <div className="absolute right-0 h-[2px] bg-borde" style={{ left: VENCIDO, top: alto }} />
            {[0, 7, 14, 21, 30].map((d) => (
              <span key={d} className="absolute -translate-x-1/2 text-[13.5px] font-semibold whitespace-nowrap text-texto-suave" style={{ left: xDe(d), top: alto + 8 }}>
                {d === 0 ? 'Hoy' : fechaDe(d)}
              </span>
            ))}
            {futuros.map((p) => {
              const u = lugarDe.get(p.id)!
              return <Burbuja key={p.id} p={p} hoy={hoy} tam={tam(p.monto)} x={u.x} xb={u.xb} eje={alto} carril={u.carril} onClick={() => abrir(p)} />
            })}
          </div>
          </div>
        </Tooltip.Provider>
      )}
    </section>
  )
}

function Cifra({ nombre, valor, clase }: { nombre: string; valor: string; clase: string }) {
  return (
    <div>
      <p className="text-[14px] font-semibold text-texto-suave">{nombre}</p>
      <p className={cn('t-numero', clase)}>{valor}</p>
    </div>
  )
}

/** La tarjeta al pasar el mouse, como en el calendario de la Agenda. */
function ConDetalle({ p, hoy, children }: { p: PuntoPlata; hoy: Date; children: React.ReactElement }) {
  const dias = p.dia
  const estado = dias < 0 ? `Venció hace ${-dias === 1 ? 'un día' : `${-dias} días`}` : dias === 0 ? 'Vence hoy' : dias === 1 ? 'Vence mañana' : `En ${dias} días`
  const fecha = p.fecha ? new Date(`${p.fecha}T12:00:00`).toLocaleDateString('es-AR', { weekday: 'long', day: 'numeric', month: 'long' }) : null
  void hoy
  return (
    <Tooltip.Root>
      <Tooltip.Trigger render={children} />
      <Tooltip.Portal>
        <Tooltip.Positioner side="top" sideOffset={10} collisionPadding={16} className="z-40">
          <Tooltip.Popup className="w-[270px] popup-suave rounded-[20px] border border-borde bg-superficie p-4 shadow-[0_18px_40px_-12px_rgba(19,27,22,0.35)]">
            <span className={cn('inline-block rounded-full px-2.5 py-0.5 text-[12.5px] font-bold', dias < 0 ? 'bg-estado-problema text-superficie' : p.cobro ? 'bg-estado-bien-suave text-estado-bien-texto' : 'bg-estado-problema-suave text-estado-problema-texto')}>
              {estado}
              {dias < 0 ? (p.cobro ? ', sin cobrar' : ', sin pagar') : ''}
            </span>
            <p className="mt-2 text-[16px] leading-snug font-bold text-texto">
              {p.cobro ? 'Cobrás' : 'Pagás'}: {p.descripcion}
            </p>
            <p className={cn('t-numero mt-1', p.cobro ? 'text-estado-bien-texto' : 'text-estado-problema-texto')}>
              {p.cobro ? '+' : '−'}
              {`$${Math.round(p.monto).toLocaleString('es-AR')}`}
            </p>
            {fecha && <p className="mt-2 border-t border-borde pt-2 text-[14px] text-texto-suave">{fecha.charAt(0).toUpperCase() + fecha.slice(1)}</p>}
            <p className="mt-2 text-[13px] font-bold text-principal">{p.cobro ? 'Tocá si ya lo cobraste' : 'Tocá si ya lo pagaste'}</p>
          </Tooltip.Popup>
        </Tooltip.Positioner>
      </Tooltip.Portal>
    </Tooltip.Root>
  )
}

/**
 * Un cobro o un pago en la línea: la burbuja (tamaño = monto), su monto y su
 * nombre, en su carril (`enCarriles`): así nunca se pisan. Al pasar el mouse,
 * su detalle; al tocarla, «¿Lo pagaste?».
 */
function Burbuja({ p, hoy, tam, x, xb, eje, carril, onClick }: { p: PuntoPlata; hoy: Date; tam: number; x: number; xb: number; eje: number; carril: number; onClick: () => void }) {
  const arriba = p.cobro
  // Distancia del centro de la burbuja a la línea: el carril y, abajo, la fila de fechas.
  const desde = arriba ? 14 + carril * CARRIL : 34 + carril * CARRIL
  const centro = arriba ? eje - desde - CARRIL / 2 + 10 : eje + desde + CARRIL / 2 - 10
  const etiqueta = (
    <span className="flex flex-col items-center rounded-[8px] bg-superficie/90 px-1.5">
      <span className={cn('t-cifra-chica font-bold whitespace-nowrap', p.cobro ? 'text-estado-bien-texto' : 'text-estado-problema-texto')}>
        {p.cobro ? '+' : '−'}
        {plataCorta(p.monto)}
      </span>
      <span className="max-w-[118px] truncate text-[12.5px] text-texto-suave">{p.descripcion}</span>
    </span>
  )
  return (
    <>
      {/* El tallo, de la línea a la burbuja: queda debajo de todo. */}
      {/* El tallo: del día en la línea a la burbuja. Abajo arranca después de la fila de fechas (no las
          cruza); si la burbuja quedó corrida porque el día estaba ocupado, se dobla hasta ella. */}
      <svg aria-hidden className="pointer-events-none absolute inset-0 size-full overflow-visible">
        <polyline
          points={arriba ? `${x},${eje} ${x},${eje - 6} ${xb},${eje - 14} ${xb},${centro}` : `${x},${eje + 30} ${xb},${eje + 38} ${xb},${centro}`}
          fill="none"
          stroke="var(--borde)"
          strokeWidth={2}
        />
      </svg>
      <span aria-hidden className={cn('absolute size-2 -translate-x-1/2 -translate-y-1/2 rounded-full', p.cobro ? 'bg-estado-bien' : 'bg-estado-problema')} style={{ left: x, top: eje + 1 }} />
      <ConDetalle p={p} hoy={hoy}>
        <button
          type="button"
          onClick={onClick}
          aria-label={`${p.cobro ? 'Cobro' : 'Pago'} de ${plataCorta(p.monto)}: ${p.descripcion}`}
          className="group absolute z-10 flex w-[124px] flex-col items-center gap-1"
          style={{ left: xb - 62, top: arriba ? centro - tam / 2 - 38 : centro - tam / 2, flexDirection: arriba ? 'column' : 'column-reverse' }}
        >
          {etiqueta}
          <span className={cn('rounded-full shadow-sm ring-2 ring-superficie transition-transform group-hover:scale-110', p.cobro ? 'bg-[color-mix(in_srgb,var(--estado-bien)_85%,var(--superficie))]' : 'bg-[color-mix(in_srgb,var(--estado-problema)_80%,var(--superficie))]')} style={{ width: tam, height: tam }} />
        </button>
      </ConDetalle>
    </>
  )
}

// ===== Clima =====

const DIA_CORTO = ['Dom', 'Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb']

function Clima({ lugar: actual }: { lugar: OpcionClima | null }) {
  const navigate = useNavigate()
  const clima = useClima(actual?.ubicacion ?? null)
  const pronostico = usePronostico(actual?.ubicacion ?? null)
  const lluvia = useLluviaDelMes(actual?.ubicacion ?? null)
  if (!actual) {
    return (
      <section className="flex h-full flex-col items-start justify-center gap-3 p-6">
        <h2 className={cn(T.titulo)}>El clima de tu campo</h2>
        <p className="text-[15px] text-texto-suave">Con el campo en el mapa, acá ves el pronóstico y la lluvia del último mes.</p>
        <BotonChico type="button" icono="Campos" onClick={() => navigate('/campos')}>
          Ver mis campos
        </BotonChico>
      </section>
    )
  }
  const dias = (pronostico.data ?? []).slice(1, 6)
  const escena = clima.data ? escenaDelClima(clima.data.code, clima.data.viento, clima.data.dia) : { cielo: 'sol' as const, ventoso: false }
  const ahora = new Date().getHours()
  // Todavía no llegó (INI-04): esqueletos en el lugar de cada dato; «—» sólo si el clima no respondió.
  const cargando = !clima.data && !clima.isError
  return (
    <section id="clima" aria-label={`El clima en ${actual.nombre}`} className="flex h-full scroll-mt-6 flex-col">
      {/* El día de hoy se ve en la escena: cambia con el cielo, la lluvia y el viento. */}
      <EscenaClima cielo={escena.cielo} ventoso={escena.ventoso}>
        <p className="text-[15px] font-semibold">{actual.nombre}</p>
        {cargando ? (
          <span aria-busy className="mt-2 flex flex-col gap-2.5">
            <span className="sr-only">Cargando el clima</span>
            <span aria-hidden className="block h-[46px] w-24 animate-pulse rounded-[10px] bg-white/35" />
            <span aria-hidden className="block h-4 w-32 animate-pulse rounded-[8px] bg-white/30" />
          </span>
        ) : (
          <p className="cifra mt-1 text-[52px] leading-none font-semibold">{clima.data ? `${clima.data.temp}°` : '—'}</p>
        )}
        {clima.isError && !clima.data && <p className="mt-2 text-[15px] font-semibold">El clima no respondió</p>}
        {clima.data && (
          <p className="mt-2 text-[15px] font-semibold">
            {clima.data.descripcion}
            {escena.ventoso ? ` · viento ${clima.data.viento} km/h` : ''}
          </p>
        )}
        {clima.data && (
          <p className="t-cifra-chica opacity-90">
            {ahora < 18 ? 'Hoy' : 'Hoy hasta la noche'} {clima.data.max}° / {clima.data.min}°
          </p>
        )}
      </EscenaClima>

      {/* Los próximos 5 días, en una franja */}
      <ul className="grid grid-cols-5 px-4 py-5" aria-busy={!pronostico.data && !pronostico.isError ? true : undefined}>
        {!pronostico.data && !pronostico.isError
          ? [0, 1, 2, 3, 4].map((i) => (
              <li key={i} className="flex flex-col items-center gap-2" aria-hidden>
                <Hueso className="h-5 w-9" />
                <Hueso className="size-8 rounded-full" />
                <Hueso className="h-5 w-8" />
                <Hueso className="h-4 w-7" />
                <span className="h-5" />
              </li>
            ))
          : dias.map((d) => <DiaCorto key={d.fecha} d={d} />)}
      </ul>

      <LluviaDelCampo mm={lluvia.data} error={lluvia.isError} />
    </section>
  )
}

/** Lo que llovió en el último mes, según el pronóstico (no se carga a mano). */
function LluviaDelCampo({ mm, error }: { mm: number | undefined; error: boolean }) {
  return (
    <div className="mt-auto flex items-center gap-3 border-t border-borde px-6 py-4">
      <span className="text-[#2779c4]">
        <Icono nombre="Lluvia" />
      </span>
      <p className="text-[14px] text-texto-suave">
        {mm === undefined ? (
          error ? (
            'La lluvia del mes no llegó: el clima no respondió.'
          ) : (
            <span aria-busy className="flex flex-col gap-1.5">
              <span className="sr-only">Cargando la lluvia</span>
              <Hueso className="h-[18px] w-28" />
              <Hueso className="h-3 w-44" />
            </span>
          )
        ) : (
          <>
            <b className={cn(T.numeroChico, 'text-texto')}>≈ {mm} mm</b> en 30 días
            <span className="block text-[13px]">Según el pronóstico para tu campo</span>
          </>
        )}
      </p>
    </div>
  )
}

/** Un día de la franja: el nombre, el ícono, la máxima y la mínima; la lluvia sólo si es probable. */
function DiaCorto({ d }: { d: DiaPronostico }) {
  const f = new Date(`${d.fecha}T12:00:00`)
  return (
    <li className="flex flex-col items-center gap-2">
      <span className={cn(T.texto, 'font-semibold text-texto-suave')}>{DIA_CORTO[f.getDay()]}</span>
      <IconoDia d={d} />
      <span className={cn(T.numeroChico, 'text-texto')}>{d.max}°</span>
      <span className="t-cifra text-texto-suave">{d.min}°</span>
      <span className="t-cifra-chica h-5 font-bold text-texto-suave">{d.lluviaProb >= 40 ? `${d.lluviaProb} %` : ''}</span>
    </li>
  )
}

/** El ícono del día con su color: sol trigo, nube gris, lluvia celeste, tormenta violeta, helada azul. */
export function IconoDia({ d }: { d: DiaPronostico }) {
  const c = d.code
  const tono =
    c >= 95
      ? 'text-[#6a4c9c]'
      : (c >= 51 && c <= 67) || (c >= 80 && c <= 82)
        ? 'text-[#2779c4]'
        : (c >= 71 && c <= 77) || c === 85 || c === 86 || d.helada
          ? 'text-[#4a90c8]'
          : c <= 1
            ? 'text-[#d39b1c]'
            : 'text-texto-suave'
  return (
    <span className={cn('grid size-8 shrink-0 place-items-center', tono)} title={d.descripcion}>
      <WmoIcon code={c} className="size-[28px]" />
    </span>
  )
}

// ===== Estructura del rodeo =====

const HEMBRA = 'bg-principal'
const MACHO = 'bg-[#7c8b69]'

function EstructuraDelRodeo({ cats, total, campo }: { cats: CategoriaConteo[]; total: number; campo: string | null }) {
  const navigate = useNavigate()
  const n = (c: CategoriaConteo['categoria']) => cats.find((x) => x.categoria === c)?.cabezas ?? 0
  const filas = [
    { etapa: 'Adultos', h: ['Vacas', n('vaca')], m: ['Toros', n('toro')] },
    { etapa: 'Recría', h: ['Vaquillonas', n('vaquillona')], m: ['Novillos', n('novillo')] },
    { etapa: 'Cría', h: ['Terneras', n('ternera')], m: ['Terneros', n('ternero')] },
  ] as const
  const hembras = filas.reduce((s, f) => s + f.h[1], 0)
  const machos = filas.reduce((s, f) => s + f.m[1], 0)
  // El rodeo es la hacienda vacuna; los caballos y ovejas se nombran aparte y la
  // línea cierra con el total de la tarjeta Hacienda (INI-01).
  const totales = totalesDelRodeo(cats)
  const otras = lineaDeOtrasEspecies(totales)
  const max = Math.max(1, ...filas.flatMap((f) => [f.h[1], f.m[1]]))
  const vacas = n('vaca')
  const vientres = vacas + n('vaquillona')
  const bovinos = Math.max(1, hembras + machos)
  const toroVaca = n('toro') > 0 ? Math.round(vacas / n('toro')) : null
  const enRango = toroVaca !== null && toroVaca >= 20 && toroVaca <= 30
  const destete = vacas > 0 ? Math.round(((n('ternero') + n('ternera')) / vacas) * 100) : null

  return (
    <section className="flex h-full flex-col px-6 py-5" aria-labelledby="estructura">
      <div className="flex items-center justify-between gap-4">
        <div>
          <h2 id="estructura" className={cn(T.titulo)}>
            Estructura del rodeo
          </h2>
          <p className={T.bajada}>Hembras y machos por edad, y cómo viene la cría.</p>
        </div>
        <BotonChico type="button" onClick={() => navigate('/hacienda')}>
          Ver hacienda
        </BotonChico>
      </div>
      {total === 0 ? (
        <div className="flex flex-1 flex-col items-center justify-center gap-3 py-8 text-center">
          <span className="grid size-14 place-items-center rounded-full bg-superficie-hundida text-texto-suave">
            <Icono nombre="Vaca" />
          </span>
          <p className="t-tarjeta text-texto">{campo ? `${campo} no tiene hacienda` : 'Todavía no hay hacienda'}</p>
          <p className="max-w-[340px] text-[14px] text-texto-suave">Cuando entren animales, acá ves cuántas vacas, toros y terneros hay, y cómo viene la cría.</p>
        </div>
      ) : (
        // Se reparte en todo el alto del panel (el clima de al lado manda la altura).
        <div className="flex flex-1 flex-col justify-evenly gap-6 pt-4">
          {/* La leyenda: el total y de qué color es cada lado. */}
          <p className="flex items-center justify-center gap-6 text-[15px] text-texto-suave">
            <span className="flex items-center gap-2">
              <span className={cn('size-3.5 rounded-[4px]', HEMBRA)} /> {hembras} hembras
            </span>
            <span className="t-numero text-texto">{rotuloDeLaPiramide(totales)}</span>
            <span className="flex items-center gap-2">
              <span className={cn('size-3.5 rounded-[4px]', MACHO)} /> {machos} machos
            </span>
          </p>
          {otras && <p className="-mt-3 text-center text-[13.5px] text-texto-suave">{otras}</p>}
          {/* Espejo: nombres afuera, números adentro junto a la barra, la etapa al medio. */}
          <div className="flex flex-col gap-4">
            {filas.map((f) => (
              <div key={f.etapa} className="grid grid-cols-[minmax(0,1fr)_96px_minmax(0,1fr)] items-center">
                <div className="flex items-center gap-3">
                  <span className="w-[108px] shrink-0 text-[16px] text-texto">{f.h[0]}</span>
                  <div className="flex h-10 flex-1 items-center justify-end gap-2.5">
                    <span className={cn('t-cifra font-bold', f.h[1] ? 'text-texto' : 'text-texto-suave/50')}>{f.h[1]}</span>
                    <div
                      className={cn('h-full rounded-l-[10px]', f.h[1] ? HEMBRA : 'bg-superficie-hundida')}
                      style={{ width: f.h[1] ? `${(f.h[1] / max) * 82}%` : 6 }}
                    />
                  </div>
                </div>
                <span className="text-center text-[13.5px] font-semibold text-texto-suave">{f.etapa}</span>
                <div className="flex items-center gap-3">
                  <div className="flex h-10 flex-1 items-center gap-2.5">
                    <div
                      className={cn('h-full rounded-r-[10px]', f.m[1] ? MACHO : 'bg-superficie-hundida')}
                      style={{ width: f.m[1] ? `${(f.m[1] / max) * 82}%` : 6 }}
                    />
                    <span className={cn('t-cifra font-bold', f.m[1] ? 'text-texto' : 'text-texto-suave/50')}>{f.m[1]}</span>
                  </div>
                  <span className="w-[108px] shrink-0 text-right text-[16px] text-texto">{f.m[0]}</span>
                </div>
              </div>
            ))}
          </div>
          <div className="grid grid-cols-3 border-t border-borde pt-5 text-center">
            <Indicador nombre="Vientres" valor={String(vientres)} nota={`${Math.round((vientres / bovinos) * 100)} % del rodeo`} />
            <Indicador
              nombre="Toro y vaca"
              valor={toroVaca === null ? '—' : `1 : ${toroVaca}`}
              nota={toroVaca === null ? 'Sin toros' : enRango ? 'En rango' : toroVaca > 30 ? 'Faltan toros' : 'Sobran toros'}
              alerta={toroVaca === null || !enRango}
            />
            <Indicador nombre="Destete" valor={destete === null ? '—' : `${destete} %`} nota="terneros por vaca" />
          </div>
        </div>
      )}
    </section>
  )
}

/** Un número del rodeo con su aclaración. El color sólo cuando algo está fuera de rango. */
function Indicador({ nombre, valor, nota, alerta = false }: { nombre: string; valor: string; nota: string; alerta?: boolean }) {
  return (
    <div className="flex flex-col items-center gap-1">
      <p className="text-[14px] font-semibold text-texto-suave">{nombre}</p>
      <p className="t-numero text-texto">{valor}</p>
      <p className={cn('text-[14px]', alerta ? 'font-semibold text-estado-atencion-texto' : 'text-texto-suave')}>{nota}</p>
    </div>
  )
}

