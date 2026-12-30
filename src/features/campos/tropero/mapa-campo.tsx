import { useEffect, useLayoutEffect, useRef } from 'react'
import L from 'leaflet'
import { puntoAdentro } from '@/features/mapa/punto-adentro'
import 'leaflet/dist/leaflet.css'
import { partesDe, type CampoMapa } from '@/features/mapa/reglas'
import { encuadreDe, ponerSatelite, precargarViaje, quitarMapa } from '@/features/mapa/satelite'
import { VIAJE, recordarCampo, vistaGeneral } from './vista-mapa'
import { dejarFoto, fotoDelAnterior, ponerFoto, pintado, redibujarEnViaje, sinViajes } from './foto-mapa'
import { ICONOS_SVG } from '@/components/tropero/iconos-svg'

const esc = (t: string) => t.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!)

type Potrero = CampoMapa['potreros'][number]
export type Marca = { id: string; tipo: 'molino' | 'laguna' | 'tranquera' | 'manga'; lat: number; lng: number }

const ICONO: Record<Marca['tipo'], string> = { molino: 'Molino', laguna: 'Agua', tranquera: 'Alambrado', manga: 'Manga' }
const svg = (n: string) =>
  `<svg viewBox="0 0 24 24" width="16" height="16" fill="none">${(ICONOS_SVG as Record<string, string>)[n]!.replaceAll('§', ' stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round"').replaceAll('¤', ' fill="currentColor"')}</svg>`

/**
 * El campo sobre el satélite, como en el Figma (1050:2, «satélite y nombres
 * legibles»): los potreros con borde blanco y el nombre grande adentro; cada
 * capa los pinta según lo que cuenta. Sólo mirar y tocar: se dibuja aparte.
 * `margenDerecho` deja lugar a la tarjeta que flota a la derecha.
 */
