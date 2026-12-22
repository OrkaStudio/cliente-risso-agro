import { useEffect, useMemo, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useQueryClient } from '@tanstack/react-query'
import { toast } from 'sonner'
import { Aviso } from '@/components/tropero/aviso'
import { AvisoCorto } from './aviso-corto'
import { haCorta } from './hectareas'
import { Boton, BotonChico, BotonPrincipal, SUAVE } from '@/components/tropero/boton'
import { textoDelMotivo } from '@/components/tropero/use-accion'
import { CampoTexto } from '@/components/tropero/campo-texto'
import { Icono } from '@/components/tropero/icono'
import { Segmentos } from '@/components/tropero/segmentos'
import { crearPotrero, eliminarCampo, eliminarPotrero, type CampoConPotreros } from '@/features/campos/api'
import { elegirCampo } from '@/features/campos/campo-elegido'
import { colorDeCampo } from '@/features/campos/use-campo-mapa'
import { parcelaEnPunto, parcelaPorPartida, type ParcelaCatastro } from '@/features/lotes/catastro'
import { enBuenosAires, unirPartidas, type Partida as PartidaCatastro } from '@/features/mapa/partidas'
import { asignarDibujo, campoDeUnSoloPotrero, parteDeUnSoloPotrero, corregirHectareasCampo, corregirHectareasPotrero, guardarBorde, terminarMapa } from '@/features/mapa/api'
import { cambioDePotrero, paraCortar, pegarAlAlambrado, estirarHastaElBorde } from '@/features/mapa/estirar'
import { MapaTutorial, type Guia, type MapaTutorialApi, type ModoMapa } from '@/features/mapa/mapa-tutorial'
import { Buscador, Comparacion, ComoSeDibuja, Partida, Totales } from '@/features/mapa/piezas'
import { abrirSoporte } from '@/features/mapa/soporte'
import {
  candidatos,
  compararBorde,
  cuantoSeAleja,
  dibujadoEn,
  lejosDelAlta,
  esquinaDe,
  estadoDe,
  fueraDelBorde,
  haRedondo,
  recortarAlBorde,
  franjasNuevas,
  hectareasDelBorde,
  partesDe,
  unirAParte,
  adentroDe,
  sinParte,
  haTexto,
  hectareasDe,
  pisaA,
  preseleccion,
  totalesDelMapa,
  type CampoMapa,
  type LatLng,
} from '@/features/mapa/reglas'
import { puntoAdentro } from '@/features/mapa/punto-adentro'
import { useIsMobile } from '@/lib/use-is-mobile'
import { cn } from '@/lib/utils'
import { Acompanante, type Objetivo } from './acompanante'
import { dudasDe } from './dudas'
import { useMarcarVista, usePendiente } from '@/features/guia/guia-store'
import { adentro, dividir, numeroSiguiente } from './dividir'

// El mapa del campo, adentro de Campos: ubicarlo (encontrarlo en el satélite y
// marcar el borde, con el catastro, la boleta o a mano), dibujar sus potreros y
// después corregirlos o dividirlos (Figma 39, «Dibujar en el celular»). Es el
// tutorial de la página 35 sin salir de la web: la barra, el encabezado y los
// campos quedan; cambia el mapa y la tarjeta. Mientras se arma, el asistente
// acompaña cada paso (acompanante.tsx).

type PotreroM = CampoMapa['potreros'][number]
type Uso = 'hacienda' | 'sembrado' | 'vacio'

/**
 * El borde marcado, para confirmar. `borde`: la parte principal (la que se ajusta);
 * `otras`: las partes separadas del mismo campo; `partidas`: de qué partidas salió, para
 * guardarlas (07/12); `nuevas`: cuántas de las últimas `otras` se dibujaron a mano recién
 * (10/12), las que se pueden sacar aunque el resto venga del catastro.
 * `corrigiendo`: el campo ya tenía borde y se lo está ajustando.
 */
type PasoBordeListo = {
  e: 'borde-listo'
  borde: LatLng[]
  otras: LatLng[][]
  partidas?: { partida: string; ha: number }[]
  nuevas?: number
  ajustando: boolean
  altaCorregida?: boolean
  corrigiendo?: boolean
}

type Paso =
  // ===== El borde =====
  | { e: 'bienvenida' }
  | { e: 'encontrar'; buscando: boolean }
  /** `fallos`: cuántas veces no encontró su campo; a la segunda se ofrece marcarlo a mano. */
  /** `sumando`: las partidas que ya eligió; lo que toque se suma (o se saca, si ya estaba). */
  | { e: 'tocar'; buscando: boolean; aviso?: string; fallos?: number; sumando?: PartidaCatastro[] }
  | { e: 'pregunta' }
  /**
   * Lo que trajo el catastro, para confirmar: de dónde vino y sus partidas. Un campo puede
   * tener varias (Grancar, 07/12): el borde es el que forman juntas (partidas.ts).
   */
  | { e: 'parcela'; partidas: PartidaCatastro[]; origen: 'tocar' | 'partida'; fallos?: number }
  | { e: 'boleta'; sumando?: PartidaCatastro[] }
  | { e: 'marcar' }
  | PasoBordeListo
  /**
   * Dibujar a mano otra parte separada del mismo campo, en cualquier provincia (La Cubana,
   * Misiones, 10/12). `vuelta`: el borde al que se le suma; al cerrar el dibujo se vuelve ahí.
   */
  | { e: 'otra-parte'; vuelta: PasoBordeListo; aviso?: string; adentro?: { id: string; nombre: string } | null }
  | { e: 'sin-potreros' }
  /** Una parte sumada después, sin potreros: el campo no está terminado hasta tenerlos (Lau, 10/12). */
  | { e: 'parte-sin-potreros'; parte: LatLng[] }
  // ===== Los potreros =====
  | { e: 'inicio' }
  | { e: 'potrero'; id: string }
  /** `id`: el elegido de la lista; null: se dibuja y después se dice cuál es. */
  /** `parte`: se dibuja adentro de esa parte del campo (la que se sumó sin potreros). */
  | { e: 'dibujar'; id: string | null; aviso?: string; parte?: LatLng[]; afuera?: boolean }
  | { e: 'cual'; dibujo: LatLng[]; tomados?: Tomado[] }
  | { e: 'confirmar'; id: string; dibujo: LatLng[] }
  | { e: 'nuevo'; dibujo: LatLng[]; tomados?: Tomado[] }
  /** Lo recién guardado: uno, o las dos partes de una división. */
  | { e: 'listo'; id: string; nombre: string; piezas: { id: string; nombre: string; poligono: LatLng[] }[] }
  | { e: 'borde'; id: string; pts: LatLng[] | null; aviso?: string }
  | { e: 'dividir'; id: string; puntos: number; aviso?: string }
  | { e: 'revisar'; id: string; piezas: [LatLng[], LatLng[]]; queda: 0 | 1 }
  // ===== El campo, listo =====
  | { e: 'cierre' }

/** La misma parte, aunque venga de otra lectura de la base (los puntos, no el objeto). */
const mismaParte = (a: LatLng[], b: LatLng[]) => a.length === b.length && a.every((p, i) => p[0] === b[i]![0] && p[1] === b[i]![1])

/** Qué se hace con una franja nueva del borde: sumarla a un potrero, hacer uno nuevo o dejarla. */
type Destino = { a: 'estirar' } | { a: 'nuevo' } | { a: 'dejar' }

const ESTADO: Record<Uso, 'ganadero' | 'cultivo' | 'descanso'> = { hacienda: 'ganadero', sembrado: 'cultivo', vacio: 'descanso' }
const ordenar = (ps: PotreroM[]) => [...ps].sort((a, b) => a.nombre.localeCompare(b.nombre, 'es', { numeric: true }))

/**
 * Lo que se eligió en «Corregir el campo» (Lau, 14/12: todo desde ese panel). El editor
 * arranca en esa acción y, al terminar, vuelve al panel en vez de mostrar el menú de antes.
 */
/** Lo que un potrero nuevo le saca a uno que ya estaba: con cuántas hectáreas y cómo queda. */
type Tomado = { id: string; nombre: string; ha: number; queda: LatLng[]; sueltos?: LatLng[][] }

export type EntradaEditor =
  | { e: 'dibujar' }
  | { e: 'borde-campo' }
  | { e: 'otra-parte' }
  | { e: 'borde-potrero'; id: string }
  | { e: 'dividir'; id: string }
  | { e: 'redibujar'; id: string }

function pasoDeAccion(mapa: CampoMapa, a: EntradaEditor): Paso | null {
  const borde = mapa.contorno
  switch (a.e) {
    case 'dibujar':
      return { e: 'dibujar', id: null }
    case 'borde-campo':
      return borde ? { e: 'borde-listo', borde, otras: mapa.otrasPartes ?? [], ajustando: true, altaCorregida: true, corrigiendo: true } : null
    case 'otra-parte':
      return borde ? { e: 'otra-parte', vuelta: { e: 'borde-listo', borde, otras: mapa.otrasPartes ?? [], ajustando: false, altaCorregida: true, corrigiendo: true } } : null
    case 'borde-potrero':
      return { e: 'borde', id: a.id, pts: null }
    case 'dividir':
      return { e: 'dividir', id: a.id, puntos: 0 }
    case 'redibujar':
      return { e: 'dibujar', id: a.id }
  }
}

function pasoDeEntrada(mapa: CampoMapa): Paso {
  const est = estadoDe(mapa)
  if (est.tipo === 'sin-borde') return { e: 'bienvenida' }
  if (est.tipo === 'sin-potreros') return { e: 'sin-potreros' }
  if (est.tipo === 'parte-sin-potreros') return { e: 'parte-sin-potreros', parte: partesDe(mapa)[est.parte]! }
  return { e: 'inicio' }
}

