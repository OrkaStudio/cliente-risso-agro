import { forwardRef, useEffect, useImperativeHandle, useRef } from 'react'
import L from 'leaflet'
import 'leaflet/dist/leaflet.css'
import '@geoman-io/leaflet-geoman-free/dist/leaflet-geoman.css'
// Geoman usa el global `L`: se expone y el plugin se carga después (ver
// campo-mapa-real.tsx, mismo motivo).
if (typeof window !== 'undefined') (window as unknown as { L: typeof L }).L = L
await import('@geoman-io/leaflet-geoman-free')
import { cn } from '@/lib/utils'
import { hectareasDe, type LatLng, type PotreroMapa } from './reglas'
import { ponerSatelite, quitarMapa } from './satelite'

// Colores de Troppero (Leaflet dibuja en SVG: no lee las clases de Tailwind).
const TERRACOTA = '#b85c2e'
const TRIGO = '#ecc46a'
const HUESO = '#fbfaf6'
const TINTA = '#131b16'
/** Cada potrero con el color de lo que tiene (el mismo lenguaje que el ejemplo). */
const COLOR: Record<NonNullable<PotreroMapa['tipo']>, { fill: string; op: number }> = {
  hacienda: { fill: TERRACOTA, op: 0.62 },
  sembrado: { fill: TRIGO, op: 0.66 },
  descanso: { fill: '#e3ecdf', op: 0.6 },
  vacio: { fill: HUESO, op: 0.45 },
}

export type ModoMapa = 'mirar' | 'tocar' | 'borde' | 'ajustar' | 'potrero' | 'linea'

/** La guía animada sobre el mapa: dónde y qué gesto hacer. Sin `en`, va al centro. */
export type Guia = { tipo: 'tocar' | 'arrastrar'; en?: LatLng; texto?: string }

export type MapaTutorialApi = {
  /** Saca el último punto del dibujo en curso. */
  deshacer: () => void
  /** Borra el dibujo en curso y arranca de nuevo. */
  reiniciar: () => void
  irA: (lat: number, lon: number, zoom?: number) => void
  encuadrar: (p: LatLng[]) => void
  /** Dónde cae un punto del mapa en pantalla, relativo al mapa (null si no está montado). */
  aPantalla: (p: LatLng) => { x: number; y: number } | null
}

const ring = (l: L.Polygon): LatLng[] => (l.getLatLngs()[0] as L.LatLng[]).map((p) => [p.lat, p.lng] as LatLng)

/**
 * El mapa satelital del tutorial (página 35, «Tutorial · …»): el borde del
 * campo, los potreros ya ubicados con su nombre, y el dibujo en curso.
 * Se dibuja tocando cada esquina; para cerrar, se toca el primer punto.
 */
/** Estable: un `[]` nuevo en cada render volvería a dibujar todo. */
const SIN_PARTES: LatLng[][] = []