export function MapaCampo({
  campo,
  elegido,
  onElegir,
  onFondo,
  color,
  dato,
  marcas = [],
  margenDerecho = 0,
  entrando = false,
}: {
  campo: CampoMapa
  elegido: string | null
  onElegir: (id: string) => void
  /** Tocar afuera de los potreros. */
  onFondo?: () => void
  /** Relleno del potrero (null = sin pintar, se ve el satélite). */
  color: (p: Potrero) => string | null
  /** Lo que se lee debajo del nombre. */
  dato: (p: Potrero) => string | null
  /** Molinos, lagunas, tranqueras y mangas del campo. */
  marcas?: Marca[]
  margenDerecho?: number
  /** Viene de «Todos tus campos»: arranca en esa vista y viaja hasta el campo. */
  entrando?: boolean
}) {
  const host = useRef<HTMLDivElement>(null)
  const mapa = useRef<L.Map | null>(null)
  const capa = useRef<L.LayerGroup | null>(null)
  const sombra = useRef<L.Renderer | undefined>(undefined)
  const elegir = useRef(onElegir)
  // El zoom con el campo entero a la vista: los botones de potreros chicos, de ahí para adentro.
  const encuadreRef = useRef({ zoom: 0 })
  const fondo = useRef(onFondo)
  useEffect(() => {
    elegir.current = onElegir
    fondo.current = onFondo
  }, [onElegir, onFondo])

  // Montar una vez por campo, encuadrado en el campo y dejando lugar a la tarjeta. Antes de que la
  // pantalla se pinte (layout): si no, entre un mapa y el otro queda un cuadro vacío.
  useLayoutEffect(() => {
    if (!host.current) return
    const map = L.map(host.current, { fadeAnimation: false, zoomControl: false, attributionControl: true, scrollWheelZoom: true, zoomSnap: 0.25 })
    let vivo = true
    mapa.current = map
    const quitar = ponerSatelite(map)
    // Lo de afuera del campo, apagado: en su capa, porque durante el viaje se apaga de a poco.
    const capaSombra = map.createPane('sombra')
    // Se dibuja más grande que la pantalla: al alejarse (o al correr el mapa), si no, se veía su borde: un
    // recuadro oscuro con los costados claros (Fran, 30/12).
    sombra.current = L.svg({ pane: 'sombra', padding: 1 })
    // Los potreros en su capa: en el viaje van pegados al terreno; los nombres recién al llegar.
    const capaPotreros = map.createPane('potreros')
    capaPotreros.style.transition = 'opacity 420ms cubic-bezier(0.22, 1, 0.36, 1)'
    // Los botones de los potreros chicos, arriba de todo (si no, el sombreado de afuera los tapa).
    // Los nombres arriba de los potreros: debajo, el relleno semitransparente los lavaba (Lau, 14/12).
    const capaNombres = map.createPane('nombres')
    capaNombres.style.zIndex = '630'
    capaNombres.style.pointerEvents = 'none'
    capaNombres.style.transition = capaPotreros.style.transition
    const capaAfuera = map.createPane('afuera')
    capaAfuera.style.zIndex = '640'
    capaAfuera.style.transition = capaPotreros.style.transition
    capa.current = L.layerGroup().addTo(map)
    map.on('click', () => fondo.current?.())
    const puntos = [...partesDe(campo).flat(), ...campo.potreros.flatMap((p) => p.poligono ?? [])]
    // En la compu el mapa ocupa la pantalla y deja lugar arriba a la barra; en el celular es una
    // tarjeta chica: ahí el campo la llena, dejando arriba lugar al botón de volver a todos.
    const relleno = (): L.FitBoundsOptions => {
      const ancho = host.current?.clientWidth ?? 0
      if (ancho < 600) return { paddingTopLeft: [20, 54], paddingBottomRight: [20, 16] }
      const derecha = ancho > 900 ? margenDerecho : 0
      return { paddingTopLeft: [40, 120], paddingBottomRight: [derecha + 40, 70] }
    }
    // Alejarse, como mucho un paso más que el campo entero: más lejos el campo se pierde (Lau, 14/12).
    const limitar = () => {
      if (!puntos.length) return
      const r = relleno()
      const [izq, arriba] = r.paddingTopLeft as [number, number]
      const [der, abajo] = r.paddingBottomRight as [number, number]
      encuadreRef.current.zoom = map.getBoundsZoom(L.latLngBounds(puntos), false, L.point(izq + der, arriba + abajo))
      map.setMinZoom(Math.max(0, encuadreRef.current.zoom - 1))
    }
    const encuadrar = () => {
      // Sin nada dibujado todavía, el satélite de la zona del campo (su localidad) y no un fondo vacío (25/11).
      if (!puntos.length) {
        if (campo.lat != null && campo.lon != null) map.setView([campo.lat, campo.lon], 13, { animate: false })
        // Ni dibujo ni localidad: la provincia de Buenos Aires de lejos, nunca un recuadro vacío.
        else map.setView([-36.6, -60.2], 6, { animate: false })
        return
      }
      map.fitBounds(L.latLngBounds(puntos), relleno())
      limitar()
    }
    // Con otro mapa recién desarmado (todos los campos u otro campo) arranca donde estaba ése.
    const foto = fotoDelAnterior(campo.id)
    const desde = foto?.vista ?? (entrando && !sinViajes() ? vistaGeneral() : null)
    if (desde && puntos.length) {
      // El viaje: desde donde estaba la vista general hasta el campo, en un solo movimiento.
      // Los recuadros viajan con el terreno; los nombres y los botones, que de lejos se pisan, recién al llegar (Lau, 14/12).
      capaSombra.style.opacity = '0'
      capaPotreros.style.opacity = '0'
      capaAfuera.style.opacity = '0'
      capaNombres.style.opacity = '0'
      map.setView([desde.lat, desde.lng], desde.zoom, { animate: false })
      if (foto) ponerFoto(map, foto)
      const dejarDeRedibujar = redibujarEnViaje(map)
      requestAnimationFrame(() => (capaPotreros.style.opacity = '1'))
      const destino = L.latLngBounds(puntos)
      const r = relleno()
      const llegada = encuadreDe(map, destino, r)
      // Hasta llegar, ningún potrero chico saca su línea al costado.
      encuadreRef.current.zoom = Infinity
      // Pide las imágenes de todo el camino, no sólo las de la llegada: si no, al pasar los costados se ven
      // borrosos. Mientras tanto se ve la foto del mapa anterior.
      const imagenes = precargarViaje(map, { center: map.getCenter(), zoom: map.getZoom() }, llegada)
      void Promise.all([imagenes, pintado()]).then(() => {
        if (!vivo) return
        map.once('moveend', () => {
          dejarDeRedibujar()
          capaAfuera.style.opacity = '1'
          capaNombres.style.opacity = '1'
          limitar()
        })
        capaSombra.style.transition = `opacity ${VIAJE}s ease-in`
        capaSombra.style.opacity = '1'
        map.flyTo(llegada.center, llegada.zoom, { duration: VIAJE, easeLinearity: 0.1 })
      })
    } else encuadrar()
    // Dónde quedó: la vuelta a «Todos tus campos» arranca acá.
    let vuelta: ReturnType<typeof setTimeout> | undefined
    map.on('moveend', () => {
      const m = map.getCenter()
      recordarCampo(campo.id, { lat: m.lat, lng: m.lng, zoom: map.getZoom() })
      // Quieto acá, se deja lista la vuelta a «Todos tus campos».
      clearTimeout(vuelta)
      vuelta = setTimeout(() => {
        const g = vistaGeneral()
        if (g && vivo) void precargarViaje(map, { center: map.getCenter(), zoom: map.getZoom() }, { center: L.latLng(g.lat, g.lng), zoom: g.zoom })
      }, 700)
    })
    let ancho = host.current.clientWidth
    const ro = new ResizeObserver(() => {
      map.invalidateSize()
      if (host.current && Math.abs(host.current.clientWidth - ancho) > 4) {
        ancho = host.current.clientWidth
        encuadrar()
      }
    })
    ro.observe(host.current)
    return () => {
      vivo = false
      clearTimeout(vuelta)
      dejarFoto(map, campo.id)
      ro.disconnect()
      map.off()
      map.stop()
      quitar()
      quitarMapa(map)
      mapa.current = null
    }
  }, [campo.id]) // eslint-disable-line react-hooks/exhaustive-deps

  // Los potreros (cambian con la capa y la elección).
  useEffect(() => {
    const g = capa.current
    if (!g) return
    g.clearLayers()
    if (campo.contorno) {
      // Afuera del campo, apagado: lo que importa es lo de adentro.
      const mundo: L.LatLngExpression[] = [
        [-89, -179],
        [-89, 179],
        [89, 179],
        [89, -179],
      ]
      const partes = partesDe(campo)
      L.polygon([mundo, ...partes], { pane: 'sombra', renderer: sombra.current, stroke: false, fillColor: '#131b16', fillOpacity: 0.5, interactive: false }).addTo(g)
      for (const parte of partes) L.polygon(parte, { pane: 'potreros', color: '#fbfaf6', weight: 2.5, opacity: 0.9, fill: false, interactive: false }).addTo(g)
    }
    // Los nombres de potreros chicos se pisan: el que no entra en su potrero o choca con
    // uno ya puesto (de mayor a menor) se esconde hasta acercarse. El potrero sigue
    // tocándose; el nombre del elegido se ve siempre.
    const nombres: { id: string; nombre: string; dato: string | null; color: string | null; el: () => HTMLElement | undefined; area: number; si: boolean; poligono: L.LatLng[] }[] = []
    for (const p of campo.potreros) {
      if (!p.poligono) continue
      const si = p.id === elegido
      // Con uno elegido, los demás se apagan: el elegido se lee solo.
      const otro = !!elegido && !si
      const c = color(p)
      if (si) L.polygon(p.poligono, { pane: 'potreros', color: '#131b16', weight: 12, opacity: 0.45, fill: false, interactive: false }).addTo(g)
      const pol = L.polygon(p.poligono, {
        pane: 'potreros',
        color: '#fbfaf6',
        weight: si ? 5 : 1.75,
        opacity: otro ? 0.55 : 1,
        fillColor: otro ? '#131b16' : (c ?? '#131b16'),
        fillOpacity: otro ? 0.45 : c ? (si ? 0.85 : 0.5) : si ? 0.18 : 0,
      }).addTo(g)
      pol.on('click', (e) => {
        L.DomEvent.stopPropagation(e)
        elegir.current(p.id)
      })
      const d = dato(p)
      pol
        .bindTooltip(`<b>${esc(p.nombre)}</b>${d ? `<span>${esc(d)}</span>` : ''}`, { pane: 'nombres', permanent: true, direction: 'center', className: si ? 'tropero-nombre tropero-nombre--si' : otro ? 'tropero-nombre tropero-nombre--otro' : 'tropero-nombre' })
        .openTooltip(puntoAdentro(p.poligono as [number, number][]))
      const b = pol.getBounds()
      nombres.push({ id: p.id, nombre: p.nombre, dato: d ?? null, color: c ?? null, el: () => pol.getTooltip()?.getElement(), area: (b.getNorth() - b.getSouth()) * (b.getEast() - b.getWest()), si, poligono: (pol.getLatLngs() as L.LatLng[][])[0] ?? [] })
      if (si) pol.bringToFront()
    }
    const map = mapa.current
    // Los que no entran (muestra C, Lau 14/12): en una columna al costado del campo, cada uno
    // con su línea hasta el potrero y con forma de botón, para tocarlos sin acercar.
    const afuera = L.layerGroup().addTo(g)
    const acomodar = () => {
      afuera.clearLayers()
      const puestos: DOMRect[] = []
      const chicos: typeof nombres = []
      for (const n of [...nombres].sort((a, b) => Number(b.si) - Number(a.si) || b.area - a.area)) {
        const el = n.el()
        if (!el) continue
        el.classList.remove('tropero-nombre--oculto', 'tropero-nombre--corto', 'tropero-nombre--chico')
        // Lo que ocupa el potrero en pantalla.
        const pts = map ? n.poligono.map((ll) => map.latLngToContainerPoint(ll)) : []
        const areaPx = Math.abs(pts.reduce((t, p, i) => t + p.x * pts[(i + 1) % pts.length]!.y - pts[(i + 1) % pts.length]!.x * p.y, 0)) / 2
        const nombre = el.querySelector('b')?.getBoundingClientRect()
        // Muy chico (Lau, 14/12): ni el nombre solo entra. Sólo ésos salen al costado; los demás quedan adentro.
        const muyChico = pts.length > 2 && !!nombre && areaPx < nombre.width * nombre.height * 1.4
        if (muyChico) {
          el.classList.add('tropero-nombre--oculto')
          chicos.push(n)
          continue
        }
        const choca = (r: DOMRect) => puestos.some((q) => r.left < q.right + 2 && r.right > q.left - 2 && r.top < q.bottom + 2 && r.bottom > q.top - 2)
        let r = el.getBoundingClientRect()
        // Si con las hectáreas no entra o se pisa, sólo el nombre.
        if (choca(r) || areaPx < r.width * r.height * 2.2) {
          el.classList.add('tropero-nombre--corto')
          r = el.getBoundingClientRect()
        }
        // Si aun así se pisa, letra más chica, todavía adentro.
        if (choca(r)) {
          el.classList.add('tropero-nombre--chico')
          r = el.getBoundingClientRect()
        }
        if (choca(r) && !n.si) {
          // Se pisa aun con sólo el nombre: también va al costado (si queda lugar).
          el.classList.add('tropero-nombre--oculto')
          chicos.push(n)
        } else puestos.push(r)
      }
      // Al costado sólo con el campo encuadrado o más cerca, y como mucho 5: alejado, las líneas
      // cruzan todo y no ayudan (Lau, 14/12). Acercando, aparecen.
      if (!map || chicos.length > 5 || map.getZoom() < encuadreRef.current.zoom - 0.25) return
      if (!map || !chicos.length) return
      const tam = map.getSize()
      const todos = nombres.flatMap((n) => n.poligono.map((ll) => map.latLngToContainerPoint(ll)))
      const izq = Math.min(...todos.map((p) => p.x))
      const der = Math.max(...todos.map((p) => p.x))
      const ALTO = 40
      const ancho = (n: (typeof nombres)[number]) => Math.round(34 + n.nombre.length * 9 + (n.dato ? n.dato.length * 6.6 + 8 : 0))
      const mas = Math.max(...chicos.map(ancho))
      // A la izquierda del campo; si no entra en la pantalla, a la derecha.
      const lado = izq - 28 - mas >= 8 ? -1 : 1
      const x = lado < 0 ? izq - 28 : Math.min(der + 28, tam.x - 8 - mas)
      const centro = (n: (typeof nombres)[number]) => map.latLngToContainerPoint(L.latLngBounds(n.poligono).getCenter())
      const orden = chicos.map((n) => ({ n, c: centro(n) })).sort((a, b) => a.c.y - b.c.y)
      // En columna, sin pisarse, centrada en los potreros que nombra.
      const medio = orden.reduce((t, o) => t + o.c.y, 0) / orden.length
      let y = Math.max(8 + ALTO / 2, Math.min(tam.y - 8 - (orden.length - 0.5) * (ALTO + 8), medio - ((orden.length - 1) * (ALTO + 8)) / 2))
      for (const { n, c } of orden) {
        const w = ancho(n)
        const cx = lado < 0 ? x - w / 2 : x + w / 2
        L.polyline([map.containerPointToLatLng([c.x, c.y]), map.containerPointToLatLng([x, y])], { pane: 'potreros', color: '#fbfaf6', weight: 1.5, opacity: 0.9, interactive: false }).addTo(afuera)
        L.circleMarker(map.containerPointToLatLng([c.x, c.y]), { pane: 'potreros', radius: 3.5, stroke: false, fillColor: '#fbfaf6', fillOpacity: 1, interactive: false }).addTo(afuera)
        const html = `<span class="tropero-afuera__color" style="background:${n.color ?? 'transparent'}"></span><b>${esc(n.nombre)}</b>${n.dato ? `<small>${esc(n.dato)}</small>` : ''}`
        L.marker(map.containerPointToLatLng([cx, y]), { pane: 'afuera', keyboard: true, title: `Elegir ${n.nombre}`, icon: L.divIcon({ className: n.si ? 'tropero-afuera tropero-afuera--si' : 'tropero-afuera', html, iconSize: [w, ALTO], iconAnchor: [w / 2, ALTO / 2] }) })
          .on('click', (e) => {
            L.DomEvent.stopPropagation(e)
            elegir.current(n.id)
          })
          .addTo(afuera)
        y += ALTO + 8
      }
    }
    // Después de que el mapa ubica los nombres (al terminar de moverse o de acercarse).
    let cuadro = 0
    const programar = () => {
      cancelAnimationFrame(cuadro)
      cuadro = requestAnimationFrame(acomodar)
    }
    programar()
    map?.on('zoomend moveend', programar)
    for (const m of marcas)
      L.marker([m.lat, m.lng], {
        pane: 'potreros',
        interactive: false,
        icon: L.divIcon({ className: 'tropero-marca', html: `<span title="${m.tipo}">${svg(ICONO[m.tipo])}</span>`, iconSize: [28, 28], iconAnchor: [14, 14] }),
      }).addTo(g)
    return () => {
      cancelAnimationFrame(cuadro)
      map?.off('zoomend moveend', programar)
    }
  }, [campo, elegido, color, dato, marcas])

  return <div ref={host} className="size-full bg-tinta" role="group" aria-label={`Mapa de ${campo.nombre}`} />
}
