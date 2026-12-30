import L from 'leaflet'
import { camino, cuadrosDe, tileEsri } from '@/features/mapa/satelite'
import type { Vista } from './vista-mapa'

/**
 * El relevo entre mapas (30/12). «Todos tus campos» y cada campo son dos mapas de Leaflet: al pasar
 * de uno a otro, el nuevo nace vacío y por un instante se veía el fondo liso, sin imagen, y los
 * nombres y bordes desaparecían de golpe («hace un recorte y recién ahí hace zoom»).
 *
 * Acá el mapa que se va deja una foto de lo que se veía, y el que entra la muestra desde su primer
 * cuadro, en el mismo lugar: el satélite queda debajo de las imágenes nuevas y acompaña a la cámara
 * hasta que cargan; los bordes y los nombres se desvanecen mientras arranca el viaje.
 *
 * El satélite de «Todos tus campos» se guarda además para la vuelta y para ir de campo en campo: al alejarse,
 * alrededor del campo se ve esa imagen, y no un recuadro nítido en medio de una mancha borrosa.
 */
type Satelite = { vista: Vista; esquina: L.LatLng; imagen: HTMLElement }
type Foto = { de: string; vista: Vista; satelite: Satelite; dibujo: HTMLElement }

export const TODOS = 'todos'
let foto: Foto | null = null
let deTodos: Satelite | null = null
/** La foto con la que arrancó un mapa que todavía no se movió: si se desarma ahí, se la pasa al que sigue. */
const heredada = new WeakMap<L.Map, Foto>()

/** Quien pidió menos movimiento no ve viajes de cámara: el mapa aparece ya encuadrado. */
export const sinViajes = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches

/** Antes de desarmar un mapa: guarda lo que se ve. Vale sólo para el mapa que se arma en el mismo cambio de pantalla. */
export function dejarFoto(map: L.Map, de: string) {
  const f = heredada.get(map) ?? sacar(map, de)
  foto = f
  // A mitad de un viaje «Todos» no se ve entero: queda la imagen de antes.
  if (de === TODOS && !map.getPane('tilePane')!.querySelector(':scope > .foto-satelite')) deTodos = f.satelite
  queueMicrotask(() => {
    if (foto === f) foto = null
  })
}

function sacar(map: L.Map, de: string): Foto {
  const panel = map.getPane('mapPane')!
  const dibujo = panel.cloneNode(true) as HTMLElement
  dibujo.querySelectorAll(':scope > .leaflet-tile-pane, :scope > .leaflet-foto-pane').forEach((n) => n.remove())
  const c = map.getCenter()
  const vista = { lat: c.lat, lng: c.lng, zoom: map.getZoom() }
  return { de, vista, satelite: { vista, esquina: map.containerPointToLatLng([0, 0]), imagen: llevarSatelite(map) }, dibujo: envolver(dibujo, 'foto-dibujo') }
}

/** El satélite que se ve. No se copia: se llevan los mismos cuadros, ya cargados y pintados, que es lo más liviano. */
function llevarSatelite(map: L.Map) {
  const panel = map.getPane('mapPane')!.cloneNode(false) as HTMLElement
  // Si se va a mitad de un viaje, también la foto que él traía (sin las de antes, que no se acumulen).
  for (const n of map.getPane('tilePane')!.querySelectorAll(':scope > .foto-satelite')) {
    if (n === deTodos?.imagen) continue
    n.querySelectorAll('.foto-satelite').forEach((x) => x.remove())
    panel.append(n)
  }
  const capas: L.GridLayer[] = []
  map.eachLayer((l) => void (l instanceof L.GridLayer && capas.push(l)))
  // Con el nítido entero, los fondos borrosos no se ven: no hace falta llevarlos.
  const entero = !capas.some((l) => l.isLoading())
  for (const l of capas) {
    const cuadros = l.getContainer()
    if (!cuadros || (entero && ((l.options as L.GridLayerOptions).zIndex ?? 1) < 1)) continue
    cuadros.querySelectorAll('.leaflet-tile:not(.leaflet-tile-loaded)').forEach((n) => n.remove())
    panel.append(cuadros)
    // Que Leaflet, al desarmar el mapa, no los borre.
    Object.assign(l, { _tiles: {}, _levels: {}, _container: document.createElement('div') })
  }
  return envolver(panel, 'foto-satelite')
}

