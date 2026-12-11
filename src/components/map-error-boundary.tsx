import { Component, type ReactNode } from 'react'
import { Boton } from '@/components/tropero/boton'
import { esErrorDeCarga } from '@/lib/importar-con-reintento'

type Props = { children: ReactNode }
type State = { failed: boolean; deCarga: boolean; reintentos: number }

/** Cuántas veces se vuelve a montar el mapa solo antes de mostrar el aviso. */
const REINTENTOS_SOLOS = 1

/**
 * Aísla los fallos del mapa (Leaflet / Geoman) a su propio recuadro. Si el mapa
 * se cae —al cargar su chunk o al renderizar— el resto de la app sigue viva y
 * acá se muestra un aviso, en vez de blanquear toda la pantalla.
 *
 * CAM-07: el fallo era intermitente (al recargar andaba). Por eso, si el mapa se
 * cae al dibujarse, se vuelve a montar una vez solo antes de mostrar el aviso, y
 * el botón «Reintentar» prueba de nuevo sin recargar toda la página. Si lo que
 * falló fue bajar el pedazo del bundle, ahí sí hace falta recargar.
 */
export class MapErrorBoundary extends Component<Props, State> {
  state: State = { failed: false, deCarga: false, reintentos: 0 }
  private timer: ReturnType<typeof setTimeout> | null = null

  static getDerivedStateFromError(error: unknown): Partial<State> {
    return { failed: true, deCarga: esErrorDeCarga(error) }
  }

  componentDidCatch(error: unknown) {
    console.error('[mapa] fallo contenido en la vista satelital:', error)
    // Un fallo al dibujar suele ser pasajero: se vuelve a montar una vez solo.
    // Uno de carga no: React.lazy guarda el fallo y montar de nuevo no sirve.
    if (!esErrorDeCarga(error) && this.state.reintentos < REINTENTOS_SOLOS) {
      this.timer = setTimeout(() => this.setState((s) => ({ failed: false, deCarga: false, reintentos: s.reintentos + 1 })), 300)
    }
  }

  componentWillUnmount() {
    if (this.timer) clearTimeout(this.timer)
  }

  private reintentar = () => {
    if (this.state.deCarga) window.location.reload()
    else this.setState({ failed: false, deCarga: false })
  }

  render() {
    if (this.state.failed) {
      // Mientras se vuelve a montar solo, el recuadro oscuro de siempre (sin aviso).
      if (!this.state.deCarga && this.state.reintentos < REINTENTOS_SOLOS) return <div className="size-full animate-pulse bg-tinta" aria-busy />
      return (
        <div className="flex size-full min-h-[240px] flex-col items-center justify-center gap-3 rounded-[24px] border border-borde bg-superficie-hundida p-6 text-center">
          <p className="text-[17px] font-bold text-texto">No se pudo cargar el mapa</p>
          <p className="max-w-xs text-[15px] leading-snug text-texto-suave">
            {this.state.deCarga ? 'Puede ser la señal. El resto de la app sigue andando: probá recargar la página.' : 'El resto de la app sigue andando. Probá de nuevo.'}
          </p>
          <Boton tipo="secundario" icono="Reintentar" onClick={this.reintentar}>
            {this.state.deCarga ? 'Recargar' : 'Reintentar'}
          </Boton>
        </div>
      )
    }
    return this.props.children
  }
}
