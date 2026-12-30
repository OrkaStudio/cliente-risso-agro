import { useEffect, useLayoutEffect, useRef } from 'react'
import L from 'leaflet'
import 'leaflet/dist/leaflet.css'
import { partesDe, type CampoMapa } from '@/features/mapa/reglas'
import { encuadreDe, ponerSatelite, precargarViaje, quitarMapa } from '@/features/mapa/satelite'
import { VIAJE, recordarGeneral, vistaDeCampo } from './vista-mapa'
import { TODOS, dejarFoto, fotoDelAnterior, ponerFoto, pintado, redibujarEnViaje, sinViajes } from './foto-mapa'

const esc = (t: string) => t.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!)

export type CampoEnMapa = { campo: CampoMapa; letra: string; color: string }

/** Los límites de un campo: su borde o, si todavía no lo tiene, un recuadro chico en su pueblo. */
function limites(c: CampoMapa): L.LatLngBounds | null {
  if (c.contorno?.length) return L.latLngBounds(partesDe(c).flat())
  if (c.lat != null && c.lon != null) return L.latLngBounds([c.lat - 0.012, c.lon - 0.018], [c.lat + 0.012, c.lon + 0.018])
  return null
}

/**
 * Todos los campos sobre el satélite, como vista central de Campos (Lau, 09/11):
 * - cada campo con su borde, su color y su etiqueta encima; si dos etiquetas se
 *   pisan, se achican y se corren apenas, sin separarse de su campo (13/12);
 * - tocar un campo hace zoom hasta él y recién ahí se abre (`onElegir`);
 * - al volver de un campo (`desde`), arranca encuadrado en él y se aleja hasta
 *   ver todos: el mismo viaje, al revés.
 */