export default function EditorCampo({
  campo,
  mapa,
  campos,
  empresaId,
  pendiente: pendienteAlEntrar,
  nota,
  onEmpezo,
  onSalir,
  onSeguirCon,
  entrada,
  onVolver,
}: {
  campo: CampoConPotreros
  mapa: CampoMapa
  /** Todos los campos de la empresa: para seguir con el que falta. */
  campos: CampoMapa[]
  empresaId: string
  /** El dueño todavía no terminó el mapa: el resto de la app espera. */
  pendiente: boolean
  /** Llegó desde una sección cerrada: «La Hacienda se abre cuando…». */
  nota?: string
  /** Antes del primer guardado: Campos se queda en el editor aunque el mapa quede completo. */
  onEmpezo: () => void
  /** null si todavía falta algo (no se puede volver al campo). */
  onSalir: (() => void) | null
  onSeguirCon: (campoId: string) => void
  /** Vino de «Corregir el campo» con una acción elegida. */
  entrada?: EntradaEditor | null
  /** Terminó (o canceló) esa acción: vuelve al panel. */
  onVolver?: () => void
}) {
  const qc = useQueryClient()
  const navigate = useNavigate()
  const movil = useIsMobile()
  const api = useRef<MapaTutorialApi>(null)
  const raiz = useRef<HTMLDivElement>(null)
  const hostMapa = useRef<HTMLDivElement>(null)
  const tarjeta = useRef<HTMLElement>(null)
  /** La tarjeta tiene contenido que no se ve: se avisa con «Más abajo». */
  const [masAbajo, setMasAbajo] = useState(false)
  const [paso, setPaso] = useState<Paso>(() => (entrada && estadoDe(mapa).tipo === 'listo' && pasoDeAccion(mapa, entrada)) || pasoDeEntrada(mapa))
  const [puntos, setPuntos] = useState(0)
  const [ocupado, setOcupado] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [verNota, setVerNota] = useState(!!nota)
  /** Ya arrastró el mapa buscando su campo: el asistente pasa a «Ya lo veo». */
  const [movido, setMovido] = useState(false)
  /** Cambia cuando el mapa se mueve: lo que se ubica sobre un punto del mapa se vuelve a medir. */
  const [vuelta, setVuelta] = useState(0)
  /**
   * Dijo «Sí, los dibujo ahora» sin potreros en el alta: no se sabe cuántos son, así que
   * después de cada uno lo primero es dibujar otro (Lau, 07/12: «no me permite dibujar los demás»).
   */
  const [sinAlta, setSinAlta] = useState(false)
  const [tamMapa, setTamMapa] = useState({ w: 0, h: 0 })
  const letra = colorDeCampo(mapa.colorIdx ?? 0).letra

  // Un dibujo que quedó afuera del borde no cuenta: se pide de nuevo y no se muestra en otro lado.
  // Medir contra el borde cruza polígonos (caro): se hace cuando cambian los datos, no en cada
  // render. Dibujando, el mapa re-renderiza seguido y con muchos potreros la página se trababa.
  const vistos = useMemo(() => mapa.potreros.map((p) => (dibujadoEn(p, partesDe(mapa)) ? p : { ...p, poligono: null })), [mapa])
  const faltan = ordenar(vistos.filter((p) => !p.poligono))
  const dibujados = ordenar(vistos.filter((p) => p.poligono))
  // El borde de un potrero, con sus vecinos: lo libre se devuelve (de entrada) y lo tomado se descuenta (Lau, 15/12).
  const [devolver, setDevolver] = useState(true)
  const [sueltosA, setSueltosA] = useState<'otro' | 'sumar'>('otro')
  const de = (id: string) => mapa.potreros.find((p) => p.id === id)
  const fino = (id: string) => campo.potreros.find((p) => p.id === id)
  const esBA = mapa.provincia.includes('Buenos Aires')
  // El catastro de ARBA sirve también para los campos cargados antes de pedir la provincia
  // (Lau, 09/12: en sus campos, sin provincia, no aparecía «Sumar otra partida»).
  const centro = mapa.lat != null && mapa.lon != null ? ([mapa.lat, mapa.lon] as const) : mapa.contorno?.[0] ?? null
  const conCatastro = esBA || (!mapa.provincia && !!centro && enBuenosAires(centro[0], centro[1]))
  const siguienteCampo = useMemo(() => campos.find((c) => c.id !== mapa.id && estadoDe(c).tipo !== 'listo'), [campos, mapa.id])
  const mapaListo = useMemo(() => estadoDe(mapa).tipo === 'listo', [mapa])
  // El asistente acompaña mientras el campo se arma (o falta terminar el mapa); después, sólo la pista.
  // Arrancó trabando la app: sigue siendo el tutorial hasta el cierre, aunque al dibujar
  // el último potrero el bloqueo (que se calcula con los campos) ya se haya levantado.
  const [enTutorial] = useState(pendienteAlEntrar)
  const pendiente = pendienteAlEntrar || enTutorial
  const guiado = pendiente || !mapaListo
  // La primera vez que lo ve, el asistente se presenta en la bienvenida (una vez por persona, no por campo).
  const presentarse = usePendiente('presentacion')
  const marcarVista = useMarcarVista()

  useEffect(() => {
    const el = tarjeta.current
    if (!el) return
    // Sólo mientras no bajó: una vez que scrolleó ya sabe que hay más, y el aviso no tapa lo que quiere tocar.
    // Con margen: se prende con más de 16 px escondidos y se apaga con menos de 4. Con un solo
    // umbral, lo que cambia el aviso al aparecer lo volvía a apagar, sin fin (la página se trababa).
    const medir = () => {
      const sobra = el.scrollHeight - el.clientHeight
      // Con el pie fijo, el guardar ya se ve: no hace falta avisar.
      setMasAbajo((antes) => !el.querySelector('[data-pie-fijo]') && el.scrollTop < 8 && (antes ? sobra > 4 : sobra > 16))
    }
    medir()
    const ro = new ResizeObserver(medir)
    ro.observe(el)
    const mo = new MutationObserver(medir)
    mo.observe(el, { childList: true, subtree: true, characterData: true })
    el.addEventListener('scroll', medir, { passive: true })
    return () => (ro.disconnect(), mo.disconnect(), el.removeEventListener('scroll', medir))
  }, [])

  // Cada paso arranca arriba: si quedaba bajado del paso anterior, lo nuevo empezaba cortado.
  useEffect(() => {
    tarjeta.current?.scrollTo({ top: 0 })
  }, [paso.e])

  useEffect(() => {
    const el = hostMapa.current
    if (!el) return
    const ro = new ResizeObserver(() => setTamMapa({ w: el.clientWidth, h: el.clientHeight }))
    ro.observe(el)
    return () => ro.disconnect()
  }, [])

  // Los pasos del borde se recuerdan para poder volver (Lau, 02/11: «encontré la partida»).
  const atras = useRef<Paso[]>([])
  // Lo que va a tener el potrero nuevo: el borrador se pinta de ese color mientras se elige.
  const [usoNuevo, setUsoNuevo] = useState<'hacienda' | 'sembrado' | 'vacio'>('vacio')
  // El paso de ahora, para que el Deshacer (que corre después) sepa si sigue en «listo».
  const pasoAhora = useRef(paso)
  useEffect(() => {
    pasoAhora.current = paso
  }, [paso])
  const BORDE = ['bienvenida', 'pregunta', 'encontrar', 'tocar', 'parcela', 'boleta', 'marcar']
  function ir(p: Paso) {
    // Desde «Corregir el campo», el menú de antes y la tarjeta del potrero no existen: se vuelve
    // al panel. Sólo con el mapa completo; si quedó algo por dibujar, el editor sigue pidiéndolo.
    if ((p.e === 'inicio' || p.e === 'potrero') && onVolver && mapaListo) return onVolver()
    setVerNota(false)
    setError(null)
    setPuntos(0)
    if (p.e === 'nuevo') setUsoNuevo('vacio')
    if (BORDE.includes(paso.e) && p.e !== paso.e) atras.current.push(paso)
    else if (!BORDE.includes(p.e) && p.e !== 'borde-listo' && p.e !== 'otra-parte') atras.current = []
    setPaso(p)
  }
  function volver() {
    const anterior = atras.current.pop()
    if (!anterior) return
    setVerNota(false)
    setError(null)
    setPuntos(0)
    setPaso(anterior.e === 'tocar' ? { ...anterior, buscando: false, aviso: undefined } : anterior)
  }
  const puedeVolver = atras.current.length > 0 && (BORDE.includes(paso.e) || (paso.e === 'borde-listo' && !paso.corrigiendo))
  /** Todo lo que muestra el campo y sus potreros, de nuevo desde la base. */
  const refrescar = () =>
    Promise.all(
      [['mapa'], ['campos'], ['campo-mapa', campo.id], ['campos-con-potreros'], ['potreros-campo', campo.id], ['potreros'], ['panorama-inicio'], ['potrero-detalle'], ['asistente-checklist']].map((queryKey) =>
        qc.invalidateQueries({ queryKey }),
      ),
    )
  async function correr(fn: () => Promise<void>) {
    setOcupado(true)
    setError(null)
    onEmpezo()
    try {
      await fn()
      await refrescar()
    } catch (e) {
      // El motivo lo dice el botón que guardó (fallo={error}); nunca un texto crudo.
      setError(textoDelMotivo(e))
      throw e
    } finally {
      setOcupado(false)
    }
  }
  /** Corre y se queda en el paso si falla (el error queda en la tarjeta). */
  const intentar = async (fn: () => Promise<void>, despues: () => void) => {
    try {
      await correr(fn)
      despues()
    } catch {
      /* el error queda en pantalla */
    }
  }
  const enfocar = (p: LatLng[] | null | undefined) => p && api.current?.encuadrar(p)

  // Al corregir el borde de un potrero, el mapa se acerca a él: uno chico no se podía agarrar (Lau, 15/12).
  const potreroEnBorde = paso.e === 'borde' ? paso.id : null
  useEffect(() => {
    if (!potreroEnBorde) return
    // Con aire alrededor: se ven los vecinos, que también cambian (un poco más que el potrero).
    const pol = de(potreroEnBorde)?.poligono
    const lat = pol?.map((p) => p[0]) ?? []
    const lng = pol?.map((p) => p[1]) ?? []
    const [cy, cx] = [(Math.min(...lat) + Math.max(...lat)) / 2, (Math.min(...lng) + Math.max(...lng)) / 2]
    const [dy, dx] = [((Math.max(...lat) - Math.min(...lat)) / 2) * 1.6, ((Math.max(...lng) - Math.min(...lng)) / 2) * 1.6]
    // Después de que se fue el panel (300 ms): las dos cosas juntas se veían bruscas (Lau, 15/12).
    const t = setTimeout(() => pol && enfocar([[cy - dy, cx - dx], [cy + dy, cx + dx]]), 320)
    return () => clearTimeout(t)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [potreroEnBorde])

  // Salidas del «primero el mapa» (QA 30/10): sin ellas, un campo sumado por error o un
  // potrero que ya no existe dejaban la app trabada. Sólo sin hacienda: con animales es real.
  const sinHacienda = mapa.potreros.every((p) => p.cabezas === 0)
  function sacarCampo() {
    void intentar(
      async () => {
        await eliminarCampo(mapa.id)
        elegirCampo(null)
        await qc.invalidateQueries()
      },
      () => navigate('/campos', { replace: true }),
    )
  }
  function sacarPotrero(id: string) {
    void intentar(
      async () => {
        await eliminarPotrero(id)
        await qc.invalidateQueries()
      },
      // Era el último que faltaba: el campo quedó listo, al cierre (abre la app si era lo único).
      () => faltan.length === 1 && faltan[0]!.id === id && mapa.contorno && ir({ e: 'cierre' }),
    )
  }

  // ===== Varias partidas =====

  /** Suma la parcela a las que ya eligió; si ya estaba, la saca (la tocó de nuevo). */
  function conPartida(previas: PartidaCatastro[] | undefined, p: ParcelaCatastro): PartidaCatastro[] {
    const xs = previas ?? []
    if (p.partida && xs.some((x) => x.partida === p.partida)) return xs.filter((x) => x.partida !== p.partida)
    return [...xs, { partida: p.partida, ha: p.areaHa, anillo: p.anillo as LatLng[] }]
  }
  /** Las partes que forman: la principal primero. */
  const unido = (ps: PartidaCatastro[]): LatLng[][] => unirPartidas(ps)?.partes ?? []
  /** Para encuadrar: todas las partes juntas. */
  const bordeDe = (ps: PartidaCatastro[]): LatLng[] => unido(ps).flat()
  /** Lo que se guarda de cada partida (las del borde que ya tenía no tienen número). */
  const numeros = (ps: PartidaCatastro[]) => {
    // Si sumó a un borde que ya tenía, sus partidas guardadas siguen siendo del campo.
    const antes = ps.some((x) => !x.partida) ? (mapa.partidas ?? []) : []
    const nuevas = ps.filter((x) => x.partida).map((x) => ({ partida: x.partida, ha: x.ha }))
    return [...antes.filter((a) => !nuevas.some((n) => n.partida === a.partida)), ...nuevas]
  }
  /** Las que se están mostrando en el mapa. */
  const elegidas = paso.e === 'parcela' ? paso.partidas : (paso.e === 'tocar' || paso.e === 'boleta') && paso.sumando?.length ? paso.sumando : null

  // ===== Lo que llega del mapa =====

  function alDibujar(p: LatLng[]) {
    if (paso.e === 'marcar') return ir({ e: 'borde-listo', borde: p, otras: [], partidas: [], ajustando: false })
    if (paso.e === 'otra-parte') {
      const { vuelta } = paso
      const partes = [vuelta.borde, ...vuelta.otras]
      // Entera adentro del campo no suma nada: se avisa y se puede dibujar de nuevo.
      if (fueraDelBorde(p, partes) < 0.05) {
        setPuntos(0)
        // Seguramente quería un potrero (Lau, 15/12): se ofrece eso mismo en vez de sólo decir que no.
        const centro = puntoAdentro(p)
        const en = dibujados.find((d) => d.poligono && adentroDe(centro, d.poligono))
        return setPaso({ ...paso, aviso: 'Eso ya es parte del campo.', adentro: en ? { id: en.id, nombre: en.nombre } : null })
      }
      // Pegada a una parte que ya está (la toca o se pisa): agranda esa parte, no es otra (Lau, 14/12).
      const pegada = partes.findIndex((x) => unirAParte(p, x) != null)
      if (pegada >= 0) {
        const juntas = partes.map((x, i) => (i === pegada ? unirAParte(p, x)! : x))
        enfocar(juntas.flat())
        return ir({ ...vuelta, borde: juntas[0]!, otras: juntas.slice(1), ajustando: false })
      }
      enfocar([...partes, p].flat())
      return ir({ ...vuelta, otras: [...vuelta.otras, p], nuevas: (vuelta.nuevas ?? 0) + 1, ajustando: false })
    }
    if (paso.e !== 'dibujar') return
    // Un dibujo rechazado no termina el paso: se avisa y el mapa ya está listo para el siguiente.
    const rechazar = (aviso: string) => (setPuntos(0), setPaso({ ...paso, aviso }))
    if (paso.parte && fueraDelBorde(p, [paso.parte]) > 0.3) return rechazar('Ese dibujo se sale de la parte nueva. Dibujalo adentro.')
    if (mapa.contorno && fueraDelBorde(p, partesDe(mapa)) > 0.3) {
      // Afuera del campo no hay potrero posible: se ofrece agrandar el campo primero (Lau, 15/12).
      setPuntos(0)
      return setPaso({ ...paso, aviso: 'Ese dibujo se sale del campo.', afuera: !paso.parte })
    }
    // Un potrero nuevo se puede dibujar encima de los que ya están: les saca ese lugar (Lau, 15/12).
    // Si tapa uno entero o lo parte en dos, no: eso es dividir.
    if (!paso.id) {
      const otros = dibujados.filter((x) => x.poligono).map((x) => ({ id: x.id, nombre: x.nombre, poligono: x.poligono! }))
      // Los puntos cerca de un alambrado (del campo o de otro potrero) se pegan a él.
      const anillos = [...partesDe(mapa), ...otros.map((o) => o.poligono)]
      const q = pegarAlAlambrado(p, anillos)
      const corte = paraCortar(q, anillos)
      const { tomados } = cambioDePotrero(corte, corte, otros)
      const tapa = tomados.find((t) => !t.queda && !t.partes)
      if (tapa) {
        const entero = hectareasDe(q) >= hectareasDe(de(tapa.id)?.poligono ?? []) - 0.05
        return rechazar(
          entero
            ? `Así tapa entero al ${tapa.nombre}. Si es ese potrero, corregí su borde.`
            : `Quedó en el medio del ${tapa.nombre}, sin tocar su alambrado. Llevá un lado del dibujo hasta el alambrado.`,
        )
      }
      // Partido en pedazos: el más grande sigue siendo ese potrero; el resto se decide antes de guardar.
      const t = tomados.map((x) => ({ ...x, queda: x.queda ?? x.partes![0]!, sueltos: x.partes?.slice(1) }))
      return ir(faltan.length ? { e: 'cual', dibujo: q, tomados: t } : { e: 'nuevo', dibujo: q, tomados: t })
    }
    const pisado = pisaA(p, dibujados.filter((x) => x.id !== paso.id))
    if (pisado) return rechazar(`Se pisa con el ${pisado.nombre}. Dibujalo al lado.`)
    const pot = de(paso.id)
    if (pot?.hectareas && compararBorde(hectareasDe(p), pot.hectareas) === 'muy-distinto') return ir({ e: 'confirmar', id: paso.id, dibujo: p })
    void guardarDibujo(paso.id, p, !pot?.hectareas)
  }

  /** Cada punto de la línea: cuando cruzó el potrero de lado a lado, se corta. */
  function alMarcarLinea(linea: LatLng[]) {
    if (paso.e !== 'dividir') return
    const pol = de(paso.id)?.poligono
    if (!pol) return
    if (linea.length < 2) return setPaso({ ...paso, puntos: linea.length, aviso: undefined })
    const r = dividir(pol, linea)
    if (r.ok) return ir({ e: 'revisar', id: paso.id, piezas: r.piezas, queda: hectareasDe(r.piezas[0]) >= hectareasDe(r.piezas[1]) ? 0 : 1 })
    if (r.motivo === 'cruza-de-mas') {
      api.current?.reiniciar()
      return setPaso({ ...paso, puntos: 0, aviso: 'La línea entró y salió del potrero más de una vez. Marcala de un lado al otro, sin volver.' })
    }
    setPaso({ ...paso, puntos: linea.length, aviso: undefined })
  }

  async function alTocar(lat: number, lng: number) {
    if (paso.e === 'tocar' || (paso.e === 'parcela' && paso.origen === 'tocar')) {
      const fallos = paso.fallos ?? 0
      // Con una sola parcela, tocar otra la reemplaza (era la del vecino); sumando, la suma o la saca.
      const sumando = paso.e === 'tocar' ? paso.sumando : paso.partidas.length > 1 ? paso.partidas : undefined
      setPaso({ e: 'tocar', buscando: true, fallos, sumando })
      try {
        const p = await parcelaEnPunto(lat, lng)
        if (!p) return setPaso({ e: 'tocar', buscando: false, fallos: fallos + 1, sumando, aviso: 'Ahí no hay una parcela del catastro. Tocá más adentro del campo.' })
        const partidas = conPartida(sumando, p)
        if (partidas.length === 0) return setPaso({ e: 'tocar', buscando: false, fallos })
        enfocar(bordeDe(partidas))
        setPaso({ e: 'parcela', partidas, origen: 'tocar', fallos })
      } catch (e) {
        setPaso({ e: 'tocar', buscando: false, fallos: fallos + 1, sumando, aviso: e instanceof Error ? e.message : 'No pudimos buscar la parcela.' })
      }
      return
    }
    const p = dibujados.find((x) => x.poligono && adentro([lat, lng], x.poligono))
    if (p) ir({ e: 'potrero', id: p.id })
    else if (paso.e === 'potrero') ir({ e: 'inicio' })
  }

  // ===== Guardar =====

  /** `conMedida`: el dibujo manda en las hectáreas (no había alta, o se confirmó que estaba mal). */
  /** Les saca a los vecinos lo que ocupa el potrero nuevo. Devuelve cómo estaban, para deshacer. */
  async function recortarVecinos(tomados: Tomado[]) {
    const antes = tomados.map((t) => ({ id: t.id, poligono: de(t.id)?.poligono ?? [], hectareas: fino(t.id)?.hectareas ?? null }))
    for (const t of tomados) {
      await asignarDibujo(t.id, t.queda)
      await corregirHectareasPotrero(t.id, haRedondo(hectareasDe(t.queda)))
    }
    return antes
  }

  /** Los pedazos sueltos de un potrero partido: otro potrero cada uno, o sumados al dibujo (Lau, 15/12). */
  async function guardarSueltos(tomados: Tomado[], dibujo: LatLng[], nombres: string[]) {
    let unido = dibujo
    const creados: { id: string; nombre: string; poligono: LatLng[] }[] = []
    for (const t of tomados)
      for (const x of t.sueltos ?? []) {
        const junto = sueltosA === 'sumar' ? unirAParte(x, unido) : null
        if (junto) {
          unido = junto
          continue
        }
        const nombre = `${numeroSiguiente(nombres)}${letra}`
        nombres.push(nombre)
        const c = await crearPotrero({ empresaId, campoId: campo.id, nombre, estadoCiclo: fino(t.id)?.estadoCiclo ?? 'descanso', hectareas: haRedondo(hectareasDe(x)) })
        await asignarDibujo(c.id, x)
        creados.push({ id: c.id, nombre: c.nombre, poligono: x })
      }
    return { unido, creados }
  }

  /** El aviso con lo que se les sacó a los vecinos, y Deshacer (que también borra el potrero si era nuevo). */
  function avisarVecinos(nombre: string, tomados: Tomado[], antes: { id: string; poligono: LatLng[]; hectareas: number | null }[], deshacerNuevo?: () => Promise<void>) {
    if (!tomados.length) return
    // Un solo Deshacer a la vez: el de un cambio anterior pisaría lo que se hizo después.
    toast.success(`Listo: el ${nombre} quedó en el mapa`, {
      id: 'deshacer-potreros',
      description: `${tomados.map((t) => `${t.nombre} ${haTexto(haRedondo(hectareasDe(de(t.id)?.poligono ?? [])))} → ${haTexto(haRedondo(hectareasDe(t.queda)))} ha`).join(' · ')}.`,
      action: {
        label: 'Deshacer',
        onClick: () =>
          void (async () => {
            if (deshacerNuevo) await deshacerNuevo()
            for (const t of antes) {
              await asignarDibujo(t.id, t.poligono)
              if (t.hectareas != null) await corregirHectareasPotrero(t.id, t.hectareas)
            }
            await refrescar()
            // Si seguía en «X listos», vuelve al panel: esa tarjeta ya no es cierta (Lau, 15/12).
            if (pasoAhora.current.e === 'listo') ir({ e: 'inicio' })
            toast.success('Listo: los potreros volvieron a como estaban')
          })().catch(() => toast.error('No se pudo deshacer. Corregí los bordes a mano.')),
      },
    })
  }

  function guardarDibujo(id: string, p: LatLng[], conMedida: boolean, tomados: Tomado[] = []) {
    const nombre = de(id)?.nombre ?? ''
    let antes: Awaited<ReturnType<typeof recortarVecinos>> = []
    return intentar(
      async () => {
        antes = await recortarVecinos(tomados)
        const { unido } = await guardarSueltos(tomados, p, mapa.potreros.map((x) => x.nombre))
        await asignarDibujo(id, unido)
        if (conMedida || unido !== p) await corregirHectareasPotrero(id, haRedondo(hectareasDe(unido)))
      },
      () => {
        avisarVecinos(nombre, tomados, antes)
        const piezas = [{ id, nombre, poligono: p }, ...tomados.map((t) => ({ id: t.id, nombre: t.nombre, poligono: t.queda }))]
        ir({ e: 'listo', id, nombre: piezas.length > 1 ? listaY(piezas.map((x) => x.nombre)) : nombre, piezas })
      },
    )
  }

  function guardarNuevo(dibujo: LatLng[], numero: string, uso: Uso, tomados: Tomado[] = []) {
    let creado = { id: '', nombre: '' }
    let antes: Awaited<ReturnType<typeof recortarVecinos>> = []
    let extra: { id: string; nombre: string; poligono: LatLng[] }[] = []
    let final = dibujo
    return intentar(
      async () => {
        const nombre = `${numero}${letra}`
        antes = await recortarVecinos(tomados)
        const { unido, creados } = await guardarSueltos(tomados, dibujo, [...mapa.potreros.map((p) => p.nombre), nombre])
        extra = creados
        final = unido
        creado = await crearPotrero({ empresaId, campoId: campo.id, nombre, estadoCiclo: ESTADO[uso], hectareas: haRedondo(hectareasDe(unido)) })
        await asignarDibujo(creado.id, unido)
      },
      () => {
        const nuevo = creado
        const otros = extra
        avisarVecinos(nuevo.nombre, tomados, antes, async () => {
          for (const id of [nuevo.id, ...otros.map((o) => o.id)]) await eliminarPotrero(id)
        })
        const piezas = [{ id: nuevo.id, nombre: nuevo.nombre, poligono: final }, ...otros, ...tomados.map((t) => ({ id: t.id, nombre: t.nombre, poligono: t.queda }))]
        ir({ e: 'listo', id: nuevo.id, nombre: piezas.length > 1 ? listaY(piezas.map((x) => x.nombre)) : nuevo.nombre, piezas })
      },
    )
  }

  async function guardarBordePotrero(id: string, pts: LatLng[]) {
    if (mapa.contorno && fueraDelBorde(pts, partesDe(mapa)) > 0.3) return setPaso({ e: 'borde', id, pts, aviso: 'Así se sale del borde del campo.' })
    const viejo = de(id)?.poligono
    if (!viejo) return guardarDibujo(id, pts, true)
    const cambio = cambioDePotrero(pts, viejo, dibujados.filter((x) => x.id !== id && x.poligono).map((x) => ({ id: x.id, nombre: x.nombre, poligono: x.poligono! })))
    const roto = cambio.tomados.find((t) => !t.queda)
    if (roto) return setPaso({ e: 'borde', id, pts, aviso: `Así tapa o parte al ${roto.nombre}. Corré el borde un poco menos.` })
    // Lo que cambia en los vecinos: lo que se les saca y, si se eligió, lo que se les devuelve.
    const vecinos = new Map<string, LatLng[]>(cambio.tomados.map((t) => [t.id, t.queda!]))
    if (devolver) for (const [v, u] of cambio.devueltos) vecinos.set(v, u)
    const antes = [id, ...vecinos.keys()].map((v) => ({ id: v, poligono: de(v)?.poligono ?? [], hectareas: fino(v)?.hectareas ?? null }))
    const nombre = de(id)?.nombre ?? ''
    const resumen = [...vecinos].map(([v, u]) => `${de(v)?.nombre} ${haTexto(haRedondo(hectareasDe(de(v)?.poligono ?? [])))} → ${haTexto(haRedondo(hectareasDe(u)))} ha`)
    await intentar(
      async () => {
        await asignarDibujo(id, pts)
        await corregirHectareasPotrero(id, haRedondo(hectareasDe(pts)))
        for (const [v, u] of vecinos) {
          await asignarDibujo(v, u)
          await corregirHectareasPotrero(v, haRedondo(hectareasDe(u)))
        }
      },
      () => {
        setDevolver(true)
        if (vecinos.size)
          toast.success(`Listo: el borde del ${nombre} quedó guardado`, {
            description: `${resumen.join(' · ')}.`,
            action: {
              label: 'Deshacer',
              onClick: () =>
                void (async () => {
                  for (const t of antes) {
                    await asignarDibujo(t.id, t.poligono)
                    if (t.hectareas != null) await corregirHectareasPotrero(t.id, t.hectareas)
                  }
                  await refrescar()
                  toast.success(`Listo: el ${nombre} volvió a como estaba`)
                })().catch(() => toast.error('No se pudo deshacer. Corregí el borde de nuevo.')),
            },
          })
        ir({ e: 'listo', id, nombre: listaY([nombre, ...[...vecinos.keys()].map((v) => de(v)?.nombre ?? '')]), piezas: [{ id, nombre, poligono: pts }, ...[...vecinos].map(([v, u]) => ({ id: v, nombre: de(v)?.nombre ?? '', poligono: u }))] })
      },
    )
  }

  function guardarDivision(id: string, piezas: [LatLng[], LatLng[]], queda: 0 | 1, numero: string) {
    const original = fino(id)
    const sigue = piezas[queda]
    const otra = piezas[queda === 0 ? 1 : 0]
    // La parte nueva sigue sembrada si el potrero lo estaba; si tenía hacienda, la hacienda queda en el que conserva el nombre.
    const sembrado = original && ['siembra', 'cultivo', 'cosecha'].includes(original.estadoCiclo)
    const viejo = de(id)?.nombre ?? ''
    let nuevo = { id: '', nombre: '' }
    return intentar(
      async () => {
        // Primero el nuevo: si el número está repetido, no se tocó nada.
        nuevo = await crearPotrero({ empresaId, campoId: campo.id, nombre: `${numero}${letra}`, estadoCiclo: sembrado ? original.estadoCiclo : 'descanso', hectareas: haRedondo(hectareasDe(otra)) })
        await asignarDibujo(id, sigue)
        await corregirHectareasPotrero(id, haRedondo(hectareasDe(sigue)))
        await asignarDibujo(nuevo.id, otra)
      },
      () =>
        ir({
          e: 'listo',
          id: nuevo.id,
          nombre: `${viejo} y ${nuevo.nombre}`,
          piezas: [
            { id, nombre: viejo, poligono: sigue },
            { id: nuevo.id, nombre: nuevo.nombre, poligono: otra },
          ],
        }),
    )
  }

  async function abrirLaApp() {
    await intentar(
      async () => {
        await terminarMapa()
        await qc.invalidateQueries()
      },
      () => navigate('/', { replace: true }),
    )
  }

  // ===== El mapa, según el paso =====

  const sel = 'id' in paso && paso.id ? de(paso.id) : undefined
  const etapaBorde = ['bienvenida', 'pregunta', 'encontrar', 'tocar', 'parcela', 'boleta', 'marcar', 'borde-listo', 'otra-parte'].includes(paso.e)
  /** Corrigiendo el borde de un campo que ya lo tenía (también mientras se le suma una parte). */
  const corrigiendoBorde = (paso.e === 'borde-listo' && !!paso.corrigiendo) || (paso.e === 'otra-parte' && !!paso.vuelta.corrigiendo)
  const modo: ModoMapa =
    paso.e === 'tocar' || paso.e === 'parcela'
      ? 'tocar'
      : paso.e === 'marcar' || paso.e === 'otra-parte'
        ? 'borde'
        : (paso.e === 'borde-listo' && paso.ajustando) || paso.e === 'borde'
          ? 'ajustar'
          : paso.e === 'dibujar'
            ? 'potrero'
            : paso.e === 'dividir'
              ? 'linea'
              : paso.e === 'inicio' || paso.e === 'potrero'
                ? 'tocar'
                : 'mirar'
  const bordeEnCurso = paso.e === 'borde-listo' ? paso : paso.e === 'otra-parte' ? paso.vuelta : null
  const contorno = bordeEnCurso ? bordeEnCurso.borde : mapa.contorno
  const otrasPartes = bordeEnCurso ? bordeEnCurso.otras : (mapa.otrasPartes ?? [])
  // Con varias partes, cada una con su nombre en el mapa: la tarjeta las nombra igual. Mientras
  // se dibuja otra, no: las etiquetas tapan los alambrados y se meten entre los clics.
  // La parte sin potreros se nombra sola: es de la que se habla.
  const nombresPartes = useMemo(
    () =>
      paso.e === 'borde-listo' && paso.otras.length
        ? [paso.borde, ...paso.otras].map((x, i) => `Parte ${i + 1} · ${haTexto(haRedondo(hectareasDe(x)))} ha`)
        : paso.e === 'parte-sin-potreros'
          ? partesDe(mapa).map((x) => (mismaParte(x, paso.parte) ? `Sin potreros · ${haTexto(haRedondo(hectareasDe(x)))} ha` : ''))
          : null,
    [paso, mapa],
  )
  /** La primera parte sin potreros, si queda alguna (después de dibujar, se sigue por ella). */
  const parteSola = useMemo(() => {
    const est = estadoDe(mapa)
    return est.tipo === 'parte-sin-potreros' ? partesDe(mapa)[est.parte]! : null
  }, [mapa])
  /** Todo el campo, para encuadrar: todas sus partes. */
  const todoElCampo = partesDe(mapa).flat()
  // Corrigiendo el borde de un campo hecho: los potreros que el borde nuevo deja con una parte
  // afuera se recortan al guardar (Lau, 14/12: «el dibujo se ve mal»). Se avisa antes.
  // El borde mientras se arrastra un punto: las hectáreas y los avisos lo siguen en vivo; al soltar pasa al paso.
  const [vivo, setVivo] = useState<LatLng[] | null>(null)
  const recortes = useMemo(() => {
    if (paso.e !== 'borde-listo' || !paso.corrigiendo) return []
    const partes = [vivo ?? paso.borde, ...paso.otras]
    return dibujados.flatMap((p) => {
      if (!p.poligono || fueraDelBorde(p.poligono, partes) < 0.02) return []
      const queda = recortarAlBorde(p.poligono, partes)
      return [{ id: p.id, nombre: p.nombre, antes: haRedondo(hectareasDe(p.poligono)), poligono: queda, ha: queda ? haRedondo(hectareasDe(queda)) : 0 }]
    })
  }, [paso, dibujados, vivo])
  // Agrandando el borde, lo nuevo que no tiene potrero: se suma al de al lado, se hace un potrero
  // nuevo o se deja sin potrero. Lo elige el usuario y lo ve en el mapa antes de guardar (Lau, 15/12).
  const quedan = useMemo(
    () =>
      dibujados.flatMap((p) => {
        const r = recortes.find((x) => x.id === p.id)
        const pol = r ? r.poligono : p.poligono
        return pol ? [{ id: p.id, nombre: p.nombre, poligono: pol }] : []
      }),
    [dibujados, recortes],
  )
  const franjas = useMemo(() => {
    if (paso.e !== 'borde-listo' || !paso.corrigiendo || vivo) return []
    // «tocan» queda en los que de verdad crecen al estirar: uno que sólo roza la franja no se nombra.
    return franjasNuevas([paso.borde, ...paso.otras], partesDe(mapa), quedan).map((f) => {
      const base = quedan.filter((q) => f.tocan.some((t) => t.id === q.id))
      const { estirados } = estirarHastaElBorde(f.poligono, base, partesDe(mapa))
      const crecen = new Set([...estirados].filter(([id, u]) => hectareasDe(u) - hectareasDe(base.find((q) => q.id === id)!.poligono) >= 0.1).map(([id]) => id))
      return { ...f, tocan: f.tocan.filter((t) => crecen.has(t.id)) }
    })
  }, [paso, quedan, vivo, mapa])
  const [destinos, setDestinos] = useState<Record<number, Destino>>({})
  const cambio = useMemo(() => {
    if (paso.e !== 'borde' || !paso.pts || vivo) return null
    const viejo = dibujados.find((x) => x.id === paso.id)?.poligono
    if (!viejo) return null
    return cambioDePotrero(paso.pts, viejo, dibujados.filter((x) => x.id !== paso.id && x.poligono).map((x) => ({ id: x.id, nombre: x.nombre, poligono: x.poligono! })))
  }, [paso, vivo, dibujados])
  const vecinosCambiados = useMemo(() => {
    if (!cambio) return new Map<string, LatLng[]>()
    const m = new Map<string, LatLng[]>(cambio.tomados.filter((t) => t.queda).map((t) => [t.id, t.queda!]))
    if (devolver) for (const [v, u] of cambio.devueltos) m.set(v, u)
    return m
  }, [cambio, devolver])
  // De entrada, estirar los potreros que la tocan; sin ninguno al lado, un potrero nuevo.
  const destinoDe = (i: number): Destino => destinos[i] ?? (franjas[i]?.tocan.length ? { a: 'estirar' } : { a: 'nuevo' })
  const conFranjas = useMemo(() => {
    const sumados = new Map<string, LatLng[]>()
    const nuevos: { poligono: LatLng[]; nombre: string }[] = []
    const sinPotrero: LatLng[][] = []
    const usados = mapa.potreros.map((p) => p.nombre)
    franjas.forEach((f, i) => {
      const d = destinoDe(i)
      if (d.a === 'estirar') {
        // Cada pedazo, al potrero de al lado (los ya estirados por otra franja siguen creciendo).
        const base = quedan.map((q) => ({ ...q, poligono: sumados.get(q.id) ?? q.poligono })).filter((q) => f.tocan.some((t) => t.id === q.id))
        const r = estirarHastaElBorde(f.poligono, base, partesDe(mapa))
        for (const [id, u] of r.estirados) sumados.set(id, u)
        sinPotrero.push(...r.sobra.filter((x) => hectareasDe(x) >= 0.3))
      } else if (d.a === 'nuevo') {
        const nombre = `${numeroSiguiente(usados)}${letra}`
        usados.push(nombre)
        nuevos.push({ poligono: f.poligono, nombre })
      } else sinPotrero.push(f.poligono)
    })
    return { sumados, nuevos, sinPotrero }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [franjas, destinos, quedan, mapa, letra])
  const borrador = paso.e === 'confirmar' || paso.e === 'nuevo' || paso.e === 'cual' ? paso.dibujo : null
  const borradorTipo = paso.e === 'nuevo' ? (usoNuevo === 'hacienda' ? 'hacienda' : usoNuevo === 'sembrado' ? 'sembrado' : 'descanso') : undefined
  const nombreNuevo = numeroSiguiente(mapa.potreros.map((p) => p.nombre))
  const conHa = (poligono: LatLng[], nombre: string) => ({ poligono, nombre, que: `${haTexto(haRedondo(hectareasDe(poligono)))} ha` })
  const piezas = useMemo(
    () =>
      franjas.length
        ? [
            ...[...conFranjas.sumados].map(([id, u]) => conHa(u, de(id)?.nombre ?? '')),
            ...conFranjas.nuevos.map((n) => ({ poligono: n.poligono, nombre: n.nombre, que: `nuevo · ${haTexto(haRedondo(hectareasDe(n.poligono)))} ha` })),
            ...conFranjas.sinPotrero.map((x) => ({ poligono: x, nombre: 'Sin potrero', que: `${haTexto(haRedondo(hectareasDe(x)))} ha` })),
          ]
        : paso.e === 'borde' && cambio
        ? [
            ...[...vecinosCambiados].map(([id, u]) => conHa(u, de(id)?.nombre ?? '')),
            ...(devolver ? [] : cambio.libres.map((x) => ({ poligono: x, nombre: 'Sin potrero', que: `${haTexto(haRedondo(hectareasDe(x)))} ha` }))),
          ]
        : paso.e === 'revisar'
        ? paso.piezas.map((poligono, i) => conHa(poligono, i === paso.queda ? (de(paso.id)?.nombre ?? '') : `${nombreNuevo}${letra}`))
        : undefined,
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [paso, nombreNuevo, letra, franjas, conFranjas, cambio, vecinosCambiados, devolver],
  )
  const ocultos = useMemo(
    () => (franjas.length ? [...conFranjas.sumados.keys()] : paso.e === 'borde' ? [paso.id, ...vecinosCambiados.keys()] : paso.e === 'revisar' || paso.e === 'confirmar' ? [paso.id] : undefined),
    [paso, franjas, conFranjas, vecinosCambiados],
  )
  const esquina = mapa.contorno ? esquinaDe(mapa.contorno) : null
  const primerDibujo = paso.e === 'dibujar' && puntos === 0 && dibujados.length === 0 && !!esquina

  // La mano sobre el mapa: qué gesto y dónde (sin texto: lo dice el asistente).
  const gesto: 'arrastrar' | 'tocar' | null =
    !guiado
      ? null
      : paso.e === 'encontrar' && !paso.buscando && !movido
        ? 'arrastrar'
        : (paso.e === 'tocar' && !paso.buscando) || (paso.e === 'marcar' && puntos === 0) || primerDibujo
          ? 'tocar'
          : null
  // Sin la mano sobre el mapa (Lau, 02/11): la indicación la dicen la franja de arriba y la tarjeta.
  const guia = useMemo<Guia | null>(() => (gesto && primerDibujo && esquina ? { tipo: gesto, en: esquina } : null), [gesto, primerDibujo, esquina])

  // Dónde cae en pantalla la esquina que señala la mano: se vuelve a medir cuando el mapa se mueve.
  const [ptEsquina, setPtEsquina] = useState<{ x: number; y: number } | null>(null)
  useEffect(() => {
    setPtEsquina(primerDibujo && esquina ? (api.current?.aPantalla(esquina) ?? null) : null)
  }, [primerDibujo, esquina, vuelta, tamMapa])

  // Lo que dice el asistente y a dónde va. Si lo que hay que tocar está en la
  // tarjeta, se queda acoplado arriba de ella y habla la tarjeta (el texto que
  // queda acá no se muestra); si está en el mapa, va hasta ahí con su línea.
  const punto = (): Objetivo => {
    if (primerDibujo && ptEsquina) return { tipo: 'punto', ...ptEsquina }
    // Sin lugar fijo, la mano va un poco abajo y a la izquierda del centro (ver mapa-tutorial).
    return { tipo: 'punto', x: tamMapa.w * 0.4, y: tamMapa.h * 0.62 }
  }
  const verbo = movil ? 'Tocá' : 'Hacé clic'
  const [objetivo, dice] = ((): [Objetivo | null, string | null] => {
    if (!guiado) return [null, null]
    const boton = (id: string, t: string): [Objetivo, string] => [{ tipo: 'tarjeta', resalta: id }, t]
    const arriba = (t: string): [Objetivo, string] => [{ tipo: 'arriba' }, t]
    switch (paso.e) {
      case 'bienvenida':
        return boton('empezar', '¡Hola! Te acompaño a armar tu campo: son tres pasos.')
      case 'encontrar':
        return movido ? boton('ya-lo-veo', '¿Ves tus alambrados? Marcá el borde.') : boton('buscador', 'Escribí un paraje o pueblo cercano.')
      case 'tocar':
        return paso.buscando ? [{ tipo: 'tarjeta' }, null] : movido ? [punto(), `${verbo} adentro de tu campo.`] : boton('buscador', 'Escribí un paraje o pueblo cercano, o buscalo en el mapa.')
      case 'parcela':
        return boton('es-este', paso.origen === 'tocar' ? '¿Es el tuyo, o el del vecino?' : '¿Es tu campo?')
      case 'pregunta':
        return [{ tipo: 'tarjeta' }, null]
      case 'boleta':
        return boton('boleta', 'El número de partida está arriba en la boleta.')
      case 'marcar':
        if (puntos === 0) return [punto(), 'Empezá por una esquina del alambrado.']
        return movil ? arriba('Seguí el alambrado y cerrá en el primer punto.') : [{ tipo: 'tarjeta' }, null]
      case 'borde-listo':
        if (paso.ajustando) return arriba('Arrastrá los puntos hasta el alambrado.')
        if (!paso.altaCorregida && compararBorde(haRedondo(hectareasDelBorde([paso.borde, ...paso.otras])), mapa.hectareas) === 'muy-distinto')
          return boton('corregir-alta', 'No cuadra con el alta: decidí cuál está bien.')
        return boton('seguir-potreros', paso.corrigiendo ? 'Si sigue el alambrado, guardalo.' : 'El borde está. Ahora, los potreros.')
      case 'otra-parte':
        if (puntos === 0) return arriba('Marcá las esquinas de la otra parte.')
        return movil ? arriba('Seguí el alambrado y cerrá en el primer punto.') : [{ tipo: 'tarjeta' }, null]
      case 'sin-potreros':
        return boton('dividido', '¿Tiene potreros adentro?')
      case 'parte-sin-potreros':
        return boton('parte-potreros', 'Faltan los potreros de esta parte.')
      case 'inicio':
        if (!faltan.length) return [{ tipo: 'tarjeta' }, null]
        return boton('dibujar', dibujados.length ? 'Dibujá el siguiente.' : 'Dibujá cualquiera: después te pregunto cuál es.')
      case 'dibujar':
        if (primerDibujo) return [punto(), 'Empezá por una esquina.']
        if (puntos === 0) return arriba(`Marcá las esquinas${sel ? ` del ${sel.nombre}` : ' de un potrero'}.`)
        return movil ? arriba('Cerrá en el primer punto.') : [{ tipo: 'tarjeta' }, null]
      case 'cual':
        return boton('cual', '¿Cuál de los que cargaste es?')
      case 'nuevo':
        return boton('guardar-nuevo', 'Ponele número y qué hay.')
      case 'confirmar':
        return boton('confirmar', 'Mirá si seguiste el alambrado.')
      case 'listo':
        return boton('siguiente', faltan.length ? '¡Uno menos! Vamos con el que sigue.' : '¡Todos los potreros, en el mapa!')
      case 'cierre':
        return boton('cierre', siguienteCampo ? `¡Bien! Seguimos con ${siguienteCampo.nombre}.` : '¡Listo! Se abre toda la app.')
      default:
        return [{ tipo: 'tarjeta' }, null]
    }
  })()

  // Sin asistente (el campo ya está armado): la pastilla de siempre, arriba del mapa.
  const pista: string | null = guiado
    ? null
    : paso.e === 'inicio'
      ? 'Tocá un potrero para corregirlo'
      : paso.e === 'dibujar' || paso.e === 'otra-parte'
        ? puntos >= 3
          ? `${movil ? 'Tocá' : 'Hacé clic en'} el primer punto para cerrar`
          : `Marcá las esquinas${sel ? ` del ${sel.nombre}` : paso.e === 'otra-parte' ? ' de la otra parte' : ''}`
        : paso.e === 'borde' || (paso.e === 'borde-listo' && paso.ajustando)
          ? 'Arrastrá los puntos hasta el alambrado'
          : paso.e === 'dividir'
            ? paso.puntos === 0
              ? 'Empezá afuera del potrero'
              : 'Terminá del otro lado, afuera'
            : null
  const dibujando = paso.e === 'dibujar' || paso.e === 'dividir' || paso.e === 'marcar' || paso.e === 'otra-parte'
  // Con mouse, la pastilla que sigue al cursor dice en qué esquina va.
  const pistaCursor =
    paso.e === 'dividir'
      ? pista ?? undefined
      : puntos === 0
        ? 'Primera esquina'
        : puntos < 3
          ? `Esquina ${puntos + 1}`
          : `Esquina ${puntos + 1}, o cerrá en el primer punto`

  const mapaEl = (
    <MapaTutorial
      ref={api}
      className="size-full"
      centro={{ lat: mapa.lat ?? -35.57, lon: mapa.lon ?? -58.0, zoom: 14 }}
      contorno={contorno}
      otrasPartes={otrasPartes}
      nombresPartes={nombresPartes}
      potreros={vistos}
      foco={!etapaBorde && !!mapa.contorno}
      pueblo={(paso.e === 'bienvenida' || paso.e === 'encontrar' || paso.e === 'tocar') && mapa.lat != null && mapa.lon != null && mapa.localidad ? { lat: mapa.lat, lon: mapa.lon, nombre: mapa.localidad } : null}
      relleno={movil ? {} : { derecha: 400 }}
      modo={modo}
      borrador={borrador}
      borradorTipo={borradorTipo}
      encuadreEnCamino={!!potreroEnBorde}
      editable={paso.e === 'borde' ? (sel?.poligono ?? null) : null}
      ocultos={ocultos}
      piezas={piezas}
      candidato={elegidas ? unido(elegidas) : null}
      partes={elegidas && elegidas.length > 1 ? elegidas.map((x) => x.anillo) : null}
      elegido={paso.e === 'potrero' || paso.e === 'dividir' ? (sel?.id ?? null) : null}
      guia={guia}
      pistaCursor={dibujando ? pistaCursor : undefined}
      onDibujo={alDibujar}
      onPuntos={setPuntos}
      onAjuste={(pts) => {
        if (paso.e === 'borde') setPaso({ ...paso, pts, aviso: undefined })
        if (paso.e === 'borde-listo') setPaso({ ...paso, borde: pts })
      }}
      onAjustando={setVivo}
      onLinea={alMarcarLinea}
      onToque={(lat, lng) => void alTocar(lat, lng)}
      onArrastre={() => setMovido(true)}
      onMovio={primerDibujo ? () => setVuelta((v) => v + 1) : undefined}
    />
  )

  const ha = (p: LatLng[]) => haRedondo(hectareasDe(p))
  // Sumar una partida a un campo que ya tiene borde: lo que tenía va como partes sin número
  // (sus partidas guardadas se conservan al guardar).
  const sumarPartida = (borde: LatLng[], otras: LatLng[][]) =>
    ir({ e: 'tocar', buscando: false, sumando: [borde, ...otras].map((anillo) => ({ partida: '', ha: ha(anillo), anillo })) })
  const problema = error && <Aviso tipo="problema" titulo="No se pudo guardar">{error}</Aviso>

  // Compu: el mapa entero y la tarjeta flotando a la derecha. Celular (Figma M1–M4): el mapa arriba y la tarjeta abajo, sin taparlo.
  return (
    <div ref={raiz} data-guia="campos-editor" className={cn('absolute inset-0', movil && 'flex flex-col')}>
      <div ref={hostMapa} className={cn('relative', movil ? 'h-[50%] shrink-0' : 'size-full')}>
        {mapaEl}
        {pista && (movil || !dibujando) && (
          <div
            role="status"
            className="pointer-events-none absolute top-4 left-4 z-[500] flex items-center gap-2 rounded-full bg-tinta/90 px-4 py-2.5 text-[14px] font-semibold text-superficie shadow-lg max-lg:right-4 max-lg:w-fit"
          >
            <Icono nombre="Ayuda" tamano={16} className="text-acento" />
            {pista}
          </div>
        )}
      </div>
      <aside
        ref={tarjeta}
        className={cn(
          'z-[600] flex flex-col gap-3.5 overflow-y-auto overscroll-contain bg-superficie p-5 pb-0',
          movil ? 'relative min-h-0 flex-1' : 'absolute top-3 right-3 max-h-[calc(100%-24px)] w-[380px] rounded-[22px] shadow-[0_12px_40px_rgba(19,27,22,0.22)]',
        )}
      >
        {verNota && nota && (
          <p className="flex w-fit items-center gap-2 rounded-full bg-estado-atencion-suave px-3.5 py-1.5 text-[13.5px] font-semibold text-estado-atencion-texto">
            <Icono nombre="Ayuda" tamano={16} />
            {nota}
          </p>
        )}
        {/* El lugar del asistente: arriba de la tarjeta, que es su voz. */}
        {guiado && (
          // Fijo arriba: el asistente (y su ayuda) no se van con el scroll de la tarjeta.
          <div className="sticky -top-5 z-10 -mx-5 -mt-5 flex items-center gap-3 bg-superficie px-5 pt-5 pb-2 after:pointer-events-none after:absolute after:inset-x-0 after:top-full after:h-6 after:bg-gradient-to-b after:from-superficie after:to-transparent">
            <span data-acompana="dock" aria-hidden className="h-12 w-16 shrink-0 rounded-full bg-[radial-gradient(circle,rgba(169,85,44,0.18)_0%,rgba(169,85,44,0)_68%)]" />
            <div className="flex min-w-0 flex-col">
              <span className="text-[14px] font-bold text-texto">Asistente de Troppero</span>
              <span className="text-[13.5px] text-texto-suave">Tocame si tenés una duda</span>
            </div>
          </div>
        )}
        {/* Volver y el paso, en una sola fila: la tarjeta entra sin scroll (Lau, 07/12). */}
        {(puedeVolver || (etapaBorde && paso.e !== 'bienvenida' && !corrigiendoBorde)) && (
          <div className="flex items-center justify-between gap-3">
            {puedeVolver ? (
              <button type="button" onClick={volver} className={cn('inline-flex h-9 shrink-0 items-center gap-1.5 rounded-full border-[1.5px] border-borde bg-superficie pr-4 pl-3 text-[14px] font-bold text-texto hover:border-principal hover:text-principal', SUAVE)}>
                <Icono nombre="Siguiente" tamano={16} className="rotate-180" />
                Volver
              </button>
            ) : (
              <span />
            )}
            {etapaBorde && paso.e !== 'bienvenida' && !corrigiendoBorde && <Progreso n={paso.e === 'encontrar' ? 1 : 2} texto={paso.e === 'encontrar' ? 'encontrar el campo' : 'el borde'} />}
          </div>
        )}

        {paso.e === 'bienvenida' && (
          <Tarjeta titulo={`Armemos ${mapa.nombre} en el mapa`} texto="Unos 10 minutos. Si cortás, seguís donde quedaste.">
            <ol className="flex flex-col gap-2.5">
              {['Lo encontramos en el satélite', 'Marcamos el borde', 'Dibujamos los potreros'].map((t, i) => (
                <li key={t} className="flex items-center gap-3 text-[15px] font-semibold text-texto">
                  <span className="grid size-7 shrink-0 place-items-center rounded-full bg-principal-suave text-[13.5px] font-extrabold text-principal">{i + 1}</span>
                  {t}
                </li>
              ))}
            </ol>
            <BotonPrincipal
              icono="Siguiente"
              data-acompana="empezar"
              onClick={() => {
                if (presentarse) marcarVista('presentacion')
                // En Buenos Aires, primero el número de partida: es exacto. Si no, se busca en el mapa.
                ir(esBA ? { e: 'pregunta' } : { e: 'encontrar', buscando: false })
              }}
            >
              Empezar
            </BotonPrincipal>
            {guiado && sinHacienda && <SacarCampo nombre={mapa.nombre} ocupado={ocupado} onSacar={sacarCampo} />}
          </Tarjeta>
        )}

        {paso.e === 'encontrar' && (
          <Tarjeta titulo="Buscá tu campo" texto="Escribí un paraje, un pueblo o una ruta cercana y acercate hasta ver los alambrados.">
            <div data-acompana="buscador"><Buscador abierto={false} className="" cerca={mapa.lat != null && mapa.lon != null ? { lat: mapa.lat, lon: mapa.lon } : undefined} onElegir={(l) => api.current?.irA(l.lat, l.lon, 15)} /></div>
            <BotonPrincipal icono="Editar" data-acompana="ya-lo-veo" onClick={() => ir({ e: 'marcar' })}>
              Marcar el borde
            </BotonPrincipal>
          </Tarjeta>
        )}

        {paso.e === 'tocar' && (
          <Tarjeta
            titulo={paso.sumando ? 'Tocá la otra partida' : 'Buscá tu campo y tocalo'}
            texto={
              paso.sumando
                ? `${movil ? 'Tocá' : 'Hacé clic en'} la otra parcela del campo, esté al lado o separada. La sumamos al mismo campo.`
                : `Escribí un paraje, un pueblo o una ruta cercana. Cuando veas tu campo, ${movil ? 'tocá' : 'hacé clic'} adentro: traemos su parcela del catastro.`
            }
          >
            <div data-acompana="buscador"><Buscador abierto={false} className="" cerca={mapa.lat != null && mapa.lon != null ? { lat: mapa.lat, lon: mapa.lon } : undefined} onElegir={(l) => api.current?.irA(l.lat, l.lon, 15)} /></div>
            {paso.buscando && (
              <div role="status" className="flex items-center gap-3 rounded-[16px] bg-superficie-hundida px-4 py-3">
                <span className="size-5 animate-spin rounded-full border-2 border-principal/25 border-t-principal" />
                <span className="text-[15px] font-semibold text-texto">Buscando la parcela…</span>
              </div>
            )}
            {paso.aviso && <Aviso tipo="atencion" icono="Ayuda" titulo={paso.aviso} />}
            {paso.sumando && (
              <BotonChico type="button" icono="Comprobante" className="self-start" onClick={() => ir({ e: 'boleta', sumando: paso.sumando })}>
                Tengo el número de partida
              </BotonChico>
            )}
            {/* Recién si no lo encuentra dos veces: marcarlo a mano. */}
            {(paso.fallos ?? 0) >= 2 && (
              <BotonChico type="button" icono="Editar" className="self-start" onClick={() => ir({ e: 'marcar' })}>
                No aparece: lo marco a mano
              </BotonChico>
            )}
          </Tarjeta>
        )}

        {paso.e === 'parcela' && (
          <Parcelas
            partidas={paso.partidas}
            alta={mapa.hectareas}
            origen={paso.origen}
            onSacar={(i) => {
              const quedan = paso.partidas.filter((_, k) => k !== i)
              if (quedan.length === 0) return ir(paso.origen === 'tocar' ? { e: 'tocar', buscando: false } : { e: 'boleta' })
              enfocar(bordeDe(quedan))
              setPaso({ ...paso, partidas: quedan })
            }}
            onSumar={() => ir(paso.origen === 'tocar' ? { e: 'tocar', buscando: false, sumando: paso.partidas } : { e: 'boleta', sumando: paso.partidas })}
            onEs={(partes) => ir({ e: 'borde-listo', borde: partes[0]!, otras: partes.slice(1), partidas: numeros(paso.partidas), ajustando: false })}
            onNoEs={() =>
              paso.origen === 'tocar'
                ? ir({ e: 'tocar', buscando: false, fallos: (paso.fallos ?? 0) + 1, aviso: 'Tocá bien adentro de tu campo, lejos del alambrado.' })
                : ir({ e: 'boleta' })
            }
          />
        )}

        {paso.e === 'pregunta' && (
          <Tarjeta titulo="¿Tenés a mano la boleta de ARBA?" texto="La del Inmobiliario Rural. Con su número traemos tu campo exacto.">
            <div className="flex flex-col gap-2.5">
              <Opcion icono="Comprobante" titulo="Sí, la tengo" texto="Escribís el número de partida" data-acompana="con-boleta" onClick={() => ir({ e: 'boleta' })} />
              <Opcion icono="Buscar" titulo="No" texto="Lo buscás en el mapa y lo tocás" onClick={() => ir({ e: 'tocar', buscando: false })} />
            </div>
          </Tarjeta>
        )}

        {paso.e === 'boleta' && (
          <Tarjeta
            titulo={paso.sumando ? 'La otra partida' : 'Tu número de partida'}
            texto={
              paso.sumando
                ? 'La de otra boleta del mismo campo. La sumamos a las que ya trajiste.'
                : 'Está en la boleta del Inmobiliario Rural de ARBA. Si el campo tiene varias partidas, empezá por una: después sumás las otras.'
            }
          >
            <div data-acompana="boleta" className="flex flex-col gap-4">
              <Partida
                ocupado={ocupado}
                error={error}
                onTraer={(d) =>
                  void intentar(
                    async () => {
                      const p = await parcelaPorPartida(d.partido, d.partida)
                      if (!p) throw new Error('No encontramos esa partida en el catastro. Revisá los números, o buscá tu campo en el mapa.')
                      if (p.partida && paso.sumando?.some((x) => x.partida === p.partida)) throw new Error(`La partida ${p.partida} ya está sumada. Escribí la de la otra boleta.`)
                      const partidas = conPartida(paso.sumando, p)
                      enfocar(bordeDe(partidas))
                      setPaso({ e: 'parcela', partidas, origen: 'partida' })
                    },
                    () => {},
                  )
                }
                onSinBoleta={error ? () => ir({ e: 'tocar', buscando: false, sumando: paso.sumando }) : null}
              />
            </div>
          </Tarjeta>
        )}

        {paso.e === 'marcar' && (
          <Tarjeta titulo={movil ? 'Tocá cada esquina' : 'Clic en cada esquina'}>
            <ComoSeDibuja puntos={puntos} movil={movil} que="del campo" />
            <div className="flex flex-wrap gap-2">
              <BotonChico type="button" icono="Reintentar" disabled={puntos === 0} onClick={() => api.current?.deshacer()}>
                Deshacer
              </BotonChico>
            </div>
          </Tarjeta>
        )}

        {paso.e === 'borde-listo' && (
          <BordeListo
            haAntes={paso.corrigiendo ? haRedondo(hectareasDelBorde(partesDe(mapa))) : undefined}
            nombre={mapa.nombre}
            borde={vivo ?? paso.borde}
            otras={paso.otras}
            alta={paso.altaCorregida ? haRedondo(hectareasDelBorde([paso.borde, ...paso.otras])) : mapa.hectareas}
            ajustando={paso.ajustando}
            corrigiendo={!!paso.corrigiendo}
            ocupado={ocupado}
            problema={null}
            fallo={error}
            onAjustar={(si) => setPaso({ ...paso, ajustando: si })}
            onOtro={() => ir(esBA ? { e: 'tocar', buscando: false } : { e: 'marcar' })}
            onCorregirAlta={() => void intentar(() => corregirHectareasCampo(campo.id, haRedondo(hectareasDelBorde([paso.borde, ...paso.otras]))), () => setPaso({ ...paso, altaCorregida: true }))}
            cargadas={paso.corrigiendo ? mapa.hectareas : null}
            recortes={recortes}
            franjas={franjas}
            destinoDe={destinoDe}
            onDestino={(i, d) => setDestinos((x) => ({ ...x, [i]: d }))}
            onGuardar={(conHa) => {
              // Lo de antes, para Deshacer: el borde, los potreros que cambian y el total.
              const tocados = [...new Set([...recortes.map((r) => r.id), ...conFranjas.sumados.keys()])].flatMap((id) => {
                const p = de(id)
                return p?.poligono ? [{ id, poligono: p.poligono, hectareas: p.hectareas }] : []
              })
              const antes = { contorno: mapa.contorno, otras: mapa.otrasPartes ?? [], partidas: mapa.partidas ?? [], hectareas: mapa.hectareas, tocados }
              const creados: string[] = []
              const resumen = [
                ...[...conFranjas.sumados].map(([id, u]) => `el ${de(id)?.nombre} pasa a ${haCorta(hectareasDe(u))} ha`),
                ...conFranjas.nuevos.map((n) => `${n.nombre} nuevo`),
                ...(conFranjas.sinPotrero.length ? [`${haCorta(conFranjas.sinPotrero.reduce((t, x) => t + hectareasDe(x), 0))} ha sin potrero`] : []),
              ]
              return void intentar(
                async () => {
                  await guardarBorde(campo.id, paso.borde, { otrasPartes: paso.otras, partidas: paso.partidas })
                  for (const r of recortes) {
                    if (!r.poligono || conFranjas.sumados.has(r.id)) continue
                    await asignarDibujo(r.id, r.poligono)
                    await corregirHectareasPotrero(r.id, r.ha)
                  }
                  for (const [id, u] of conFranjas.sumados) {
                    await asignarDibujo(id, u)
                    await corregirHectareasPotrero(id, haRedondo(hectareasDe(u)))
                  }
                  for (const n of conFranjas.nuevos) {
                    const c = await crearPotrero({ empresaId, campoId: campo.id, nombre: n.nombre, estadoCiclo: 'ganadero', hectareas: haRedondo(hectareasDe(n.poligono)) })
                    creados.push(c.id)
                    await asignarDibujo(c.id, n.poligono)
                  }
                  if (conHa) await corregirHectareasCampo(campo.id, haRedondo(hectareasDelBorde([paso.borde, ...paso.otras])))
                },
                () => {
                  setDestinos({})
                  if (paso.corrigiendo)
                    toast.success('Listo: el borde quedó guardado', {
                      description: resumen.length ? `${resumen.join(' · ')}.` : undefined,
                      action: {
                        label: 'Deshacer',
                        // Ya se volvió al panel: deshacer sólo restaura y refresca, sin abrir el editor.
                        onClick: () =>
                          void (async () => {
                            await guardarBorde(campo.id, antes.contorno, { otrasPartes: antes.otras, partidas: antes.partidas })
                            for (const t of antes.tocados) {
                              await asignarDibujo(t.id, t.poligono)
                              if (t.hectareas != null) await corregirHectareasPotrero(t.id, t.hectareas)
                            }
                            for (const id of creados) await eliminarPotrero(id)
                            if (conHa && antes.hectareas != null) await corregirHectareasCampo(campo.id, antes.hectareas)
                            await refrescar()
                            toast.success('Listo: el borde volvió a como estaba')
                          })().catch(() => toast.error('No se pudo deshacer. Corregí el borde de nuevo.')),
                      },
                    })
                  // Con potreros, la parte recién dibujada no tiene ninguno: se piden (Lau, 10/12).
                  const nueva = paso.nuevas ? paso.otras[paso.otras.length - paso.nuevas] : undefined
                  if (nueva && mapa.potreros.length) return (enfocar(nueva), ir({ e: 'parte-sin-potreros', parte: nueva }))
                  ir(paso.corrigiendo || mapa.potreros.length ? { e: 'inicio' } : { e: 'sin-potreros' })
                },
              )
            }}
            onCancelar={paso.corrigiendo ? () => ir({ e: 'inicio' }) : null}
            onSumarPartida={conCatastro && paso.corrigiendo ? () => sumarPartida(paso.borde, paso.otras) : null}
            onSumarParte={() => ir({ e: 'otra-parte', vuelta: paso })}
            sacable={(i) => {
              // Con partidas del catastro, sólo se sacan las partes recién dibujadas: las otras son las partidas.
              const n = paso.otras.length + 1
              const conPartidas = !!paso.partidas?.length || (!!paso.corrigiendo && !!mapa.partidas?.length)
              return n > 1 && (!conPartidas || i >= n - (paso.nuevas ?? 0))
            }}
            onSacarParte={(i) => {
              const n = paso.otras.length + 1
              const quedan = sinParte([paso.borde, ...paso.otras], i)
              enfocar(quedan.flat())
              setPaso({ ...paso, borde: quedan[0]!, otras: quedan.slice(1), nuevas: Math.max(0, (paso.nuevas ?? 0) - (i >= n - (paso.nuevas ?? 0) ? 1 : 0)) })
            }}
          />
        )}

        {paso.e === 'otra-parte' && (
          <Tarjeta
            titulo={paso.vuelta.corrigiendo ? 'Agrandá el campo' : 'Sumá otra parte'}
            texto={paso.vuelta.corrigiendo ? 'Dibujá la tierra que falta: pegada al borde o separada. Queda en el mismo campo.' : 'Dibujá la otra parte del campo. Queda en el mismo campo aunque esté separada.'}
          >
            {paso.aviso && (
              <div data-testid="otra-parte-adentro" className="flex flex-col gap-2.5 rounded-[14px] border-[1.5px] border-estado-atencion bg-estado-atencion-suave p-3.5 text-estado-atencion-texto">
                <p className="text-[15px] font-bold">{paso.aviso}</p>
                {paso.adentro !== undefined && (
                  <>
                    <p className="text-[14px]">Agrandar el campo es para tierra que todavía no está en él. ¿Querías hacer un potrero?</p>
                    <div className="flex flex-wrap gap-2">
                      {paso.adentro && (
                        <BotonChico type="button" icono="Alambrado" onClick={() => ir({ e: 'dividir', id: paso.adentro!.id, puntos: 0 })}>
                          Dividir el {paso.adentro.nombre}
                        </BotonChico>
                      )}
                      <BotonChico type="button" icono="Agregar" onClick={() => ir({ e: 'dibujar', id: null })}>
                        Dibujar un potrero
                      </BotonChico>
                    </div>
                  </>
                )}
              </div>
            )}
            {/* El aviso de «ya es parte del campo» va antes de los pasos: es lo primero que hay que leer. */}
            <ComoSeDibuja puntos={puntos} movil={movil} que="de la otra parte" />
            {conCatastro && paso.vuelta.corrigiendo && (
              <BotonChico type="button" icono="Buscar" className="self-start" onClick={() => sumarPartida(paso.vuelta.borde, paso.vuelta.otras)}>
                Buscarla por número de partida
              </BotonChico>
            )}
            <Pie salida={{ texto: 'Cancelar', onClick: () => (onVolver && paso.vuelta.corrigiendo && !paso.vuelta.ajustando ? onVolver() : ir(paso.vuelta)) }}>
              <BotonChico type="button" icono="Reintentar" disabled={puntos === 0} onClick={() => api.current?.deshacer()}>
                Deshacer punto
              </BotonChico>
              <BotonChico type="button" disabled={puntos === 0} onClick={() => api.current?.reiniciar()}>
                Empezar de nuevo
              </BotonChico>
            </Pie>
          </Tarjeta>
        )}

        {paso.e === 'parte-sin-potreros' && (
          <Tarjeta titulo="La parte nueva no tiene potreros" texto={`Mide ${haTexto(ha(paso.parte))} ha.`}>
            {problema}
            <div data-acompana="parte-potreros" className="flex flex-col gap-3">
              <BotonPrincipal icono="Editar" onClick={() => (enfocar(paso.parte), ir({ e: 'dibujar', id: null, parte: paso.parte }))}>
                Dibujar sus potreros
              </BotonPrincipal>
              <Boton
                tipo="secundario"
                tamano="grande"
                className="w-full rounded-full"
                disabled={ocupado}
                onClick={() => {
                  const nombre = `${nombreNuevo}${letra}`
                  let id = ''
                  void intentar(
                    async () => {
                      id = await parteDeUnSoloPotrero(empresaId, campo.id, paso.parte, nombre)
                    },
                    () => ir({ e: 'listo', id, nombre, piezas: [{ id, nombre, poligono: paso.parte }] }),
                  )
                }}
              >
                Es un solo potrero
              </Boton>
            </div>
          </Tarjeta>
        )}

        {paso.e === 'sin-potreros' && (
          <Tarjeta titulo="¿Está dividido en potreros?" texto={`${haTexto(haRedondo(hectareasDelBorde(partesDe(mapa))))} ha${mapa.otrasPartes?.length ? ` en ${mapa.otrasPartes.length + 1} partes` : ''}, todavía sin potreros.`}>
            {problema}
            <div data-acompana="dividido" className="flex flex-col gap-3">
              <BotonPrincipal icono="Siguiente" onClick={() => (setSinAlta(true), ir({ e: 'dibujar', id: null }))}>
                Sí, los dibujo ahora
              </BotonPrincipal>
              <Boton
                tipo="secundario"
                tamano="grande"
                className="w-full rounded-full"
                disabled={ocupado}
                onClick={() => void intentar(() => campoDeUnSoloPotrero(empresaId, mapa), () => ir({ e: 'cierre' }))}
              >
                No, es un solo potrero
              </Boton>
            </div>
            <BotonChico type="button" className="self-start" onClick={() => abrirSoporte(`Hola, no sé bien dónde están los potreros de ${mapa.nombre}.`)}>
              No sé bien dónde están
            </BotonChico>
          </Tarjeta>
        )}

        {paso.e === 'inicio' && (
          <Inicio
            campo={mapa}
            faltan={faltan}
            dibujados={dibujados}
            onDibujar={(id) => (enfocar(todoElCampo), ir({ e: 'dibujar', id }))}
            onElegir={(id) => (enfocar(de(id)?.poligono), ir({ e: 'potrero', id }))}
            onCorregirBorde={mapa.contorno ? () => ir({ e: 'borde-listo', borde: mapa.contorno!, otras: mapa.otrasPartes ?? [], ajustando: true, altaCorregida: true, corrigiendo: true }) : null}
            onSumarPartida={mapa.contorno && conCatastro ? () => sumarPartida(mapa.contorno!, mapa.otrasPartes ?? []) : null}
            onSumarParte={
              mapa.contorno
                ? () => (enfocar(todoElCampo), ir({ e: 'otra-parte', vuelta: { e: 'borde-listo', borde: mapa.contorno!, otras: mapa.otrasPartes ?? [], ajustando: false, altaCorregida: true, corrigiendo: true } }))
                : null
            }
            onSalir={onSalir}
            onSacarPotrero={guiado ? sacarPotrero : null}
            sacarCampo={guiado && sinHacienda ? <SacarCampo nombre={mapa.nombre} ocupado={ocupado} onSacar={sacarCampo} /> : null}
          />
        )}

        {paso.e === 'potrero' && sel && (
          <Tarjeta titulo={`El ${sel.nombre}`} texto={`${sel.hectareas ? `${haTexto(sel.hectareas)} ha · ` : ''}${sel.que}`}>
            <Accion icono="Editar" titulo="Corregir el borde" texto="Mover los puntos hasta el alambrado." onClick={() => ir({ e: 'borde', id: sel.id, pts: null })} />
            <Accion icono="Alambrado" titulo="Dividirlo con una línea" texto="Si le pusiste un alambrado en el medio: quedan dos potreros." onClick={() => ir({ e: 'dividir', id: sel.id, puntos: 0 })} />
            <Pie salida={{ texto: 'Volver', onClick: () => ir({ e: 'inicio' }) }} />
          </Tarjeta>
        )}

        {paso.e === 'dibujar' && (
          <Tarjeta
            titulo={sel ? `Dibujá el ${sel.nombre}` : faltan.length ? (dibujados.length ? 'Dibujá el siguiente' : 'Dibujá un potrero') : 'Dibujá el potrero nuevo'}
          >
            {!sel && faltan.length > 0 && <Progreso n={3} texto={dibujados.length ? `${dibujados.length} de ${mapa.potreros.length} potreros` : 'dibujar los potreros'} />}
            <ComoSeDibuja puntos={puntos} movil={movil} que={sel ? `del ${sel.nombre}` : 'de un potrero, el que quieras'} />
            {sel?.poligono && <p className="text-[14px] text-texto-suave">El dibujo de antes sigue hasta que guardes el nuevo.</p>}
            {!sel && dibujados.length > 0 && (
              <p className="text-[14px] text-texto-suave">Podés dibujarlo encima de los que ya están: antes de guardar te digo cuánto les saca.</p>
            )}
            {paso.aviso && <Aviso tipo="atencion" icono="Ayuda" titulo={paso.aviso} />}
            {paso.afuera && (
              <BotonChico
                type="button"
                icono="Agregar"
                className="self-start"
                onClick={() => {
                  const otra = pasoDeAccion(mapa, { e: 'otra-parte' })
                  if (otra) ir(otra)
                }}
              >
                Esa tierra es del campo: agrandar el campo
              </BotonChico>
            )}
            {problema}
            <Pie
              salida={{
                texto: 'Cancelar dibujo',
                disabled: ocupado,
                onClick: () => ir(sel?.poligono ? { e: 'potrero', id: sel.id } : paso.parte ? { e: 'parte-sin-potreros', parte: paso.parte } : { e: 'inicio' }),
              }}
            >
              <BotonChico type="button" icono="Reintentar" disabled={puntos === 0 || ocupado} onClick={() => api.current?.deshacer()}>
                Deshacer punto
              </BotonChico>
              <BotonChico type="button" disabled={puntos === 0 || ocupado} onClick={() => api.current?.reiniciar()}>
                Empezar de nuevo
              </BotonChico>
            </Pie>
          </Tarjeta>
        )}

        {paso.e === 'cual' && (
          <Cual
            dibujo={paso.dibujo}
            faltan={faltan}
            ocupado={ocupado}
            problema={null}
            fallo={error}
            aviso={<LeSaca tomados={paso.tomados} sueltosA={sueltosA} onSueltos={setSueltosA} siguiente={`${numeroSiguiente([...mapa.potreros.map((p) => p.nombre), `${nombreNuevo}${letra}`])}${letra}`} />}
            onEs={(id, corregir) => void guardarDibujo(id, paso.dibujo, corregir || !de(id)?.hectareas, paso.tomados)}
            onNuevo={() => ir({ e: 'nuevo', dibujo: paso.dibujo, tomados: paso.tomados })}
            onRedibujar={() => ir({ e: 'dibujar', id: null })}
          />
        )}

        {paso.e === 'confirmar' && sel && (
          <Tarjeta titulo={`¿Es el ${sel.nombre}?`} texto={`Dibujaste ${haTexto(ha(paso.dibujo))} ha y en el alta pusiste ${haTexto(sel.hectareas ?? 0)}. Revisá que hayas seguido el alambrado.`}>
            {lejosDelAlta(ha(paso.dibujo), sel.hectareas) ? (
              <>
                <p className="text-[14.5px] text-texto">Es {cuantoSeAleja(ha(paso.dibujo), sel.hectareas!)}: lo más probable es que el dibujo no siga el alambrado.</p>
                <BotonPrincipal icono="Reintentar" data-acompana="confirmar" disabled={ocupado} onClick={() => ir({ e: 'dibujar', id: sel.id })}>
                  Lo dibujo de nuevo
                </BotonPrincipal>
                <BotonChico type="button" className="self-start" disabled={ocupado} onClick={() => void guardarDibujo(sel.id, paso.dibujo, true)}>
                  Mide {haTexto(ha(paso.dibujo))} ha: corregir el alta
                </BotonChico>
              </>
            ) : (
              <>
                <BotonPrincipal icono="Siguiente" data-acompana="confirmar" cargando={ocupado} fallo={error} disabled={ocupado} onClick={() => void guardarDibujo(sel.id, paso.dibujo, true)}>
                  {ocupado ? 'Guardando…' : `Sí, mide ${haTexto(ha(paso.dibujo))} ha`}
                </BotonPrincipal>
                <BotonChico type="button" icono="Reintentar" className="self-start" disabled={ocupado} onClick={() => ir({ e: 'dibujar', id: sel.id })}>
                  Lo dibujo de nuevo
                </BotonChico>
              </>
            )}
          </Tarjeta>
        )}

        {paso.e === 'nuevo' && (
          <Nuevo
            ha={ha(paso.dibujo)}
            letra={letra}
            sugerido={nombreNuevo}
            usados={mapa.potreros.map((p) => p.nombre)}
            ocupado={ocupado}
            error={error}
            aviso={<LeSaca tomados={paso.tomados} sueltosA={sueltosA} onSueltos={setSueltosA} siguiente={`${numeroSiguiente([...mapa.potreros.map((p) => p.nombre), `${nombreNuevo}${letra}`])}${letra}`} />}
            onGuardar={(n, uso) => void guardarNuevo(paso.dibujo, n, uso, paso.tomados)}
            onUso={setUsoNuevo}
            onRedibujar={() => ir({ e: 'dibujar', id: null })}
          />
        )}

        {paso.e === 'listo' && (
          <Tarjeta
            titulo={paso.piezas.length > 1 ? `${paso.nombre} listos` : `El ${paso.nombre} ya está`}
            texto={
              paso.piezas.length > 1
                ? `${paso.piezas.map((x) => `${x.nombre}: ${haTexto(ha(x.poligono))} ha`).join(' · ')}.`
                : `${de(paso.id)?.hectareas ? `${haTexto(de(paso.id)!.hectareas!)} ha en el mapa` : 'Quedó en el mapa'}${(de(paso.id)?.cabezas ?? 0) > 0 ? `, con sus ${de(paso.id)!.cabezas} cabezas adentro.` : '.'}`
            }
          >
            {faltan.length > 0 && (
              <p className="text-[14.5px] text-texto">
                {faltan.length === 1 ? `Falta el ${faltan[0]!.nombre}.` : `Faltan ${faltan.length}: ${faltan.map((p) => p.nombre).join(', ')}.`}
              </p>
            )}
            <div data-acompana="siguiente">
              {faltan.length > 0 || sinAlta ? (
                <BotonPrincipal icono="Agregar" onClick={() => (enfocar(todoElCampo), ir({ e: 'dibujar', id: null }))}>
                  {faltan.length > 0 ? 'Dibujar otro' : 'Dibujar otro potrero'}
                </BotonPrincipal>
              ) : parteSola ? (
                <BotonPrincipal icono="Siguiente" onClick={() => (enfocar(parteSola), ir({ e: 'parte-sin-potreros', parte: parteSola }))}>
                  Seguir
                </BotonPrincipal>
              ) : pendiente ? (
                <BotonPrincipal icono="Siguiente" onClick={() => ir({ e: 'cierre' })}>
                  Listo, {mapa.nombre}
                </BotonPrincipal>
              ) : (
                // Vuelve a «Corregir el campo», con la lista ya actualizada (Lau, 15/12: antes eran cuatro botones sueltos).
                <BotonPrincipal icono="Siguiente" onClick={() => ir({ e: 'inicio' })}>
                  Listo
                </BotonPrincipal>
              )}
            </div>
            <Pie salida={!faltan.length && !sinAlta && !parteSola && !pendiente && onSalir ? { texto: 'Volver al campo', onClick: onSalir } : undefined}>
              {paso.piezas.length === 1 && (
                <BotonChico type="button" icono="Editar" onClick={() => ir({ e: 'borde', id: paso.id, pts: null })}>
                  Corregir el borde
                </BotonChico>
              )}
              {faltan.length > 0 ? (
                <BotonChico type="button" onClick={() => abrirSoporte(`Hola, no encuentro uno de los potreros de ${mapa.nombre} en el mapa.`)}>
                  No encuentro uno: pedir ayuda
                </BotonChico>
              ) : sinAlta ? (
                <BotonChico type="button" icono="Siguiente" onClick={() => (setSinAlta(false), pendiente ? ir({ e: 'cierre' }) : ir({ e: 'inicio' }))}>
                  Ya están todos
                </BotonChico>
              ) : null}
            </Pie>
          </Tarjeta>
        )}

        {paso.e === 'borde' && sel && (
          <Tarjeta titulo={`Corregí el borde del ${sel.nombre}`} texto="Arrastrá cada punto hasta el alambrado. Para sumar un punto, arrastrá el del medio de un lado.">
            {/* En vivo mientras se arrastra (Lau, 14/12). */}
            <p data-testid="potrero-mide" className="text-[15px] text-texto">
              Mide <b className="t-cifra text-[18px]">{haTexto(ha(vivo ?? paso.pts ?? sel.poligono ?? []))} ha</b>
              {(vivo ?? paso.pts) && <span className="text-texto-suave"> · antes {haTexto(ha(sel.poligono ?? []))}</span>}
            </p>
            {paso.aviso && <Aviso tipo="atencion" titulo={paso.aviso} />}
            {cambio?.tomados
              .filter((t) => t.queda)
              .map((t) => (
                <AvisoCorto key={t.id} testId="le-saca" tono="aviso" fuerte={`Le saca ${haCorta(t.ha)} ha al ${t.nombre}`} detalle={`${t.nombre} ${haCorta(hectareasDe(de(t.id)?.poligono ?? []))} → ${haCorta(hectareasDe(t.queda!))} ha`} />
              ))}
            {!!cambio?.libres.length && (
              <div data-testid="libre" className="flex flex-col gap-2.5">
                <p className="text-[14.5px] text-texto">
                  <b>{haCorta(cambio.libres.reduce((a, x) => a + hectareasDe(x), 0))} ha quedan sin potrero.</b> ¿Qué hacemos? <span className="text-texto-suave">Mirá en el mapa cómo queda.</span>
                </p>
                <Elegir
                  etiqueta="Lo que queda libre"
                  valor={cambio.devueltos.size && devolver ? 'sumar' : 'dejar'}
                  onElegir={(c) => setDevolver(c === 'sumar')}
                  opciones={[
                    ...(cambio.devueltos.size
                      ? [{ clave: 'sumar', titulo: `Sumarlas al ${listaY([...cambio.devueltos.keys()].map((v) => de(v)?.nombre ?? ''))}`, detalle: 'El de al lado llega hasta el alambrado nuevo.' }]
                      : []),
                    { clave: 'dejar', titulo: 'Dejarlas sin potrero', detalle: 'Quedan en el campo, sin uso.' },
                  ]}
                />
              </div>
            )}
            <BotonPrincipal icono="Siguiente" cargando={ocupado} fallo={error} disabled={!paso.pts || ocupado} onClick={() => paso.pts && void guardarBordePotrero(sel.id, paso.pts)}>
              {ocupado ? 'Guardando…' : 'Guardar el borde'}
            </BotonPrincipal>
            <Pie salida={{ texto: 'Cancelar', disabled: ocupado, onClick: () => ir({ e: 'potrero', id: sel.id }) }} />
          </Tarjeta>
        )}

        {paso.e === 'dividir' && sel && (
          <Tarjeta
            titulo={`Dividí el ${sel.nombre} con una línea`}
            texto={`Quedan dos potreros: uno sigue siendo el ${sel.nombre} y el otro es nuevo, el ${nombreNuevo}${letra}. Marcá el alambrado: empezá afuera del potrero, tocá cada quiebre y terminá del otro lado, afuera.`}
          >
            {paso.aviso && <Aviso tipo="atencion" titulo={paso.aviso} />}
            <Pie salida={{ texto: 'Cancelar', onClick: () => ir({ e: 'potrero', id: sel.id }) }}>
              <BotonChico type="button" icono="Reintentar" disabled={paso.puntos === 0} onClick={() => api.current?.deshacer()}>
                Deshacer punto
              </BotonChico>
              <BotonChico type="button" disabled={paso.puntos === 0} onClick={() => api.current?.reiniciar()}>
                Empezar de nuevo
              </BotonChico>
            </Pie>
          </Tarjeta>
        )}

        {paso.e === 'revisar' && sel && (
          <Revisar
            p={sel}
            piezas={paso.piezas}
            queda={paso.queda}
            letra={letra}
            sugerido={nombreNuevo}
            usados={mapa.potreros.map((p) => p.nombre)}
            ocupado={ocupado}
            error={error}
            onQueda={(queda) => setPaso({ ...paso, queda })}
            onGuardar={(n) => void guardarDivision(sel.id, paso.piezas, paso.queda, n)}
            onDeshacer={() => ir({ e: 'dividir', id: sel.id, puntos: 0 })}
            onCancelar={() => ir({ e: 'potrero', id: sel.id })}
          />
        )}

        {paso.e === 'cierre' && (
          <Cierre campo={mapa} campos={campos} siguiente={siguienteCampo ?? null} pendiente={pendiente} ocupado={ocupado} problema={null} fallo={error} onSeguir={onSeguirCon} onAbrir={() => void abrirLaApp()} onSalir={onSalir} />
        )}
        {/* Si hay más abajo, la tarjeta se desvanece (Lau, 02/11) y lo dice: «Más abajo» lleva hasta ahí (Lau, 07/12). */}
        <div
          className={cn(
            'pointer-events-none sticky bottom-0 -mx-5 flex shrink-0 items-end justify-center bg-gradient-to-t from-superficie via-superficie/85 to-transparent',
            // Con más abajo, el degradé crece: lo que queda debajo se apaga y el aviso se lee solo.
            // Sin animar el alto: el margen cambia de golpe y el alto no, y a mitad de camino la
            // tarjeta medía 60 px distinto, apagaba el aviso y lo volvía a prender sin fin (10/12).
            masAbajo ? '-mt-20 h-20' : '-mt-5 h-6',
          )}
        >
          {masAbajo && (
            <button
              type="button"
              onClick={() => tarjeta.current?.scrollBy({ top: tarjeta.current.clientHeight * 0.6, behavior: 'smooth' })}
              className="pointer-events-auto mb-2 inline-flex h-8 items-center gap-1 rounded-full bg-tinta px-3.5 text-[13px] font-bold text-superficie shadow-[0_4px_14px_rgba(19,27,22,0.28)]"
            >
              Más abajo
              <Icono nombre="Desplegar" tamano={16} />
            </button>
          )}
        </div>
      </aside>
      <Acompanante
        raiz={raiz}
        objetivo={objetivo}
        texto={dice}
        medir={vuelta}
        margenDerecho={movil ? 0 : 400}
        animo={paso.e === 'tocar' && paso.buscando ? 'piensa' : paso.e === 'listo' || paso.e === 'cierre' ? 'festeja' : 'normal'}
        dudas={dudasDe(paso.e, movil)}
        presentarse={presentarse && paso.e === 'bienvenida'}
      />
    </div>
  )
}

// ===== Piezas =====

/** Una de las dos respuestas grandes de una pregunta. */
function Opcion({ icono, titulo, texto, onClick, ...resto }: { icono: 'Comprobante' | 'Buscar'; titulo: string; texto: string; onClick: () => void; 'data-acompana'?: string }) {
  return (
    <button
      type="button"
      onClick={onClick}
      {...resto}
      className={cn('group flex items-center gap-4 rounded-[18px] border-[1.5px] border-borde bg-superficie p-4 text-left hover:border-principal hover:bg-principal-suave/40', SUAVE)}
    >
      <span className="grid size-11 shrink-0 place-items-center rounded-full bg-principal-suave text-principal">
        <Icono nombre={icono} />
      </span>
      <span className="min-w-0 flex-1">
        <span className="block text-[17px] font-bold text-texto">{titulo}</span>
        <span className="block text-[14px] text-texto-suave">{texto}</span>
      </span>
      <Icono nombre="Siguiente" tamano={16} className="shrink-0 text-texto-suave transition-transform group-hover:translate-x-0.5 group-hover:text-principal" />
    </button>
  )
}

function Tarjeta({ titulo, texto, children }: { titulo: string; texto?: string; children: React.ReactNode }) {
  return (
    <>
      <div className="flex flex-col gap-1.5">
        <h2 className="t-seccion text-texto">{titulo}</h2>
        {texto && <p className="text-[14.5px] text-texto-suave">{texto}</p>}
      </div>
      {children}
    </>
  )
}

/**
 * Elegir una de varias, en una lista: cada opción con lo que pasa (Lau, 15/12: los botones sueltos que se
 * acomodaban de a dos y de a uno no se entendían). El nombre accesible es sólo el título.
 */
function Elegir({ etiqueta, opciones, valor, onElegir, testId }: { etiqueta: string; opciones: { clave: string; titulo: string; detalle?: string }[]; valor: string; onElegir: (clave: string) => void; testId?: string }) {
  return (
    <div role="radiogroup" aria-label={etiqueta} data-testid={testId} className="flex flex-col divide-y divide-borde overflow-hidden rounded-[14px] border-[1.5px] border-borde bg-superficie">
      {opciones.map((o) => {
        const si = o.clave === valor
        return (
          <button
            key={o.clave}
            type="button"
            role="radio"
            aria-checked={si}
            aria-label={o.titulo}
            onClick={() => onElegir(o.clave)}
            className={cn('flex min-h-11 items-center gap-3 px-3.5 py-2', SUAVE, ' text-left', si ? 'bg-principal-suave/50' : 'hover:bg-superficie-hundida')}
          >
            <span aria-hidden className={cn('grid size-5 shrink-0 place-items-center rounded-full border-2', si ? 'border-principal' : 'border-borde')}>
              {si && <span className="size-2.5 rounded-full bg-principal" />}
            </span>
            <span className="flex min-w-0 flex-col">
              <b className="text-[15px] text-texto">{o.titulo}</b>
              {o.detalle && <span className="text-[13px] text-texto-suave">{o.detalle}</span>}
            </span>
          </button>
        )
      })}
    </div>
  )
}

/** El pie de cada paso: acciones de segundo orden a la izquierda y la salida, discreta, a la derecha. */
function Pie({ children, salida }: { children?: React.ReactNode; salida?: { texto: string; onClick: () => void; disabled?: boolean } }) {
  return (
    <div className="flex flex-wrap items-center gap-2">
      {children}
      {salida && (
        <button
          type="button"
          disabled={salida.disabled}
          onClick={salida.onClick}
          className={cn('ml-auto min-h-11 rounded-full px-3 text-[14.5px] font-semibold text-texto-suave hover:bg-superficie-hundida hover:text-texto disabled:opacity-50', SUAVE)}
        >
          {salida.texto}
        </button>
      )}
    </div>
  )
}

function Accion({ icono, titulo, texto, onClick }: { icono: 'Editar' | 'Alambrado' | 'Reintentar'; titulo: string; texto: string; onClick: () => void }) {
  return (
    <button type="button" onClick={onClick} className={cn('flex items-start gap-3 rounded-[14px] border-[1.5px] border-borde bg-superficie px-4 py-3 text-left hover:border-principal', SUAVE)}>
      <span className="grid size-9 shrink-0 place-items-center rounded-[10px] bg-principal-suave text-principal">
        <Icono nombre={icono} />
      </span>
      <span className="flex min-w-0 flex-col">
        <b className="text-[15.5px] text-texto">{titulo}</b>
        <span className="text-[13.5px] text-texto-suave">{texto}</span>
      </span>
    </button>
  )
}

function FilaPotrero({ p, onClick }: { p: PotreroM; onClick: () => void }) {
  return (
    <button type="button" onClick={onClick} className={cn('flex items-center gap-3 rounded-[14px] border-[1.5px] border-borde bg-superficie px-4 py-2.5 text-left hover:border-principal', SUAVE)}>
      <span className="font-heading text-[17px] font-extrabold text-texto">{p.nombre}</span>
      <span className="min-w-0 flex-1 truncate text-[13.5px] text-texto-suave">
        {p.hectareas ? `${haTexto(p.hectareas)} ha · ` : ''}
        {p.que}
      </span>
      <Icono nombre="Siguiente" tamano={16} className="text-principal" />
    </button>
  )
}

/** Un potrero que falta dibujar, con la salida «ya no existe» (confirmada) al lado. */
function FilaFalta({ p, onDibujar, onSacar }: { p: PotreroM; onDibujar: () => void; onSacar: () => void }) {
  const [seguro, setSeguro] = useState(false)
  if (seguro)
    return (
      <div className="flex flex-wrap items-center gap-2 rounded-[14px] border-[1.5px] border-estado-atencion/40 bg-estado-atencion-suave/40 px-4 py-2.5">
        <span className="min-w-0 flex-1 text-[14px] text-texto">
          ¿Sacar el <b>{p.nombre}</b> de la lista? No tiene hacienda.
        </span>
        <BotonChico type="button" onClick={onSacar}>
          Sí, sacarlo
        </BotonChico>
        <BotonChico type="button" onClick={() => setSeguro(false)}>
          No
        </BotonChico>
      </div>
    )
  return (
    <div className="flex items-center gap-2">
      <div className="min-w-0 flex-1">
        <FilaPotrero p={p} onClick={onDibujar} />
      </div>
      <button type="button" onClick={() => setSeguro(true)} aria-label={`El ${p.nombre} ya no existe`} className={cn('shrink-0 inline-flex h-9 items-center gap-1.5 rounded-full border-[1.5px] border-borde bg-superficie px-3.5 text-[14px] font-bold text-texto hover:border-principal hover:text-principal', SUAVE)}>
        Ya no existe
      </button>
    </div>
  )
}

/** Un campo sumado por error, sin hacienda: se saca (con confirmación) en vez de dejar la app trabada. */
function SacarCampo({ nombre, ocupado, onSacar }: { nombre: string; ocupado: boolean; onSacar: () => void }) {
  const [seguro, setSeguro] = useState(false)
  if (!seguro)
    return (
      <button type="button" onClick={() => setSeguro(true)} className={cn('self-start inline-flex h-9 items-center gap-1.5 rounded-full border-[1.5px] border-borde bg-superficie px-3.5 text-[14px] font-bold text-texto hover:border-principal hover:text-principal', SUAVE)}>
        Sumé este campo por error: sacarlo
      </button>
    )
  return (
    <div className="flex flex-col gap-2 rounded-[14px] border-[1.5px] border-estado-atencion/40 bg-estado-atencion-suave/40 p-3">
      <p className="text-[14px] text-texto">
        ¿Sacar <b>{nombre}</b>? Se borran sus potreros. No tiene hacienda.
      </p>
      <div className="flex flex-wrap gap-2">
        <BotonChico type="button" disabled={ocupado} onClick={onSacar}>
          Sí, sacar {nombre}
        </BotonChico>
        <BotonChico type="button" onClick={() => setSeguro(false)}>
          No
        </BotonChico>
      </div>
    </div>
  )
}

function Inicio({
  campo,
  faltan,
  dibujados,
  onDibujar,
  onElegir,
  onCorregirBorde,
  onSumarPartida,
  onSumarParte,
  onSalir,
  onSacarPotrero,
  sacarCampo,
}: {
  campo: CampoMapa
  faltan: PotreroM[]
  dibujados: PotreroM[]
  onDibujar: (id: string | null) => void
  onElegir: (id: string) => void
  onCorregirBorde: (() => void) | null
  /** Un campo con varias partidas (07/12): la que falta se suma al borde que ya está. */
  onSumarPartida: (() => void) | null
  /** Otra parte separada del mismo campo, dibujada a mano: en cualquier provincia (10/12). */
  onSumarParte: (() => void) | null
  onSalir: (() => void) | null
  /** El potrero del alta ya no existe (lo unieron, se cargó de más): se saca de la lista. */
  onSacarPotrero: ((id: string) => void) | null
  sacarCampo: React.ReactNode
}) {
  const total = faltan.length + dibujados.length
  return (
    <Tarjeta
      titulo={faltan.length ? (dibujados.length ? 'Dibujá el siguiente' : 'Dibujá un potrero') : `El mapa de ${campo.nombre}`}
      texto={faltan.length ? 'Dibujás el que quieras y después elegís cuál es. O elegilo de la lista primero.' : 'Tocá un potrero en el mapa o elegilo de la lista para corregirlo o dividirlo.'}
    >
      {faltan.length > 0 && (
        <>
          <Progreso n={3} texto={dibujados.length ? `${dibujados.length} de ${total} potreros` : 'dibujar los potreros'} />
          <BotonPrincipal icono="Siguiente" data-acompana="dibujar" onClick={() => onDibujar(null)}>
            Dibujar un potrero
          </BotonPrincipal>
          <section className="flex flex-col gap-2" aria-label="Faltan dibujar">
            <h3 className="text-[13px] font-bold text-texto-suave">{dibujados.length ? 'Faltan' : 'Los que cargaste en el alta'}</h3>
            {faltan.map((p) =>
              onSacarPotrero && p.cabezas === 0 ? (
                <FilaFalta key={p.id} p={p} onDibujar={() => onDibujar(p.id)} onSacar={() => onSacarPotrero(p.id)} />
              ) : (
                <FilaPotrero key={p.id} p={p} onClick={() => onDibujar(p.id)} />
              ),
            )}
          </section>
        </>
      )}
      {dibujados.length > 0 && (
        <section className="flex flex-col gap-2" aria-label="Ya dibujados">
          <h3 className="text-[13px] font-bold text-texto-suave">Ya dibujados</h3>
          {dibujados.map((p) => (
            <FilaPotrero key={p.id} p={p} onClick={() => onElegir(p.id)} />
          ))}
        </section>
      )}
      <div className="flex flex-wrap gap-2">
        <BotonChico type="button" icono="Agregar" onClick={() => onDibujar(null)}>
          Dibujar un potrero nuevo
        </BotonChico>
        {onCorregirBorde && !faltan.length && (
          <BotonChico type="button" icono="Editar" onClick={onCorregirBorde}>
            Corregir el borde del campo
          </BotonChico>
        )}
        {onSumarParte && (
          <BotonChico type="button" icono="Agregar" onClick={onSumarParte}>
            Sumar otra parte
          </BotonChico>
        )}
        {onSumarPartida && (
          <BotonChico type="button" icono="Agregar" onClick={onSumarPartida}>
            Sumar otra partida
          </BotonChico>
        )}
      </div>
      {onSalir && (
        <BotonPrincipal icono="Siguiente" onClick={onSalir}>
          Listo, volver al campo
        </BotonPrincipal>
      )}
      {faltan.length > 0 && sacarCampo}
    </Tarjeta>
  )
}

function Numero({ letra, valor, usados, onCambio }: { letra: string; valor: string; usados: string[]; onCambio: (v: string) => void }) {
  const repetido = usados.includes(`${valor}${letra}`)
  return (
    <CampoTexto
      etiqueta="Número del potrero nuevo"
      inputMode="numeric"
      value={valor}
      unidad={letra}
      onChange={(e) => onCambio(e.target.value.replace(/\D/g, '').slice(0, 3))}
      error={repetido ? `Ya hay un ${valor}${letra}. Elegí otro número.` : undefined}
    />
  )
}

/** Lo que el potrero dibujado les saca a los que ya estaban: se dice antes de guardar. */
function LeSaca({
  tomados,
  sueltosA,
  onSueltos,
  siguiente,
}: {
  tomados?: Tomado[]
  sueltosA: 'otro' | 'sumar'
  onSueltos: (v: 'otro' | 'sumar') => void
  /** El nombre que tendría el pedazo suelto como potrero aparte. */
  siguiente: string
}) {
  const ts = (tomados ?? []).filter((t) => t.ha >= 0.1)
  if (!ts.length) return null
  const sueltos = ts.flatMap((t) => (t.sueltos ?? []).map((x) => ({ de: t.nombre, ha: hectareasDe(x) })))
  const antes = (t: Tomado) => hectareasDe(t.queda) + (t.sueltos ?? []).reduce((a, x) => a + hectareasDe(x), 0) + t.ha
  return (
    <div className="flex flex-col gap-2.5">
      <AvisoCorto
        testId="le-saca"
        tono="aviso"
        fuerte={`Le saca ${listaY(ts.map((t) => `${haCorta(t.ha)} ha al ${t.nombre}`))}`}
        detalle={ts.map((t) => `${t.nombre} ${haCorta(antes(t))} → ${haCorta(hectareasDe(t.queda))} ha`).join(' · ')}
      />
      {sueltos.length > 0 && (
        <div data-testid="sueltos" className="flex flex-col gap-2">
          <p className="text-[14.5px] text-texto">
            <b>
              El {sueltos[0]!.de} queda partido: {sueltos.length === 1 ? `sobra un pedazo de ${haCorta(sueltos[0]!.ha)} ha` : `sobran ${sueltos.length} pedazos`}.
            </b>{' '}
            ¿Qué es?
          </p>
          <Elegir
            etiqueta="El pedazo que sobra"
            valor={sueltosA}
            onElegir={(c) => onSueltos(c as 'otro' | 'sumar')}
            opciones={[
              { clave: 'otro', titulo: sueltos.length === 1 ? `Otro potrero, el ${siguiente}` : 'Un potrero aparte cada uno', detalle: 'Con el mismo uso que tenía.' },
              { clave: 'sumar', titulo: 'Parte del potrero nuevo', detalle: 'El potrero nuevo llega hasta el alambrado.' },
            ]}
          />
        </div>
      )}
    </div>
  )
}

function Nuevo({
  ha,
  letra,
  sugerido,
  usados,
  ocupado,
  error,
  onGuardar,
  onRedibujar,
  onUso,
  aviso,
}: {
  aviso?: React.ReactNode
  ha: number
  letra: string
  sugerido: string
  usados: string[]
  ocupado: boolean
  error: string | null
  onGuardar: (numero: string, uso: Uso) => void
  onRedibujar: () => void
  onUso?: (uso: Uso) => void
}) {
  const [numero, setNumero] = useState(sugerido)
  const [uso, setUso] = useState<Uso>('vacio')
  const repetido = usados.includes(`${numero}${letra}`)
  return (
    <Tarjeta titulo={`Potrero nuevo: ${haTexto(ha)} ha`}>
      {aviso}
      <Numero letra={letra} valor={numero} usados={usados} onCambio={setNumero} />
      <Segmentos
        etiqueta="Qué hay"
        valor={uso}
        onCambio={(u) => (setUso(u), onUso?.(u))}
        opciones={[
          { valor: 'hacienda', texto: 'Hacienda' },
          { valor: 'sembrado', texto: 'Sembrado' },
          { valor: 'vacio', texto: 'Descansa' },
        ]}
      />
      <p className="text-[13px] text-texto-suave">La hacienda se mueve a este potrero después, desde Hacienda o en la manga.</p>
      <BotonPrincipal icono="Siguiente" cargando={ocupado} fallo={error} disabled={ocupado || !numero || repetido} onClick={() => onGuardar(numero, uso)}>
        {ocupado ? 'Guardando…' : `Guardar el ${numero}${letra}`}
      </BotonPrincipal>
      <BotonChico type="button" icono="Reintentar" className="self-start" disabled={ocupado} onClick={onRedibujar}>
        Lo dibujo de nuevo
      </BotonChico>
    </Tarjeta>
  )
}

function Revisar({
  p,
  piezas,
  queda,
  letra,
  sugerido,
  usados,
  ocupado,
  error,
  onQueda,
  onGuardar,
  onDeshacer,
  onCancelar,
}: {
  p: PotreroM
  piezas: [LatLng[], LatLng[]]
  queda: 0 | 1
  letra: string
  sugerido: string
  usados: string[]
  ocupado: boolean
  error: string | null
  onQueda: (q: 0 | 1) => void
  onGuardar: (numero: string) => void
  onDeshacer: () => void
  onCancelar: () => void
}) {
  const [numero, setNumero] = useState(sugerido)
  const has = piezas.map((x) => haRedondo(hectareasDe(x))) as [number, number]
  const otra = queda === 0 ? 1 : 0
  const repetido = usados.includes(`${numero}${letra}`)
  const lugar = dondeQueda(piezas)
  const parecidas = Math.abs(has[0] - has[1]) <= Math.max(...has) * 0.1
  return (
    <Tarjeta titulo="Quedan dos potreros" texto={`Uno sigue siendo el ${p.nombre}; el otro es un potrero nuevo. Tocá cuál sigue siendo el ${p.nombre}.`}>
      <div role="radiogroup" aria-label={`Cuál sigue siendo el ${p.nombre}`} className="flex flex-col gap-2">
        {([0, 1] as const).map((i) => (
          <button
            key={i}
            type="button"
            role="radio"
            aria-checked={queda === i}
            onClick={() => onQueda(i)}
            className={cn('flex items-center gap-3 rounded-[14px] border-[1.5px] bg-superficie px-4 py-2.5', SUAVE, ' text-left', queda === i ? 'border-principal' : 'border-borde hover:border-texto-suave/50')}
          >
            <span className={cn('min-w-12 font-heading text-[17px] font-extrabold', queda === i ? 'text-principal' : 'text-texto')}>{queda === i ? p.nombre : `${numero || '?'}${letra}`}</span>
            <span className="text-[13.5px] text-texto-suave">
              {haTexto(has[i])} ha, {lugar[i]}
              {!parecidas && (i === (has[0] >= has[1] ? 0 : 1) ? ', la más grande' : ', la más chica')}
            </span>
            {queda !== i && <span className="ml-auto rounded-full bg-principal-suave px-2.5 py-0.5 text-[12.5px] font-bold text-principal">Nuevo</span>}
          </button>
        ))}
      </div>
      <Numero letra={letra} valor={numero} usados={usados} onCambio={setNumero} />
      <p className="text-[14px] text-texto">
        {p.cabezas > 0
          ? `Las ${p.cabezas} cabezas quedan en el ${p.nombre}. Si alguna está en la otra parte, movela desde Hacienda.`
          : `El ${numero}${letra} arranca con ${haTexto(has[otra])} ha.`}
      </p>
      <BotonPrincipal icono="Siguiente" cargando={ocupado} fallo={error} disabled={ocupado || !numero || repetido} onClick={() => onGuardar(numero)}>
        {ocupado ? 'Guardando…' : `Dividir en ${p.nombre} y ${numero}${letra}`}
      </BotonPrincipal>
      <div className="flex flex-wrap gap-2">
        <BotonChico type="button" icono="Reintentar" disabled={ocupado} onClick={onDeshacer}>
          Deshacer línea
        </BotonChico>
        <BotonChico type="button" disabled={ocupado} onClick={onCancelar}>
          Cancelar
        </BotonChico>
      </div>
    </Tarjeta>
  )
}

/** «la del norte» / «la del sur»: dónde queda cada parte, para reconocerla en el mapa. */
function dondeQueda(piezas: [LatLng[], LatLng[]]): [string, string] {
  const centro = (p: LatLng[]): LatLng => p.reduce<LatLng>((a, [la, lo]) => [a[0] + la / p.length, a[1] + lo / p.length], [0, 0])
  const [a, b] = [centro(piezas[0]), centro(piezas[1])]
  const dLat = a[0] - b[0]
  const dLng = a[1] - b[1]
  if (Math.abs(dLat) >= Math.abs(dLng)) return dLat > 0 ? ['la del norte', 'la del sur'] : ['la del sur', 'la del norte']
  return dLng > 0 ? ['la del este', 'la del oeste'] : ['la del oeste', 'la del este']
}

/** «Paso 2 de 3, el borde»: los tres tramos del tutorial. */
function Progreso({ n, texto }: { n: 1 | 2 | 3; texto: string }) {
  return (
    <div className="flex items-center gap-3" aria-label={`Paso ${n} de 3, ${texto}`}>
      <span className="flex gap-1" aria-hidden>
        {[1, 2, 3].map((i) => (
          <span key={i} className={cn('h-1 w-7 rounded-full', i <= n ? 'bg-principal' : 'bg-borde')} />
        ))}
      </span>
      <span className="text-[13px] font-semibold text-texto-suave">Paso {n} de 3</span>
    </div>
  )
}

/** El borde marcado: lo medido contra el alta; si no cuadra, no se sigue sin decidir. */
/**
 * Lo que trajo el catastro, para confirmar: una partida (como siempre) o varias del
 * mismo campo (Grancar, 07/12). Las que se tocan o tienen un camino en el medio forman
 * una parte; las que quedan lejos son otra parte del mismo campo (Lau: «que sea un
 * mismo campo aunque esté separado»).
 */
function Parcelas({
  partidas,
  alta,
  origen,
  onSacar,
  onSumar,
  onEs,
  onNoEs,
}: {
  partidas: PartidaCatastro[]
  alta: number | null
  origen: 'tocar' | 'partida'
  onSacar: (indice: number) => void
  onSumar: () => void
  onEs: (partes: LatLng[][]) => void
  onNoEs: () => void
}) {
  const u = unirPartidas(partidas)
  const partes = u?.partes ?? []
  const medido = haRedondo(hectareasDelBorde(partes))
  const una = partidas.length === 1 ? partidas[0]! : null
  const numero = (n: string) => n.replace('-', '\u2011')
  // El camino que las separa suma algo: se dice para que el número no sorprenda.
  const separadas = partes.length > 1
  const lejanas = u?.lejanas ?? []
  const conCamino = !una && medido > haRedondo(partidas.reduce((s, x) => s + hectareasDe(x.anillo), 0)) * 1.005
  return (
    <Tarjeta
      titulo="¿Es tu campo?"
      texto={
        una
          ? `${una.partida ? `La partida ${numero(una.partida)}` : 'La parcela del catastro'}. Fijate en el mapa que el borde siga tu alambrado.`
          : conCamino
            ? `El borde cruza el camino que ${separadas ? 'separa a las que están al lado' : 'las separa'}.`
            : 'Fijate en el mapa que el borde siga tu alambrado.'
      }
    >
      {/* Chips y no filas: con tres o cuatro partidas la tarjeta tiene que entrar sin scroll (Lau, 07/12). */}
      {!una && (
        <ul className="flex flex-wrap gap-2" aria-label="Partidas de este campo">
          {partidas.map((x, i) => (
            <li key={`${x.partida}-${i}`} className="inline-flex h-9 items-center gap-1 rounded-full bg-superficie-hundida pr-0.5 pl-3.5">
              <span className="t-cifra-chica font-bold text-texto" title={`${haTexto(x.ha || haRedondo(hectareasDe(x.anillo)))} ha`}>
                {x.partida ? numero(x.partida) : 'Lo que ya tenía'}
              </span>
              <button
                type="button"
                aria-label={x.partida ? `Sacar la partida ${x.partida}` : 'Sacar el borde que ya tenía'}
                className="grid size-8 place-items-center rounded-full text-texto-suave hover:bg-fondo hover:text-texto"
                onClick={() => onSacar(i)}
              >
                <Icono nombre="Cerrar" tamano={16} />
              </button>
            </li>
          ))}
        </ul>
      )}
      {/* Otro partido mal escrito, u otro campo: a decenas de km no es un pedazo del mismo (Lau, 07/12). */}
      {lejanas.length > 0 && (
        <Aviso
          tipo="problema"
          icono="Ayuda"
          titulo={
            partidas.length === 2
              ? `Las dos partidas están a ${metrosTexto(lejanas[0]!.metros)}`
              : `La ${numero(lejanas[0]!.partida)} queda a ${metrosTexto(lejanas[0]!.metros)} de las otras`
          }
        >
          No pueden ser el mismo campo. Revisá el número{partidas.length === 2 ? ' y sacá la que no es' : ' o sacala'}; si es otro campo, sumalo aparte.
        </Aviso>
      )}
      {separadas && !lejanas.length && (
        <p className="text-[14.5px] text-texto">
          Quedan en {partes.length} pedazos separados{u!.lejos.length ? ` (a ${metrosTexto(Math.min(...u!.lejos))} o más)` : ''}: es el mismo campo igual.
        </p>
      )}
      {partes.length > 0 && !lejanas.length && <Comparacion compacta medido={medido} alta={alta} comp={compararBorde(medido, alta)} />}
      <BotonPrincipal icono="Siguiente" data-acompana="es-este" disabled={partes.length === 0 || lejanas.length > 0} onClick={() => partes.length && !lejanas.length && onEs(partes)}>
          {una ? 'Sí, es mi campo' : 'Sí, es mi campo entero'}
        </BotonPrincipal>
        <div className="flex flex-wrap gap-2">
          <BotonChico type="button" icono="Agregar" data-acompana="sumar-partida" onClick={onSumar}>
            {origen === 'tocar' ? 'Sumar parcela' : 'Sumar partida'}
          </BotonChico>
          {una && (
            <BotonChico type="button" icono="Reintentar" data-acompana="no-es" onClick={onNoEs}>
              {origen === 'tocar' ? 'No es, toco otra' : 'Revisar el número'}
            </BotonChico>
          )}
        </div>
    </Tarjeta>
  )
}

/** «a 300 m», «a 1,2 km». */
const metrosTexto = (m: number) => (m < 1000 ? `${Math.round(m / 10) * 10} m` : `${(m / 1000).toLocaleString('es-AR', { maximumFractionDigits: 1 })} km`)

function BordeListo({
  nombre,
  borde,
  otras,
  alta,
  ajustando,
  corrigiendo,
  ocupado,
  problema,
  fallo,
  onAjustar,
  onOtro,
  onCorregirAlta,
  onGuardar,
  onCancelar,
  onSumarPartida,
  onSumarParte,
  sacable,
  onSacarParte,
  cargadas,
  recortes,
  franjas = [],
  destinoDe,
  onDestino,
  haAntes,
}: {
  nombre: string
  borde: LatLng[]
  /** Las partes separadas del mismo campo: cuentan en las hectáreas. */
  otras: LatLng[][]
  alta: number | null
  ajustando: boolean
  corrigiendo: boolean
  ocupado: boolean
  problema: React.ReactNode
  /** El motivo si falló al guardar: lo dice el botón. */
  fallo?: string | null
  onAjustar: (si: boolean) => void
  onOtro: () => void
  onCorregirAlta: () => void
  /** `conHa`: el total del campo pasa a lo que mide el borde. */
  onGuardar: (conHa: boolean) => void
  onCancelar: (() => void) | null
  /** Corrigiendo un campo de Buenos Aires: sumarle otra partida del catastro. */
  onSumarPartida?: (() => void) | null
  /** Dibujar a mano otra parte separada del mismo campo (cualquier provincia, 10/12). */
  onSumarParte: () => void
  /** Si la parte `i` (0 = la principal) se puede sacar antes de guardar. */
  sacable: (i: number) => boolean
  onSacarParte: (i: number) => void
  /** Corrigiendo un campo hecho: las hectáreas cargadas, para decir si el borde nuevo da otra cosa. */
  cargadas: number | null
  /** Los potreros que el borde nuevo deja con una parte afuera: se recortan al guardar. */
  recortes: { id: string; nombre: string; antes: number; poligono: LatLng[] | null; ha: number }[]
  /** Lo nuevo del borde que queda sin potrero, con qué hacer con cada pedazo (Lau, 15/12). */
  franjas?: { ha: number; tocan: { id: string; nombre: string }[] }[]
  destinoDe?: (i: number) => Destino
  onDestino?: (i: number, d: Destino) => void
  /** Lo que medía el borde al empezar a corregirlo: hasta que no se mueve, no hay nada que preguntar. */
  haAntes?: number
}) {
  const [conHa, setConHa] = useState(true)
  const partes = [borde, ...otras]
  const ha = haRedondo(hectareasDelBorde(partes))
  const comp = compararBorde(ha, alta)
  const trabado = comp === 'muy-distinto'
  const lejos = trabado && lejosDelAlta(ha, alta)
  // Corrigiendo: el borde nuevo mide distinto de lo cargado. Se dice y se elige con qué queda el campo.
  const movido = haAntes == null || Math.abs(ha - haAntes) >= 0.1
  const distinto = corrigiendo && movido && cargadas != null && Math.abs(ha - cargadas) >= 0.5 ? cargadas : null
  // Un recorte de menos de una hectárea es el dibujo que se pasaba apenas del borde: se acomoda sin avisar.
  const recortados = recortes.filter((r) => r.poligono && r.antes - r.ha >= 1)
  const afuera = recortes.filter((r) => !r.poligono)
  return (
    <Tarjeta titulo={`${nombre} mide unas ${haTexto(ha)} ha`}>
      {corrigiendo ? (
        <div className="flex flex-col gap-2">
          {!movido && (
            <p className="text-[15px] text-texto-suave">Mové los puntos hasta el alambrado. Cuando lo cambies, te digo cómo quedan las hectáreas y los potreros.</p>
          )}
          {/* «Arrastrá los puntos…» ya lo dice el mapa arriba. Avisos de una línea (Lau, 14/12): lo que cambia en negrita, el dato al lado. */}
          {/* Con franja nueva, el aviso es uno solo: el de la franja (Lau, 15/12: «10 ha más» y «9,9 ha nuevas» decían lo mismo). */}
          {distinto != null && !franjas.length && !corrigiendo && (
            <AvisoCorto
              testId="borde-distinto"
              tono="aviso"
              fuerte={`${haCorta(Math.abs(ha - distinto))} ha ${ha < distinto ? 'menos' : 'más'}`}
              detalle={`tenías ${haCorta(distinto)} cargadas`}
            />
          )}
          {recortados.length > 0 && (
            <AvisoCorto
              testId="borde-recortes"
              tono="aviso"
              fuerte={recortados.length === 1 ? `Se recorta el ${recortados[0]!.nombre}` : `Se recortan ${listaY(recortados.map((r) => r.nombre))}`}
              detalle={recortados.map((r) => `${r.nombre} ${haCorta(r.antes)} → ${haCorta(r.ha)} ha`).join(' · ')}
            />
          )}
          {afuera.length > 0 && (
            <AvisoCorto
              testId="borde-afuera"
              tono="aviso"
              fuerte={afuera.length === 1 ? `El ${afuera[0]!.nombre} queda afuera` : `Quedan afuera ${listaY(afuera.map((r) => r.nombre))}`}
              detalle="después lo dibujás"
            />
          )}
          {/* Lo nuevo del borde: qué se hace con esas hectáreas. El mapa muestra cómo queda. */}
          {franjas.map((f, i) => {
            const d = destinoDe?.(i) ?? { a: 'dejar' }
            const opciones = [
              ...(f.tocan.length
                ? [{ clave: 'estirar', titulo: f.tocan.length === 1 ? `Sumarlas al ${f.tocan[0]!.nombre}` : `Estirar ${listaY(f.tocan.map((t) => t.nombre))} hasta el borde`, detalle: f.tocan.length === 1 ? 'El potrero llega hasta el borde nuevo.' : 'Cada uno crece por su lado hasta el borde nuevo.' }]
                : []),
              { clave: 'nuevo', titulo: 'Potrero nuevo', detalle: `Un potrero aparte de ${haCorta(f.ha)} ha.` },
              { clave: 'dejar', titulo: 'Dejarlas sin potrero', detalle: 'Quedan en el campo, sin uso.' },
            ]
            return (
              <div key={i} data-testid="franja" className="flex flex-col gap-2.5">
                <p className="text-[14.5px] text-texto">
                  <b>
                    {haCorta(f.ha)} ha nuevas{franjas.length > 1 ? ` (${i + 1})` : ''}
                  </b>{' '}
                  sin potrero. ¿Qué hacemos? <span className="text-texto-suave">Mirá en el mapa cómo queda.</span>
                </p>
                <Elegir etiqueta="Las hectáreas nuevas" opciones={opciones} valor={d.a} onElegir={(c) => onDestino?.(i, { a: c as 'estirar' | 'nuevo' | 'dejar' })} />
              </div>
            )
          })}
        </div>
      ) : ajustando ? (
        // Con la pregunta de las hectáreas, el mapa ya lo dice arriba («Arrastrá los puntos…»).
        distinto == null && <p className="text-[15px] text-texto-suave">Arrastrá los puntos hasta que el borde siga el alambrado.</p>
      ) : (
        <Comparacion compacta medido={ha} alta={alta} comp={comp} />
      )}
      {/* Varias partes: cada una con su nombre (el mismo que en el mapa) y la salida para sacarla. */}
      {partes.length > 1 && (
        <ul className="flex flex-col divide-y divide-borde rounded-[14px] border-[1.5px] border-borde" aria-label="Partes de este campo">
          {partes.map((x, i) => (
            <li key={i} className="flex min-h-12 items-center gap-3 py-1 pr-1.5 pl-4">
              <span className="min-w-0 flex-1 text-[14.5px] text-texto">
                <b>Parte {i + 1}</b> · {haTexto(haRedondo(hectareasDe(x)))} ha
              </span>
              {sacable(i) && (
                <button
                  type="button"
                  onClick={() => onSacarParte(i)}
                  aria-label={`Sacar esta parte (parte ${i + 1})`}
                  className={cn('inline-flex min-h-11 shrink-0 items-center gap-1.5 rounded-full px-3 text-[14px] font-bold text-texto-suave hover:bg-superficie-hundida hover:text-texto', SUAVE)}
                >
                  <Icono nombre="Cerrar" tamano={16} />
                  Sacar esta parte
                </button>
              )}
            </li>
          ))}
        </ul>
      )}
      {problema}
      {/* Una sola pregunta y un solo botón (Lau, 15/12): antes eran dos botones de guardar. */}
      {distinto != null && (
        <div className="flex flex-col gap-2">
          <p className="text-[14.5px] text-texto">
            <b>¿Con cuántas hectáreas queda el campo?</b>
          </p>
          <Elegir
            etiqueta="Las hectáreas del campo"
            testId="ha-del-campo"
            valor={conHa ? 'borde' : 'cargadas'}
            onElegir={(c) => setConHa(c === 'borde')}
            opciones={[
              { clave: 'borde', titulo: `${haTexto(ha)} ha`, detalle: 'Lo que mide el borde nuevo.' },
              { clave: 'cargadas', titulo: `${haTexto(distinto)} ha`, detalle: 'Lo que tenías cargado: el dibujo es aproximado.' },
            ]}
          />
        </div>
      )}
      {/* El guardar siempre a la vista (Lau, 15/12): lo de arriba se desliza por detrás. */}
      <div data-pie-fijo className="sticky bottom-0 z-[5] -mx-5 mt-auto flex flex-col gap-2 bg-superficie px-5 pt-3 pb-5 shadow-[0_-10px_14px_-10px_rgba(19,27,22,0.18)]">
      {ajustando && !corrigiendo ? (
        <BotonPrincipal icono="Siguiente" onClick={() => onAjustar(false)}>
          Así queda
        </BotonPrincipal>
      ) : lejos && !corrigiendo ? (
        <BotonPrincipal icono="Editar" data-acompana="ajustar-borde" onClick={() => onAjustar(true)}>
          Ajustar el borde
        </BotonPrincipal>
      ) : trabado && !corrigiendo ? (
        <BotonPrincipal icono="Siguiente" data-acompana="corregir-alta" cargando={ocupado} fallo={fallo} disabled={ocupado} onClick={onCorregirAlta}>
          Sí, mide {haTexto(ha)} ha: lo corrijo
        </BotonPrincipal>
      ) : distinto != null ? (
        <BotonPrincipal icono="Siguiente" cargando={ocupado} fallo={fallo} disabled={ocupado} onClick={() => onGuardar(conHa)}>
          {ocupado ? 'Guardando…' : 'Guardar el borde'}
        </BotonPrincipal>
      ) : (
        <BotonPrincipal icono="Siguiente" data-acompana="seguir-potreros" cargando={ocupado} fallo={fallo} disabled={ocupado || (corrigiendo && !movido)} onClick={() => onGuardar(false)}>
          {ocupado ? 'Guardando…' : corrigiendo ? 'Guardar el borde' : 'Seguir con los potreros'}
        </BotonPrincipal>
      )}
      <Pie salida={onCancelar ? { texto: 'Cancelar', onClick: onCancelar } : { texto: 'Otro borde', onClick: onOtro }}>
        {lejos && !ajustando && !corrigiendo ? (
          <BotonChico type="button" disabled={ocupado} onClick={onCorregirAlta}>
            Corregir el alta
          </BotonChico>
        ) : (
          !ajustando && (
            <BotonChico type="button" icono="Editar" onClick={() => onAjustar(true)}>
              Ajustar el borde
            </BotonChico>
          )
        )}
        {/* Corrigiendo el borde, sumar partes ya está en «Corregir el campo»: acá sobra (Lau, 15/12). */}
        {!corrigiendo && (
          <BotonChico type="button" icono="Agregar" disabled={ocupado} onClick={onSumarParte}>
            Sumar otra parte
          </BotonChico>
        )}
        {onSumarPartida && !corrigiendo && (
          <BotonChico type="button" icono="Agregar" onClick={onSumarPartida}>
            Sumar otra partida
          </BotonChico>
        )}
      </Pie>
      </div>
    </Tarjeta>
  )
}

/** Lo que dibujó, ¿cuál de los cargados en el alta es? Los de tamaño parecido, arriba (dato medido, no suposición). */
function Cual({
  dibujo,
  faltan,
  ocupado,
  problema,
  fallo,
  onEs,
  onNuevo,
  onRedibujar,
  aviso,
}: {
  aviso?: React.ReactNode
  dibujo: LatLng[]
  faltan: PotreroM[]
  ocupado: boolean
  problema: React.ReactNode
  /** El motivo si falló al guardar: lo dice el botón. */
  fallo?: string | null
  /** `corregir`: el productor confirmó que las hectáreas del alta estaban mal. */
  onEs: (id: string, corregir: boolean) => void
  onNuevo: () => void
  onRedibujar: () => void
}) {
  const ha = haRedondo(hectareasDe(dibujo))
  const cs = candidatos(faltan, ha)
  const [elegido, setElegido] = useState<string | null>(preseleccion(cs))
  const dos = cs.filter((c) => c.parecido).length > 1
  const sel = cs.find((c) => c.id === elegido)
  const comp = sel?.hectareas ? compararBorde(ha, sel.hectareas) : null
  const noCuadra = comp === 'muy-distinto'
  const lejos = noCuadra && lejosDelAlta(ha, sel?.hectareas ?? null)
  return (
    <Tarjeta titulo="¿Cuál de estos es?" texto={`Lo que dibujaste mide unas ${haTexto(ha)} ha.${dos ? ' Hay dos de tamaño parecido: mirá qué tiene cada uno.' : ''}`}>
      {aviso}
      <div role="radiogroup" aria-label="Qué potrero es" className="flex flex-col gap-2" data-acompana={sel ? undefined : 'cual'}>
        {cs.slice(0, 6).map((c) => {
          const activo = c.id === elegido
          return (
            <button
              key={c.id}
              type="button"
              role="radio"
              aria-checked={activo}
              onClick={() => setElegido(c.id)}
              className={cn('flex items-center gap-3 rounded-[14px] border-[1.5px] bg-superficie px-4 py-2.5', SUAVE, ' text-left', activo ? 'border-principal' : 'border-borde hover:border-texto-suave/50')}
            >
              <span className={cn('font-heading text-[17px] font-extrabold', activo ? 'text-principal' : 'text-texto')}>{c.nombre}</span>
              <span className="min-w-0 flex-1 truncate text-[13.5px] text-texto-suave">
                {c.hectareas ? `${haTexto(c.hectareas)} ha · ` : ''}
                {c.que}
              </span>
              {c.parecido && <span className="shrink-0 rounded-full bg-estado-atencion-suave px-2 py-0.5 text-[12px] font-semibold text-estado-atencion-texto">tamaño parecido</span>}
            </button>
          )
        })}
      </div>
      {sel && comp && <Comparacion medido={ha} alta={sel.hectareas} comp={comp} revisar={`Revisá que hayas seguido el alambrado del ${sel.nombre}. Si mide eso, corregimos el alta.`} />}
      {problema}
      {sel && lejos && (
        <p className="text-[14.5px] text-texto">
          Es {cuantoSeAleja(ha, sel.hectareas!)} para el {sel.nombre}. Lo más probable es que el dibujo no siga el alambrado.
        </p>
      )}
      {sel && lejos ? (
        <BotonPrincipal icono="Reintentar" data-acompana="cual" disabled={ocupado} onClick={onRedibujar}>
          Lo dibujo de nuevo
        </BotonPrincipal>
      ) : sel ? (
        <BotonPrincipal icono="Siguiente" data-acompana="cual" cargando={ocupado} fallo={fallo} disabled={ocupado} onClick={() => onEs(sel.id, noCuadra)}>
          {ocupado ? 'Guardando…' : noCuadra ? `Sí, el ${sel.nombre} mide ${haTexto(ha)} ha: lo corrijo` : `Es el ${sel.nombre}`}
        </BotonPrincipal>
      ) : (
        <p className="text-[14px] font-semibold text-texto-suave">Elegí uno para seguir</p>
      )}
      <div className="flex flex-wrap gap-2">
        {sel && lejos ? (
          <BotonChico type="button" disabled={ocupado} onClick={() => onEs(sel.id, true)}>
            El {sel.nombre} mide {haTexto(ha)} ha: corregir el alta
          </BotonChico>
        ) : (
          <BotonChico type="button" icono="Reintentar" onClick={onRedibujar}>
            Lo dibujo de nuevo
          </BotonChico>
        )}
        <BotonChico type="button" onClick={onNuevo}>
          No está en la lista: es uno nuevo
        </BotonChico>
      </div>
    </Tarjeta>
  )
}

/** El campo quedó en el mapa: seguir con el que falta, o abrir toda la app. */
function Cierre({
  campo,
  campos,
  siguiente,
  pendiente,
  ocupado,
  problema,
  fallo,
  onSeguir,
  onAbrir,
  onSalir,
}: {
  campo: CampoMapa
  campos: CampoMapa[]
  siguiente: CampoMapa | null
  pendiente: boolean
  ocupado: boolean
  problema: React.ReactNode
  /** El motivo si falló al guardar: lo dice el botón. */
  fallo?: string | null
  onSeguir: (id: string) => void
  onAbrir: () => void
  onSalir: (() => void) | null
}) {
  if (siguiente)
    return (
      <Tarjeta titulo={`${campo.nombre} ya está`}>
        <Totales t={totalesDelMapa([campo])} />
        <p className="text-[15px] text-texto-suave">
          {pendiente ? 'Ya se abre toda la app. ' : ''}Falta {siguiente.nombre}: {siguiente.potreros.length} {siguiente.potreros.length === 1 ? 'potrero' : 'potreros'}, unos {Math.max(3, siguiente.potreros.length * 2)} minutos. Lo podés seguir ahora o cuando quieras.
        </p>
        {problema}
        <BotonPrincipal icono="Siguiente" data-acompana="cierre" onClick={() => onSeguir(siguiente.id)}>
          Seguir con {siguiente.nombre}
        </BotonPrincipal>
        {/* Con un campo terminado alcanza (Lau, 07/12): el resto no traba la app. */}
        {pendiente ? (
          <BotonChico type="button" className="self-start" disabled={ocupado} onClick={onAbrir}>
            Ir al Inicio, lo sigo después
          </BotonChico>
        ) : (
          onSalir && (
            <BotonChico type="button" className="self-start" onClick={onSalir}>
              Volver al campo
            </BotonChico>
          )
        )}
      </Tarjeta>
    )
  const titulo = campos.length === 1 ? 'Tu campo, en el mapa' : campos.length === 2 ? 'Tus dos campos, en el mapa' : `Tus ${campos.length} campos, en el mapa`
  const t = totalesDelMapa(campos)
  return (
    <Tarjeta titulo={titulo}>
      <Totales t={t} />
      {pendiente ? (
        <>
          <p className="text-[15px] text-texto-suave">Se abre toda la app. Empezá por la Hacienda: ahí están tus {t.cabezas} cabezas, potrero por potrero.</p>
          {problema}
          <BotonPrincipal icono="Siguiente" data-acompana="cierre" cargando={ocupado} fallo={fallo} disabled={ocupado} onClick={onAbrir}>
            Ir al Inicio
          </BotonPrincipal>
        </>
      ) : (
        onSalir && (
          <BotonPrincipal icono="Siguiente" data-acompana="cierre" onClick={onSalir}>
            Volver al campo
          </BotonPrincipal>
        )
      )}
    </Tarjeta>
  )
}

/** «4C y 5C», «1C, 2C y 3C». */
function listaY(xs: string[]): string {
  return xs.length < 2 ? (xs[0] ?? '') : `${xs.slice(0, -1).join(', ')} y ${xs[xs.length - 1]}`
}