export const MapaTutorial = forwardRef<
  MapaTutorialApi,
  {
    centro: { lat: number; lon: number; zoom: number }
    contorno: LatLng[] | null
    /** Las partes separadas del mismo campo (varias partidas, 07/12): se ven igual que el borde. */
    otrasPartes?: LatLng[][]
    /** Con varias partes: el nombre de cada una sobre el mapa («Parte 1 · 120 ha»), en orden. */
    nombresPartes?: string[] | null
    potreros: PotreroMapa[]
    /** El que se está asignando: va lleno en terracota. */
    borrador?: LatLng[] | null
    borradorNombre?: string
    borradorQue?: string
    /** Qué va a tener el potrero dibujado: lo pinta de ese color. Sin tipo, sólo el contorno. */
    borradorTipo?: PotreroMapa['tipo']
    /** Al corregir viene un acercamiento: los puntos esperan a que termine (si no, aparecen y se corren). */
    encuadreEnCamino?: boolean
    /** Lo de afuera del borde se apaga: la vista va al campo. */
    foco?: boolean
    /** Compu: lo que dice la pastilla que sigue al mouse mientras se dibuja. */
    pistaCursor?: string
    /** Dónde arranca el mapa (el pueblo del alta), marcado con su nombre. */
    pueblo?: { lat: number; lon: number; nombre: string } | null
    modo: ModoMapa
    onDibujo?: (p: LatLng[]) => void
    onPuntos?: (n: number) => void
    onAjuste?: (p: LatLng[]) => void
    /** Mientras se arrastra un punto, el borde como va quedando (null al soltar): las hectáreas se ven en vivo (Lau, 14/12). */
    onAjustando?: (p: LatLng[] | null) => void
    /** Modo «tocar»: el punto donde tocó (para buscar la parcela). */
    onToque?: (lat: number, lng: number) => void
    /** Una parcela propuesta (catastro), en trigo, esperando confirmación. */
    candidato?: LatLng[] | LatLng[][] | null
    /** Las partidas que forman el candidato, con su línea fina (varias partidas, 07/12). */
    partes?: LatLng[][] | null
    guia?: Guia | null
    /** Modo «ajustar»: el dibujo que se corrige (sin esto, el borde del campo). */
    editable?: LatLng[] | null
    /** Potreros que no se pintan (el que se corrige o se divide va aparte). */
    ocultos?: string[]
    /** Las partes de una división, cada una con su nombre. */
    piezas?: { poligono: LatLng[]; nombre: string; que?: string }[]
    /** El potrero elegido: borde grueso. */
    elegido?: string | null
    /** Lo que tapa una tarjeta encima del mapa (px): el encuadre lo deja libre. */
    relleno?: { derecha?: number; abajo?: number }
    /** Modo «linea»: los puntos marcados hasta ahora. */
    onLinea?: (p: LatLng[]) => void
    /** La persona arrastró el mapa (no cuenta cuando lo mueve la app). */
    onArrastre?: () => void
    /** Cualquier movimiento o zoom: lo que se ubica sobre el mapa se vuelve a medir. */
    onMovio?: () => void
    className?: string
  }