function envolver(n: HTMLElement, clase: string) {
  const caja = document.createElement('div')
  caja.className = clase
  caja.setAttribute('aria-hidden', 'true')
  caja.style.cssText = 'position:absolute;left:0;top:0;transform-origin:0 0;pointer-events:none'
  caja.append(n)
  return caja
}

/** La foto que dejó el mapa que se acaba de ir, si la hay y es de otro lugar que `yo`. */
export const fotoDelAnterior = (yo: string) => (foto && foto.de !== yo && !sinViajes() ? foto : null)

/** Pone la foto en el mapa nuevo, que ya tiene que estar en `f.vista`. Se quita sola al llegar, con todo cargado. */
export function ponerFoto(map: L.Map, f: Foto) {
  heredada.set(map, f)
  // Entre el satélite borroso de fondo y el nítido: a medida que carga el nítido, las tapa.
  const satelites = deTodos && deTodos !== f.satelite ? [deTodos, f.satelite] : [f.satelite]
  for (const s of satelites) {
    s.imagen.style.zIndex = '0'
    map.getPane('tilePane')!.append(s.imagen)
  }
  const arriba = map.createPane('foto')
  arriba.style.zIndex = '650'
  arriba.style.pointerEvents = 'none'
  arriba.append(f.dibujo)

  const poner = (n: HTMLElement, { esquina, vista }: Satelite) => L.DomUtil.setTransform(n, map.latLngToLayerPoint(esquina), map.getZoomScale(map.getZoom(), vista.zoom))
  const ubicar = () => {
    for (const s of satelites) poner(s.imagen, s)
    poner(f.dibujo, f.satelite)
  }
  const quitar = () => {
    map.off('zoom', ubicar)
    map.off('zoomanim', quitar)
    // Si ya se la llevó otro mapa, es de él.
    for (const s of satelites) if (map.getPane('tilePane')?.contains(s.imagen)) s.imagen.remove()
    f.dibujo.remove()
  }
  const alLlegar = () => {
    let cargando = false
    map.eachLayer((l) => {
      if (l instanceof L.GridLayer && l.isLoading()) cargando = true
    })
    if (cargando) setTimeout(alLlegar, 120)
    else quitar()
  }
  ubicar()
  map.once('zoom', () => heredada.delete(map))
  map.on('zoom', ubicar)
  // La rueda del mouse acerca con otra animación, que la foto no sigue.
  map.on('zoomanim', quitar)
  map.once('moveend', alLlegar)
  f.dibujo.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 260, easing: 'ease-out', fill: 'forwards' }).onfinish = () => f.dibujo.remove()
}

/**
 * Los recuadros viajan pegados al terreno (Fran, 30/12). Durante un viaje Leaflet no los redibuja: estira el
 * último dibujo como si fuera una foto, y se veían gruesos y borrosos (por eso antes se escondían). Acá se
 * redibujan en cada cuadro, a la escala justa. Devuelve cómo dejar de hacerlo, al llegar.
 */
export function redibujarEnViaje(map: L.Map) {
  const redibujar = () =>
    map.eachLayer((l) => {
      if (l instanceof L.Renderer) (l as L.Renderer & { _reset: () => void })._reset()
    })
  map.on('zoom', redibujar)
  return () => void map.off('zoom', redibujar)
}

type Encuadre = { center: L.LatLng; zoom: number }

/**
 * El satélite de todo el viaje, ya cargado y puesto antes de que la cámara se mueva. Leaflet cambia de nivel de
 * detalle tres o cuatro veces en un segundo y cada vez las imágenes van apareciendo de a una: en el medio
 * quedaba la foto nítida del campo y, a los costados, una mancha (Fran, 30/12). Acá cada nivel cubre la pantalla
 * entera y se cruza con el siguiente todo junto, así el centro y los costados se ven siempre igual.
 *
 * Termina cuando está listo el primer tramo (los dos primeros niveles) o a los `espera` ms: el resto se sigue
 * preparando, en el orden en que se va a ver. Se quita sola al llegar, cuando el mapa ya cargó lo suyo.
 */
