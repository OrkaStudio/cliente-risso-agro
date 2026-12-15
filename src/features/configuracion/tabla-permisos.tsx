// Qué puede hacer un invitado (Lau, 15/12): carga sólo por WhatsApp y, si se le da,
// mira en la app. Una tabla chica, como los permisos del personal de Shopify: una fila
// por sección y dos columnas, «Ve en la app» y «Manda por WhatsApp». Arriba, una sola
// etiqueta dice cómo entra (si ve algo, usa la app; si no, sólo WhatsApp). Muestra
// elegida en https://claude.ai/artifact/BhevqHYhbLGHvg2pPhxhGY.
import { LogoWhatsapp } from '@/components/tropero/audio-whatsapp'
import { Icono } from '@/components/tropero/icono'
import { SUAVE } from '@/components/tropero/boton'
import { SECCIONES_CON_PERMISO, accesoDeNiveles, mandaNivel, nivelDeDos, veNivel, type Niveles } from '@/features/empresa/secciones'
import { vacios } from './permisos-propuestos'
import { cn } from '@/lib/utils'

const QUE_HAY: Record<string, string> = { hacienda: 'Animales, entradas y salidas', campos: 'Mapa, potreros y lluvias', plata: 'Gastos, cobros y vencimientos' }

function Casilla({ si }: { si: boolean }) {
  return (
    <span
      aria-hidden
      className={cn(
        'grid size-[22px] place-items-center rounded-[7px] border-2 transition-colors duration-300',
        si ? 'border-principal bg-principal text-principal-texto' : 'border-neutro-300 bg-superficie',
      )}
    >
      {si && (
        <svg viewBox="0 0 12 10" className="size-3" fill="none" stroke="currentColor" strokeWidth={2.2} strokeLinecap="round" strokeLinejoin="round">
          <path d="M1 5.2 4.3 8.5 11 1.5" />
        </svg>
      )}
    </span>
  )
}

/** Cómo entra, en una sola etiqueta: si ve algo, usa la app; si no, sólo WhatsApp. */
export function ComoEntraEtiqueta({ niveles }: { niveles: Niveles }) {
  if (vacios(niveles)) return null
  return accesoDeNiveles(niveles) === 'app' ? (
    <span className="rounded-full bg-principal-suave px-2.5 py-0.5 text-[12.5px] font-semibold text-principal">Entra a la app</span>
  ) : (
    <span className="rounded-full bg-pasto-100 px-2.5 py-0.5 text-[12.5px] font-semibold text-pasto-800">Sólo WhatsApp</span>
  )
}

export function TablaPermisos({ niveles, onCambiar, nombre }: { niveles: Niveles; onCambiar: (n: Niveles) => void; nombre?: string }) {
  const tocar = (s: (typeof SECCIONES_CON_PERMISO)[number]['id'], que: 've' | 'manda') => {
    const n = niveles[s] ?? 'no'
    const ve = que === 've' ? !veNivel(n) : veNivel(n)
    const manda = que === 'manda' ? !mandaNivel(n) : mandaNivel(n)
    onCambiar({ ...niveles, [s]: nivelDeDos(ve, manda) })
  }
  const columna = 'grid h-full place-items-center'
  return (
    <div>
      <div role="table" aria-label={nombre ? `Qué puede hacer ${nombre}` : 'Qué puede hacer'} className="overflow-hidden rounded-[16px] bg-superficie shadow-[inset_0_0_0_1px_var(--borde)]">
        <div role="row" className="grid grid-cols-[1fr_88px_88px] items-stretch border-b border-borde bg-superficie-hundida/50 text-[12.5px] leading-tight font-semibold text-texto-suave sm:grid-cols-[1fr_104px_104px]">
          <span role="columnheader" />
          <span role="columnheader" className="flex flex-col items-center gap-1 px-1 py-2.5 text-center">
            <Icono nombre="Ver" tamano={16} />
            Ve en la app
          </span>
          <span role="columnheader" className="flex flex-col items-center gap-1 px-1 py-2.5 text-center">
            <LogoWhatsapp className="size-4 text-[#1fae55]" />
            Manda por WhatsApp
          </span>
        </div>
        {SECCIONES_CON_PERMISO.map((s) => {
          const n = niveles[s.id] ?? 'no'
          return (
            <div key={s.id} role="row" className="grid grid-cols-[1fr_88px_88px] items-stretch border-t border-borde/70 first-of-type:border-t-0 sm:grid-cols-[1fr_104px_104px]">
              <span role="rowheader" className="px-4 py-3">
                <span className="block text-[15px] font-semibold text-texto">{s.texto}</span>
                <span className="block text-[13px] text-texto-suave">{QUE_HAY[s.id]}</span>
              </span>
              {(['ve', 'manda'] as const).map((que) => {
                const si = que === 've' ? veNivel(n) : mandaNivel(n)
                return (
                  <button
                    key={que}
                    type="button"
                    role="checkbox"
                    aria-checked={si}
                    aria-label={`${s.texto}: ${que === 've' ? 've en la app' : 'manda por WhatsApp'}`}
                    onClick={() => tocar(s.id, que)}
                    className={cn(columna, 'hover:bg-superficie-hundida/40', SUAVE, 'active:scale-100')}
                  >
                    <Casilla si={si} />
                  </button>
                )
              })}
            </div>
          )
        })}
      </div>
      <p className="mt-2.5 flex items-start gap-2 text-[13.5px] text-texto-suave">
        <Icono nombre="Ayuda" tamano={16} className="mt-0.5 shrink-0" />
        Lo que manda te llega a «Lo nuevo» con su nombre. En la app sólo mira: no carga ni corrige.
      </p>
    </div>
  )
}
