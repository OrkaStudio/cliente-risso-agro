import L from 'leaflet'
import { atribucionGoogle, googleTilesDisponible, sesionGoogle, urlTilesGoogle } from '@/lib/google-tiles'

// Esri con clave de ArcGIS Location Platform (cuenta de Troppero, TASK-077): el uso comercial
// sin clave no tiene licencia. La clave es pública pero va restringida a app.troppero.com en
// ArcGIS. Sin clave (desarrollo local, o antes de cargarla en Vercel) sigue el servicio abierto.
const CLAVE_ESRI = import.meta.env.VITE_ARCGIS_KEY as string | undefined
const ESRI = CLAVE_ESRI
  ? `https://ibasemaps-api.arcgis.com/arcgis/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}?token=${CLAVE_ESRI}`
  : 'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}'
// Con clave, los caminos están en otro servicio (el de referencia no existe en la versión con licencia).
const ESRI_CAMINOS = CLAVE_ESRI
  ? `https://basemaps-api.arcgis.com/arcgis/rest/services/World_Transportation/MapServer/tile/{z}/{y}/{x}?token=${CLAVE_ESRI}`
  : 'https://server.arcgisonline.com/ArcGIS/rest/services/Reference/World_Transportation/MapServer/tile/{z}/{y}/{x}'
// La atribución es condición de la licencia: «Powered by Esri» y las fuentes de la imagen.
const ATRIBUCION_ESRI = 'Powered by Esri · Esri, Vantor, Earthstar Geographics y la comunidad GIS'

/**
 * Desmonta un mapa. Si estaba en pleno acercamiento, Leaflet deja un timer que lo mueve 250 ms después y
 * falla porque ya no existe («_leaflet_pos»): se le dice que el acercamiento terminó.
 */
export function quitarMapa(map: L.Map) {
  ;(map as unknown as { _animatingZoom: boolean })._animatingZoom = false
  map.remove()
}

/** Un cuadro del satélite de Esri (para las muestras que no usan Leaflet). */
export const tileEsri = (z: number, y: number, x: number) => ESRI.replace('{z}', String(z)).replace('{y}', String(y)).replace('{x}', String(x))

/**
 * La imagen satelital del mapa (la misma que Campos): Esri siempre, y Google
 * encima si hay clave (mejor imagen en la pampa). La atribución es condición de
 * la licencia: se achica, no se quita. Devuelve con qué limpiar al desmontar.
 */
export function ponerSatelite(map: L.Map): () => void {
  map.attributionControl.setPrefix(false)
  // Abajo a la izquierda, debajo del zoom: a la derecha quedaba tapada por la tarjeta.
  map.attributionControl.setPosition('bottomleft')
  // Debajo de todo, el mismo satélite en baja resolución: pocos cuadros grandes que cargan al
  // toque. Mientras la cámara viaja, donde la imagen nítida no llegó se ve el campo borroso, no
  // negro (Lau, 09/11: «los bordes parpadean en negro»).
  // Dos fondos: a nivel provincia (z6: un puñado de imágenes cubre cualquier campo del país, nunca
  // queda un hueco) y a nivel partido (z9: más definido). Encima, el nítido.
  L.tileLayer(ESRI, { maxZoom: 21, maxNativeZoom: 6, keepBuffer: 10, zIndex: -1, updateWhenZooming: false, updateWhenIdle: false }).addTo(map)
  L.tileLayer(ESRI, { maxZoom: 21, maxNativeZoom: 9, minZoom: 0, keepBuffer: 6, zIndex: 0, updateWhenZooming: false }).addTo(map)
  // Conserva más cuadros alrededor de la vista: al moverse, los bordes ya están.
  const esri = L.tileLayer(ESRI, { maxZoom: 19, maxNativeZoom: 17, attribution: ATRIBUCION_ESRI, keepBuffer: 6, zIndex: 1 }).addTo(map)
  const caminos = L.tileLayer(ESRI_CAMINOS, { maxZoom: 19, maxNativeZoom: 17, opacity: 0.9, keepBuffer: 6, zIndex: 3 }).addTo(map)
  let vivo = true
  void (async () => {
    if (!googleTilesDisponible()) return
    const [sat, ov] = await Promise.all([sesionGoogle('satellite'), sesionGoogle('overlay')])
    if (!vivo || !sat) return
    const g = L.tileLayer(urlTilesGoogle(sat), { maxZoom: 21, maxNativeZoom: 20, attribution: 'Google', keepBuffer: 6, zIndex: 2 })
    g.on('load', () => map.hasLayer(esri) && map.removeLayer(esri))
    g.addTo(map)
    if (ov) {
      L.tileLayer(urlTilesGoogle(ov), { maxZoom: 21, maxNativeZoom: 20, opacity: 0.95, keepBuffer: 6, zIndex: 3 }).addTo(map)
      map.removeLayer(caminos)
    }
    const refrescar = async () => {
      const b = map.getBounds()
      const txt = await atribucionGoogle(sat, {
        north: b.getNorth(),
        south: b.getSouth(),
        east: b.getEast(),
        west: b.getWest(),
        zoom: map.getZoom(),
      })
      if (vivo && txt) {
        map.attributionControl.removeAttribution('Google')
        map.attributionControl.addAttribution(txt)
      }
    }
    void refrescar()
    map.on('moveend', () => void refrescar())
  })()
  return () => {
    vivo = false
  }
}