export function ponerCamino(map: L.Map, desde: Encuadre, hasta: Encuadre, espera = 900): Promise<void> {
  const tamano = map.getSize()
  const caja = document.createElement('div')
  // Con la clase de la foto: si el viaje se corta, el mapa que sigue se la lleva como estaba.
  caja.className = 'foto-satelite'
  caja.setAttribute('aria-hidden', 'true')
  caja.style.cssText = 'position:absolute;left:0;top:0;pointer-events:none;z-index:4;transition:opacity 220ms ease-out'
  const niveles = new Map<number, { nodo: HTMLElement; esquina: L.LatLng }>()
  const cargas: Promise<void>[] = []
  const cuadros = cuadrosDe(camino(desde, hasta, tamano), tamano)
  for (const [orden, z] of [...new Set(cuadros.map((c) => c.z))].entries()) {
    const suyos = cuadros.filter((c) => c.z === z)
    const x0 = Math.min(...suyos.map((c) => c.x))
    const y0 = Math.min(...suyos.map((c) => c.y))
    const nodo = document.createElement('div')
    nodo.style.cssText = 'position:absolute;left:0;top:0;transform-origin:0 0;opacity:0;will-change:transform,opacity;transition:opacity 140ms linear'
    for (const c of suyos) {
      const i = new Image(256, 256)
      i.alt = ''
      i.className = 'leaflet-tile leaflet-tile-loaded'
      i.style.cssText = `position:absolute;left:${(c.x - x0) * 256}px;top:${(c.y - y0) * 256}px;width:256px;height:256px;visibility:hidden`
      i.src = tileEsri(z, c.y, c.x)
      // Recién cuando está lista para pintar; la que falla deja ver lo que hay debajo.
      const lista = i.decode().then(() => void (i.style.visibility = 'inherit'), () => i.remove())
      if (orden < 2) cargas.push(lista)
      nodo.append(i)
    }
    niveles.set(z, { nodo, esquina: map.unproject([x0 * 256, y0 * 256], z) })
    caja.append(nodo)
  }
  let actual: number | null = null
  const ubicar = () => {
    // Si mientras cargaba se cambió de mapa, ya no es de éste.
    if (!map.getPane('tilePane')?.contains(caja)) return
    const zoom = map.getZoom()
    const z = Math.max(0, Math.min(17, Math.round(zoom)))
    if (z !== actual && niveles.has(z)) {
      // El que entra, arriba y con fundido; el que estaba queda entero debajo hasta que lo tapa.
      for (const [n, { nodo }] of niveles) {
        nodo.style.zIndex = n === z ? '2' : n === actual ? '1' : '0'
        nodo.style.opacity = n === z || n === actual ? '1' : '0'
      }
      actual = z
    }
    for (const [n, { nodo, esquina }] of niveles) if (nodo.style.opacity === '1') L.DomUtil.setTransform(nodo, map.latLngToLayerPoint(esquina), map.getZoomScale(zoom, n))
  }
  const quitar = () => {
    map.off('zoom', ubicar)
    map.off('zoomanim', quitar)
    if (map.getPane('tilePane')?.contains(caja)) caja.remove()
  }
  const alLlegar = () => {
    let cargando = false
    map.eachLayer((l) => {
      if (l instanceof L.GridLayer && l.isLoading()) cargando = true
    })
    if (cargando) return void setTimeout(alLlegar, 120)
    // Las del mapa entran con fundido: recién con ellas enteras se va ésta, también de a poco.
    setTimeout(() => {
      caja.style.opacity = '0'
      setTimeout(quitar, 240)
    }, 240)
  }
  map.getPane('tilePane')!.append(caja)
  map.on('zoom', ubicar)
  map.on('zoomanim', quitar)
  map.once('moveend', alLlegar)
  return Promise.race([Promise.all(cargas).then(() => undefined), new Promise<void>((ok) => setTimeout(ok, espera))]).then(ubicar)
}

/**
 * Espera a que el mapa nuevo se haya pintado y los cuadros salgan parejos (dos o tres; 400 ms como mucho): si el
 * viaje arranca mientras el equipo todavía está cargando, el primer movimiento ya es un salto.
 */
export const pintado = () =>
  new Promise<void>((ok) => {
    const inicio = performance.now()
    let antes = 0
    const cuadro = (t: number) => {
      if ((antes && t - antes < 40) || performance.now() - inicio > 400) return ok()
      antes = t
      requestAnimationFrame(cuadro)
    }
    requestAnimationFrame(cuadro)
  })