export function MapaCampos({ campos, onElegir, margenDerecho = 0, desde = null }: { campos: CampoEnMapa[]; onElegir: (id: string) => void; margenDerecho?: number; desde?: string | null }) {
  const host = useRef<HTMLDivElement>(null)
  const elegir = useRef(onElegir)
  useEffect(() => {
    elegir.current = onElegir
  }, [onElegir])

  const clave = campos.map((c) => c.campo.id).join(',')
  // Antes de que la pantalla se pinte (layout): si no, entre un mapa y el otro queda un cuadro vacío.
  useLayoutEffect(() => {
    if (!host.current) return
    const map = L.map(host.current, { fadeAnimation: false, zoomControl: false, attributionControl: true, scrollWheelZoom: true, zoomSnap: 0.25 })
    let vivo = true
    const quitar = ponerSatelite(map)
    // Los bordes van en su propia capa: en el viaje van pegados al terreno, redibujados en cada cuadro
    // (estirados se veían como una mancha borrosa, Lau 09/11).
    const capaFormas = map.createPane('formas')
    capaFormas.style.transition = 'opacity 260ms ease'
    const formas = L.layerGroup().addTo(map)
    const etiquetas = L.layerGroup().addTo(map)
    // La tarjeta flota sobre el mapa desde el ancho «lg» (1024 px): ahí los campos se encuadran a su izquierda.
    const margen = () => (window.innerWidth >= 1024 ? margenDerecho : 0)
    const opciones = (): L.FitBoundsOptions => ({ paddingTopLeft: [70, 70], paddingBottomRight: [margen() + 70, 70], maxZoom: 15 })
    let viajando = false
    const timers: ReturnType<typeof setTimeout>[] = []

    // Entrar a un campo: la cámara viaja hasta él y, al llegar, se abre.
    // Entrar a un campo: se guarda dónde está la cámara y se abre; el mapa del campo arranca
    // en esta misma vista (sin parpadeo: el satélite ya está cargado) y hace el viaje él.
    const entrar = (c: CampoMapa) => {
      if (viajando) return
      viajando = true
      const m = map.getCenter()
      recordarGeneral({ lat: m.lat, lng: m.lng, zoom: map.getZoom() })
      elegir.current(c.id)
    }

    const todos = campos.map((x) => ({ ...x, b: limites(x.campo) })).filter((x): x is CampoEnMapa & { b: L.LatLngBounds } => !!x.b)
    for (const { campo, color, b } of todos) {
      for (const p of campo.potreros) if (p.poligono) L.polygon(p.poligono, { pane: 'formas', color: '#fbfaf6', weight: 1, opacity: 0.7, fill: false, interactive: false }).addTo(formas)
      if (campo.contorno?.length) {
        // Un campo de varias partes separadas: todas con su color, y cualquiera entra al campo.
        for (const parte of partesDe(campo)) {
          const borde = L.polygon(parte, { pane: 'formas', color, weight: 3, opacity: 1, fillColor: color, fillOpacity: 0.18 }).addTo(formas)
          borde.on('click', () => entrar(campo))
        }
      } else {
        L.circleMarker(b.getCenter(), { pane: 'formas', radius: 7, color: '#fbfaf6', weight: 2, fillColor: color, fillOpacity: 1 }).addTo(formas).on('click', () => entrar(campo))
      }
    }

    // Las etiquetas, cada una encima de su campo (Lau, 13/12, muestra E): el nombre nunca se
    // separa de su campo. Si alguna choca, se achican todas; si aun así choca, se corre apenas
    // arriba o abajo de la otra, sin dejar su campo.
    const ponerEtiquetas = () => {
      if (viajando || !host.current) return
      etiquetas.clearLayers()
      const H = host.current.clientHeight
      const ocupado: { x0: number; x1: number; y0: number; y1: number }[] = []
      const contra = (r: { x0: number; x1: number; y0: number; y1: number }, m: number) => ocupado.find((o) => r.x0 < o.x1 + m && o.x0 < r.x1 + m && r.y0 < o.y1 + m && o.y0 < r.y1 + m)
      const orden = [...todos].sort((a, b) => map.latLngToContainerPoint(a.b.getCenter()).y - map.latLngToContainerPoint(b.b.getCenter()).y)
      // Todas del mismo tamaño (Lau, 14/12: una grande al lado de una chica se veía desparejo):
      // si dos se pisan a tamaño normal, se achican todas.
      const normales = orden.map((t) => {
        const p = map.latLngToContainerPoint(t.b.getCenter())
        const w = Math.round(48 + t.campo.nombre.length * 8.8)
        return { x0: p.x - w / 2, x1: p.x + w / 2, y0: p.y - 18, y1: p.y + 18 }
      })
      const chica = normales.some((a, i) => normales.some((b, j) => j > i && a.x0 < b.x1 + 4 && b.x0 < a.x1 + 4 && a.y0 < b.y1 + 4 && b.y0 < a.y1 + 4))
      for (const t of orden) {
        const p = map.latLngToContainerPoint(t.b.getCenter())
        const caja = (chica: boolean, cy = p.y) => {
          const w = chica ? Math.round(30 + t.campo.nombre.length * 7.4) : Math.round(48 + t.campo.nombre.length * 8.8)
          const h = chica ? 26 : 36
          return { x0: p.x - w / 2, x1: p.x + w / 2, y0: cy - h / 2, y1: cy + h / 2, w, h, cy }
        }
        let r = caja(chica)
        // Se corre de a una etiqueta (arriba o abajo, según de qué lado está su campo) hasta quedar libre.
        let otra = contra(r, 2)
        const arriba = !!otra && p.y < (otra.y0 + otra.y1) / 2
        for (let i = 0; otra && i < todos.length; i++) {
          const cy = arriba ? otra.y0 - r.h / 2 - 3 : otra.y1 + r.h / 2 + 3
          r = caja(true, Math.min(H - r.h / 2 - 4, Math.max(r.h / 2 + 4, cy)))
          otra = contra(r, 2)
        }
        ocupado.push(r)
        const html = `<b><i style="background:${t.color}">${esc(t.letra)}</i>${esc(t.campo.nombre)}</b>`
        L.marker(map.containerPointToLatLng([p.x, r.cy]), { icon: L.divIcon({ className: chica ? 'tropero-campo tropero-campo--pin tropero-campo--chica' : 'tropero-campo tropero-campo--pin', html, iconSize: [r.w, r.h], iconAnchor: [r.w / 2, r.h / 2] }), keyboard: false, riseOnHover: true })
          .addTo(etiquetas)
          .on('click', () => entrar(t.campo))
      }
    }
    map.on('zoomend moveend', ponerEtiquetas)
    map.on('moveend', () => {
      if (viajando) return
      const m = map.getCenter()
      recordarGeneral({ lat: m.lat, lng: m.lng, zoom: map.getZoom() })
    })

    const todo = todos.length ? todos.reduce((acc, t) => acc.extend(t.b), L.latLngBounds(todos[0]!.b.getSouthWest(), todos[0]!.b.getNorthEast())) : null
    const encuadrar = () => todo && map.fitBounds(todo, opciones())
    // Volviendo de un campo: arranca en él y se aleja hasta ver todos (el zoom al revés).
    const de = desde && !sinViajes() ? todos.find((t) => t.campo.id === desde) : null
    if (de && todo) {
      // Arranca cerca del campo, pero no tan cerca: con un salto más corto el satélite llega a cargar
      // mientras se aleja (de muy cerca quedaban cuadros grises).
      // En viaje desde antes de mover la cámara: las etiquetas recién aparecen al llegar.
      viajando = true
      capaFormas.style.opacity = '0'
      requestAnimationFrame(() => (capaFormas.style.opacity = '1'))
      const foto = fotoDelAnterior(TODOS)
      const v = foto?.vista ?? vistaDeCampo(de.campo.id)
      if (v) map.setView([v.lat, v.lng], v.zoom, { animate: false })
      else map.fitBounds(de.b, { ...opciones(), maxZoom: 16 })
      if (foto) ponerFoto(map, foto)
      const dejarDeRedibujar = redibujarEnViaje(map)
      map.once('moveend', () => {
        viajando = false
        dejarDeRedibujar()
        ponerEtiquetas()
      })
      // Antes de alejarse, pide las imágenes de todo el camino: así los costados no se ven borrosos.
      const llegada = encuadreDe(map, todo, opciones())
      const imagenes = precargarViaje(map, { center: map.getCenter(), zoom: map.getZoom() }, llegada)
      void Promise.all([imagenes, pintado()]).then(() => {
        if (vivo) map.flyTo(llegada.center, llegada.zoom, { duration: VIAJE, easeLinearity: 0.1 })
      })
    } else encuadrar()
    ponerEtiquetas()

    let ancho = host.current.clientWidth
    const ro = new ResizeObserver(() => {
      map.invalidateSize()
      // Sólo si cambió el ancho de verdad (no en medio del viaje).
      if (!viajando && host.current && Math.abs(host.current.clientWidth - ancho) > 4) {
        ancho = host.current.clientWidth
        encuadrar()
      }
    })
    ro.observe(host.current)
    return () => {
      vivo = false
      dejarFoto(map, TODOS)
      timers.forEach(clearTimeout)
      ro.disconnect()
      map.off()
      map.stop()
      quitar()
      quitarMapa(map)
    }
  }, [clave]) // eslint-disable-line react-hooks/exhaustive-deps

  return <div ref={host} className="size-full bg-tinta" role="group" aria-label="Mapa de todos tus campos" />
}