/** Las imágenes ya pedidas: mientras estén acá, el navegador las muestra sin volver a buscarlas. */
const pedidas = new Map<string, HTMLImageElement>()
const PEDIDAS_MAX = 600

/** El encuadre al que va `flyToBounds`, para pedir sus imágenes y viajar exactamente ahí. */
export const encuadreDe = (map: L.Map, limites: L.LatLngBounds, opciones: L.FitBoundsOptions) =>
  (map as unknown as { _getBoundsCenterZoom: (b: L.LatLngBounds, o: L.FitBoundsOptions) => { center: L.LatLng; zoom: number } })._getBoundsCenterZoom(limites, opciones)

/**
 * Por dónde pasa la cámara en un `flyTo`: se aleja, cruza y se acerca (la misma curva de Leaflet). Sirve
 * para saber qué imágenes se van a ver en el camino, no sólo al llegar.
 */
export function camino(desde: { center: L.LatLng; zoom: number }, hasta: { center: L.LatLng; zoom: number }, tamano: L.Point, pasos = 24): { center: L.LatLng; zoom: number }[] {
  const crs = L.CRS.EPSG3857
  const a = crs.latLngToPoint(desde.center, desde.zoom)
  const b = crs.latLngToPoint(hasta.center, desde.zoom)
  const w0 = Math.max(tamano.x, tamano.y)
  const w1 = w0 * crs.scale(desde.zoom) / crs.scale(hasta.zoom)
  const u1 = b.distanceTo(a) || 1
  const rho = 1.42
  const r = (i: 0 | 1) => {
    const b0 = (w1 * w1 - w0 * w0 + (i ? -1 : 1) * rho ** 4 * u1 * u1) / (2 * (i ? w1 : w0) * rho * rho * u1)
    const sq = Math.sqrt(b0 * b0 + 1) - b0
    return sq < 1e-9 ? -18 : Math.log(sq)
  }
  const r0 = r(0)
  const largo = (r(1) - r0) / rho
  return Array.from({ length: pasos + 1 }, (_, n) => {
    if (n === pasos) return hasta
    const s = (n / pasos) * largo
    const u = (w0 * (Math.cosh(r0) * Math.tanh(r0 + rho * s) - Math.sinh(r0))) / (rho * rho)
    const w = w0 * (Math.cosh(r0) / Math.cosh(r0 + rho * s))
    return { center: crs.pointToLatLng(a.add(b.subtract(a).multiplyBy(u / u1)), desde.zoom), zoom: desde.zoom + Math.log2(w0 / w) }
  })
}

/** Los cuadros nítidos que se ven en esas vistas, sin repetir. */
export function cuadrosDe(vistas: { center: L.LatLng; zoom: number }[], tamano: L.Point): { z: number; x: number; y: number }[] {
  const vistos = new Map<string, { z: number; x: number; y: number }>()
  for (const v of vistas) {
    const z = Math.max(0, Math.min(17, Math.round(v.zoom)))
    // Un poco más que la pantalla: entre una vista y la siguiente la cámara pasa por lugares intermedios.
    const medio = tamano.multiplyBy((2 ** (z - v.zoom) / 2) * 1.08)
    const c = L.CRS.EPSG3857.latLngToPoint(v.center, z)
    const desde = c.subtract(medio).divideBy(256).floor()
    const hasta = c.add(medio).divideBy(256).floor()
    for (let x = desde.x; x <= hasta.x; x++) for (let y = desde.y; y <= hasta.y; y++) vistos.set(`${z}/${x}/${y}`, { z, x, y })
  }
  return [...vistos.values()]
}

/**
 * Pide de antemano las imágenes de todo un viaje: las del camino y las de la llegada. Antes se pedían sólo
 * las de la llegada, y al alejarse los costados del mapa se veían borrosos hasta que cargaban (Fran, 30/12).
 * Termina cuando cargaron o a los `espera` ms, lo que pase antes; las que falten siguen viniendo.
 */
export function precargarViaje(map: L.Map, desde: { center: L.LatLng; zoom: number }, hasta: { center: L.LatLng; zoom: number }, espera = 900): Promise<void> {
  const tamano = map.getSize()
  const cargas = cuadrosDe(camino(desde, hasta, tamano), tamano).map(({ z, x, y }) => {
    const url = tileEsri(z, y, x)
    const ya = pedidas.get(url)
    if (ya?.complete) return undefined
    const i = ya ?? new Image()
    if (!ya) {
      pedidas.set(url, i)
      i.src = url
    }
    return new Promise<void>((ok) => {
      i.addEventListener('load', () => ok(), { once: true })
      i.addEventListener('error', () => (pedidas.delete(url), ok()), { once: true })
    })
  })
  for (const url of pedidas.keys()) {
    if (pedidas.size <= PEDIDAS_MAX) break
    pedidas.delete(url)
  }
  return Promise.race([Promise.all(cargas).then(() => undefined), new Promise<void>((ok) => setTimeout(ok, espera))])
}