>(function MapaTutorial(
  {
    centro,
    contorno,
    otrasPartes = SIN_PARTES,
    nombresPartes,
    potreros,
    borrador,
    borradorNombre,
    borradorQue,
    borradorTipo,
    encuadreEnCamino,
    foco,
    pistaCursor,
    pueblo,
    modo,
    onDibujo,
    onPuntos,
    onAjuste,
    onAjustando,
    onToque,
    candidato,
    partes,
    guia,
    editable,
    ocultos,
    piezas,
    elegido,
    onLinea,
    onArrastre,
    onMovio,
    relleno,
    className,
  },
  api,
) {
  const host = useRef<HTMLDivElement>(null)
  const mapa = useRef<L.Map | null>(null)
  // Qué se está corrigiendo ahora (campo o potrero), para no esperar de nuevo tras cada punto movido.
  const ajusteVivo = useRef<string | null>(null)
  const capas = useRef<L.LayerGroup | null>(null)
  const cb = useRef({ onDibujo, onPuntos, onAjuste, onAjustando, onToque, onLinea, onArrastre, onMovio })
  cb.current = { onDibujo, onPuntos, onAjuste, onAjustando, onToque, onLinea, onArrastre, onMovio }
  const modoRef = useRef(modo)
  modoRef.current = modo
  const contar = useRef<(n: number, primero?: L.LatLng) => void>(() => {})
  const cursor = useRef<HTMLDivElement>(null)
  const cerrar = useRef<HTMLDivElement>(null)
  const margen = (): L.FitBoundsOptions => {
    // En una pantalla angosta, menos aire: el campo se ve más grande.
    const aire = (host.current?.clientWidth ?? 1000) < 600 ? 20 : 48
    return {
      paddingTopLeft: [aire, relleno ? 64 : aire],
      paddingBottomRight: [aire + (relleno?.derecha ?? 0), aire + (relleno?.abajo ?? 0)],
    }
  }

  // Montar una sola vez.
  useEffect(() => {
    if (!host.current || mapa.current) return
    const map = L.map(host.current, {
      center: [centro.lat, centro.lon],
      zoom: centro.zoom,
      zoomControl: false,
      zoomSnap: 0.5,
      wheelPxPerZoomLevel: 120,
    })
    mapa.current = map
    // Algunos pasos montan el mapa de nuevo: si ya hay borde, arranca encuadrado en él.
    if (contorno) map.fitBounds(L.latLngBounds([...contorno, ...otrasPartes.flat()]), margen())
    const quitarSatelite = ponerSatelite(map)
    // Con una tarjeta a la derecha, el zoom va a la izquierda: abajo a la derecha quedaba tapado.
    L.control.zoom({ position: relleno?.derecha ? 'bottomleft' : 'bottomright' }).addTo(map)
    capas.current = L.layerGroup().addTo(map)
    map.pm.setLang('es')
    map.pm.setGlobalOptions({
      snappable: true,
      snapDistance: 24,
      allowSelfIntersection: false,
      templineStyle: { color: TRIGO, weight: 3, dashArray: '8 7' },
      hintlineStyle: { color: TRIGO, weight: 2, dashArray: '4 6' },
      pathOptions: { color: TERRACOTA, weight: 3, fillColor: TERRACOTA, fillOpacity: 0.12 },
    })
    // «Cerrá acá»: con 3 esquinas o más, el primer punto late para cerrar el
    // dibujo. Va en HTML encima del mapa, no como capa: una capa agregada
    // mientras Geoman dibuja hacía que se perdiera el clic de cierre.
    let primerPunto: L.LatLng | null = null
    const ubicarCierre = () => {
      const el = cerrar.current
      if (!el) return
      if (!primerPunto) {
        el.style.display = 'none'
        return
      }
      const pt = map.latLngToContainerPoint(primerPunto)
      el.style.display = ''
      el.style.transform = `translate(${pt.x}px, ${pt.y}px)`
    }
    map.on('move zoom', ubicarCierre)
    map.on('move zoom', () => cb.current.onMovio?.())
    map.on('dragend', () => cb.current.onArrastre?.())
    contar.current = (n, primero) => {
      // La línea de una división no se cierra: no lleva «Cerrá acá».
      primerPunto = n >= 3 && primero && modoRef.current !== 'linea' ? primero : null
      ubicarCierre()
      cb.current.onPuntos?.(n)
    }
    map.on('pm:drawstart', (e: { workingLayer: L.Layer }) => {
      contar.current(0)
      e.workingLayer.on('pm:vertexadded', () => {
        const ll = (e.workingLayer as L.Polyline).getLatLngs() as L.LatLng[]
        contar.current(ll.length, ll[0])
        if (modoRef.current === 'linea') cb.current.onLinea?.(ll.map((p) => [p.lat, p.lng] as LatLng))
      })
    })
    map.on('pm:drawend', () => contar.current(0))
    // La pastilla que acompaña al mouse (sólo con mouse: en el celular no hay cursor).
    map.on('mousemove', (e: L.LeafletMouseEvent) => {
      const el = cursor.current
      if (el) el.style.transform = `translate(${e.containerPoint.x + 18}px, ${e.containerPoint.y + 20}px)`
    })
    map.on('mouseout', () => cursor.current?.style.setProperty('opacity', '0'))
    map.on('mouseover', () => cursor.current?.style.removeProperty('opacity'))
    map.on('click', (e: L.LeafletMouseEvent) => {
      if (modoRef.current === 'tocar') cb.current.onToque?.(e.latlng.lat, e.latlng.lng)
    })
    map.on('pm:create', (e: { layer: L.Layer; shape?: string }) => {
      // Una línea que Geoman cierra sola (tocar su último punto) no es un dibujo.
      if (e.shape === 'Line') {
        map.removeLayer(e.layer)
        if (modoRef.current === 'linea') {
          map.pm.enableDraw('Line', { finishOn: null, tooltips: false })
          cb.current.onLinea?.([])
        }
        return
      }
      const p = ring(e.layer as L.Polygon)
      map.removeLayer(e.layer)
      cb.current.onDibujo?.(p)
    })
    const ro = new ResizeObserver(() => map.invalidateSize())
    ro.observe(host.current)
    return () => {
      ro.disconnect()
      quitarSatelite()
      quitarMapa(map)
      mapa.current = null
    }
    // El centro inicial se usa una vez; después se mueve con `irA`.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  // Lo dibujado: borde, potreros ubicados y el borrador.
  useEffect(() => {
    const g = capas.current
    if (!g) return
    g.clearLayers()
    // Las etiquetas de potreros y piezas, con su tamaño: las de los chicos ceden si se pisan (Lau, 15/12).
    const etiquetas: { l: L.Polygon; ha: number }[] = []
    if (contorno && foco) {
      // El mundo con un agujero del tamaño del campo.
      const mundo: LatLng[] = [
        [-89, -179],
        [-89, 179],
        [89, 179],
        [89, -179],
      ]
      L.polygon([mundo, contorno, ...otrasPartes], { stroke: false, fillColor: TINTA, fillOpacity: 0.62, interactive: false, snapIgnore: true, pmIgnore: true } as L.PolylineOptions).addTo(g)
    }
    // Con varias partes, cada una lleva su nombre: así se sabe cuál es cuál en la tarjeta.
    const nombrar = (l: L.Polygon, i: number) =>
      nombresPartes?.[i] &&
      l.bindTooltip(nombresPartes[i]!, { permanent: true, direction: 'center', className: 'tropero-etiqueta' })
    if (contorno && (modo !== 'ajustar' || editable)) {
      const l = L.polygon(contorno, {
        color: TERRACOTA,
        weight: 3,
        fillColor: TERRACOTA,
        fillOpacity: potreros.some((p) => p.poligono) || foco ? 0 : 0.14,
        interactive: false,
      }).addTo(g)
      nombrar(l, 0)
    }
    // Las otras partes no se ajustan con los puntos (salen del catastro o se dibujaron aparte): se ven siempre.
    for (const [i, parte] of (contorno ? otrasPartes : []).entries()) {
      const l = L.polygon(parte, {
        color: TERRACOTA,
        weight: 3,
        fillColor: TERRACOTA,
        fillOpacity: potreros.some((p) => p.poligono) || foco ? 0 : 0.14,
        interactive: false,
      }).addTo(g)
      nombrar(l, i + 1)
    }
    for (const p of potreros) {
      // El que se está mostrando como borrador va una sola vez, con su etiqueta.
      if (!p.poligono || p.poligono === borrador || ocultos?.includes(p.id)) continue
      const c = COLOR[p.tipo ?? 'vacio']
      const si = p.id === elegido
      const lp = L.polygon(p.poligono, { color: si ? TRIGO : HUESO, weight: si ? 4.5 : 2, fillColor: c.fill, fillOpacity: elegido && !si ? c.op * 0.55 : c.op, interactive: false })
        .bindTooltip(`<b>${p.nombre}</b><span>${p.que}</span>`, {
          permanent: true,
          direction: 'center',
          className: `tropero-etiqueta tropero-etiqueta--${p.tipo ?? 'vacio'}`,
        })
        .addTo(g)
      etiquetas.push({ l: lp, ha: hectareasDe(p.poligono) })
    }
    if (pueblo) {
      L.marker([pueblo.lat, pueblo.lon], {
        icon: L.divIcon({
          className: 'tropero-pueblo',
          html: `<span class="tropero-pueblo-punto"></span><span class="tropero-pueblo-texto">${pueblo.nombre}</span>`,
          iconSize: [0, 0],
        }),
        interactive: false,
        keyboard: false,
        snapIgnore: true,
        pmIgnore: true,
      } as L.MarkerOptions).addTo(g)
    }
    // Una parcela, o las partes que forman varias partidas.
    const candidatas = !candidato?.length ? [] : Array.isArray(candidato[0]![0]) ? (candidato as LatLng[][]) : [candidato as LatLng[]]
    for (const c of candidatas) {
      L.polygon(c, { color: TRIGO, weight: 4, dashArray: '10 8', fillColor: TRIGO, fillOpacity: 0.28, interactive: false }).addTo(g)
    }
    for (const parte of partes ?? []) {
      L.polygon(parte, { color: TRIGO, weight: 1.5, opacity: 0.9, fill: !candidato, fillColor: TRIGO, fillOpacity: 0.2, interactive: false }).addTo(g)
    }
    if (guia?.en) {
      L.marker(guia.en, {
        icon: L.divIcon({ className: 'tropero-guia-ancla', html: htmlGuia(guia), iconSize: [0, 0] }),
        interactive: false,
        snapIgnore: true,
        pmIgnore: true,
      } as L.MarkerOptions).addTo(g)
    }
    for (const pz of piezas ?? []) {
      const lz = L.polygon(pz.poligono, { color: HUESO, weight: 2.5, fillColor: TERRACOTA, fillOpacity: 0.55, interactive: false })
        .bindTooltip(`<b>${pz.nombre}</b>${pz.que ? `<span>${pz.que}</span>` : ''}`, {
          permanent: true,
          direction: 'center',
          className: 'tropero-etiqueta tropero-etiqueta--activa',
        })
        .addTo(g)
      // Lo que se está decidiendo va primero: nunca cede.
      etiquetas.push({ l: lz, ha: Infinity })
    }
    if (borrador) {
      // Del color de lo que va a tener (Lau, 15/12: «no me gusta ese naranja»); sin saberlo, sólo el contorno en trigo.
      const c = borradorTipo ? COLOR[borradorTipo] : null
      const l = L.polygon(borrador, {
        color: c ? HUESO : TRIGO,
        weight: c ? 2.5 : 3,
        fillColor: c?.fill ?? TRIGO,
        fillOpacity: c ? Math.max(c.op, 0.7) : 0.18,
        interactive: false,
      }).addTo(g)
      if (borradorNombre)
        l.bindTooltip(`<b>${borradorNombre}</b>${borradorQue ? `<span>${borradorQue}</span>` : ''}`, {
          permanent: true,
          direction: 'center',
          className: 'tropero-etiqueta tropero-etiqueta--activa',
        })
    }
    // Que no se pisen: de la más grande a la más chica, la que choca con una ya puesta primero pierde el detalle
    // («Vacío») y, si igual choca, se esconde. Se vuelve a acomodar al acercar o alejar.
    const map = mapa.current
    const acomodar = () => {
      const puestas: DOMRect[] = []
      const choca = (r: DOMRect) => puestas.some((o) => r.left < o.right && r.right > o.left && r.top < o.bottom && r.bottom > o.top)
      for (const { l } of [...etiquetas].sort((a, b) => b.ha - a.ha)) {
        const el = l.getTooltip()?.getElement()
        if (!el) continue
        el.classList.remove('tropero-etiqueta--sin-detalle', 'tropero-etiqueta--oculta')
        let r = el.getBoundingClientRect()
        if (choca(r)) {
          el.classList.add('tropero-etiqueta--sin-detalle')
          r = el.getBoundingClientRect()
        }
        if (choca(r)) el.classList.add('tropero-etiqueta--oculta')
        else puestas.push(r)
      }
    }
    const cuadro = requestAnimationFrame(acomodar)
    map?.on('zoomend', acomodar)
    return () => {
      cancelAnimationFrame(cuadro)
      map?.off('zoomend', acomodar)
    }
  }, [contorno, otrasPartes, nombresPartes, potreros, borrador, borradorNombre, borradorQue, borradorTipo, foco, pueblo, modo, candidato, partes, guia, editable, ocultos, piezas, elegido])

  // El modo: dibujar el borde o un potrero, o ajustar el borde arrastrando puntos.
  useEffect(() => {
    const map = mapa.current
    if (!map) return
    map.pm.disableDraw()
    if (modo === 'borde' || modo === 'potrero') {
      // `continueDrawing`: al cerrar una figura, Geoman sigue dibujando solo. Si
      // el dibujo se rechaza («se pisa con el 1A») ya se puede dibujar de nuevo,
      // sin esperar un timer (un clic rápido se perdía); si se acepta, el paso
      // cambia de modo y esto se apaga.
      map.pm.enableDraw('Polygon', { finishOn: null, continueDrawing: true, tooltips: false })
      return () => map.pm.disableDraw()
    }
    if (modo === 'linea') {
      // Nunca se termina sola: quien la usa mira cada punto y decide cuándo cruzó.
      map.pm.enableDraw('Line', { finishOn: null, tooltips: false })
      return () => map.pm.disableDraw()
    }
    const objetivo = editable ?? contorno
    // Sólo la primera vez de cada corrección se espera al mapa quieto: después de mover un punto
    // el efecto se rehace y los puntos tienen que seguir ahí, sin apagarse.
    const sesion = modo === 'ajustar' && objetivo ? (editable ? 'potrero' : 'campo') : null
    // «Ya se estaba corrigiendo» sólo si los puntos llegaron a aparecer: React corre el efecto dos
    // veces al montar en desarrollo, y la segunda no tiene que saltearse la espera.
    const seguido = sesion !== null && ajusteVivo.current === sesion
    if (sesion === null) ajusteVivo.current = null
    if (modo === 'ajustar' && objetivo) {
      // Un potrero se corrige en trigo: el terracota es el borde del campo, que queda atrás.
      const tono = editable ? TRIGO : TERRACOTA
      const l = L.polygon(objetivo, { color: tono, weight: 3, fillColor: tono, fillOpacity: editable ? 0.22 : 0.12 }).addTo(map)
      // Los puntos aparecen con el mapa quieto: si salían mientras se acercaba, quedaban
      // amontonados en el lugar viejo y saltaban (Lau, 15/12). Un potrero se engancha a los vecinos.
      let encendido = false
      let moviendo = false
      const encender = () => {
        if (encendido || moviendo) return
        encendido = true
        ajusteVivo.current = sesion
        l.pm.enable({ allowSelfIntersection: false, snappable: !!editable })
      }
      // Recién cuando el mapa lleva un rato quieto: el acercamiento puede empezar después de
      // abrirse el paso, o venir en dos tramos.
      let espera = setTimeout(encender, seguido ? 0 : encuadreEnCamino ? 2500 : 300)
      const empieza = () => {
        moviendo = true
        clearTimeout(espera)
      }
      const termina = () => {
        moviendo = false
        clearTimeout(espera)
        if (!encendido) espera = setTimeout(encender, 220)
      }
      map.on('movestart zoomstart', empieza)
      map.on('moveend', termina)
      if (seguido) encender()
      // En vivo, una vez por cuadro: el número sigue al dedo sin trabar el arrastre.
      let cuadro = 0
      const enVivo = () => {
        if (cuadro) return
        cuadro = requestAnimationFrame(() => {
          cuadro = 0
          cb.current.onAjustando?.(ring(l))
        })
      }
      const avisar = () => {
        cancelAnimationFrame(cuadro)
        cuadro = 0
        cb.current.onAjustando?.(null)
        cb.current.onAjuste?.(ring(l))
      }
      l.on('pm:markerdrag', enVivo)
      l.on('pm:edit', avisar)
      l.on('pm:markerdragend', avisar)
      return () => {
        clearTimeout(espera)
        map.off('movestart zoomstart', empieza)
        map.off('moveend', termina)
        cancelAnimationFrame(cuadro)
        if (encendido) l.pm.disable()
        map.removeLayer(l)
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- encuadreEnCamino sólo cuenta al abrir
  }, [modo, contorno, editable])

  useImperativeHandle(api, () => ({
    deshacer() {
      type Dibujo = { _removeLastVertex?: () => void; _layer?: L.Polyline }
      const d = mapa.current?.pm.Draw as unknown as { Polygon?: Dibujo; Line?: Dibujo }
      const linea = modoRef.current === 'linea'
      const h = linea ? d?.Line : d?.Polygon
      h?._removeLastVertex?.()
      const ll = (h?._layer?.getLatLngs() as L.LatLng[] | undefined) ?? []
      contar.current(ll.length, ll[0])
      if (linea) cb.current.onLinea?.(ll.map((p) => [p.lat, p.lng] as LatLng))
    },
    reiniciar() {
      const map = mapa.current
      if (!map) return
      map.pm.disableDraw()
      if (modoRef.current === 'linea') {
        map.pm.enableDraw('Line', { finishOn: null, tooltips: false })
        cb.current.onLinea?.([])
      } else map.pm.enableDraw('Polygon', { finishOn: null, continueDrawing: true, tooltips: false })
      contar.current(0)
    },
    irA(lat, lon, zoom = 15) {
      mapa.current?.flyTo([lat, lon], zoom, { duration: 0.8 })
    },
    aPantalla(p) {
      const map = mapa.current
      if (!map) return null
      const pt = map.latLngToContainerPoint(p)
      return { x: pt.x, y: pt.y }
    },
    encuadrar(p) {
      mapa.current?.flyToBounds(L.latLngBounds(p), { ...margen(), duration: 0.9, easeLinearity: 0.2 })
    },
  }))

  return (
    <div className={cn('relative', modo === 'tocar' && '[&_.leaflet-container]:cursor-pointer', className)}>
      {/* La clase del host no cambia nunca: Leaflet le agrega las suyas y un re-render las borraría. */}
      <div ref={host} className="size-full" />
      {guia && !guia.en && (
        <div
          // Un poco abajo y a la izquierda del centro: el centro es el pueblo, con su cartel.
          className="pointer-events-none absolute top-[62%] left-[40%] z-[450]"
          dangerouslySetInnerHTML={{ __html: htmlGuia(guia) }}
        />
      )}
      <div ref={cerrar} aria-hidden className="tropero-cerrar pointer-events-none absolute top-0 left-0 z-[455]" style={{ display: 'none' }}>
        <span className="tropero-cerrar-onda" />
        <span className="tropero-cerrar-texto">Cerrá acá</span>
      </div>
      {pistaCursor && (modo === 'borde' || modo === 'potrero' || modo === 'linea') && (
        <div
          ref={cursor}
          aria-hidden
          className="pointer-events-none absolute top-0 left-0 z-[460] rounded-full bg-tinta/90 px-3 py-1.5 text-[13px] font-semibold whitespace-nowrap text-superficie shadow-lg transition-opacity [@media(hover:none)]:hidden"
          style={{ transform: 'translate(-999px, -999px)' }}
        >
          {pistaCursor}
        </div>
      )}
    </div>
  )
})

/** El gesto animado (CSS en index.css, «Guía sobre el mapa»). */
function htmlGuia(g: Guia): string {
  // Una sola figura cerrada (dedo, nudillos, pulgar) con aire alrededor: no se corta.
  const mano =
    '<svg class="guia-mano" viewBox="-1 -1 26 26" width="46" height="46" overflow="visible"><path d="M10 13V3.5a1.5 1.5 0 0 1 3 0V10a1.5 1.5 0 0 1 3 0v.8a1.5 1.5 0 0 1 3 0V12a1.4 1.4 0 0 1 2.8 0v3.5a6.5 6.5 0 0 1-6.5 6.5h-1.8a6 6 0 0 1-4.6-2.2l-3.7-4.4a1.5 1.5 0 0 1 2.2-2L10 15.5Z" fill="#fbfaf6" stroke="#131b16" stroke-width="1.5" stroke-linejoin="round"/><path d="M13 10v3M16 10.8v2.4M19 12v1.8" fill="none" stroke="#131b16" stroke-width="1.2" stroke-linecap="round"/></svg>'
  const texto = g.texto ? `<span class="guia-texto">${g.texto}</span>` : ''
  // Sin la mano (Lau, 02/11): sólo el punto que respira y, si hace falta, la etiqueta.
  void mano
  return `<div class="guia guia--${g.tipo}"><span class="guia-onda"></span>${texto}</div>`
}
