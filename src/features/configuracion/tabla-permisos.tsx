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
      <Glosario />
    </div>
  )
}

/**
 * Qué significa cada columna, a la vista (Lau, 15/12: «agregá una parte tipo glosario»):
 * qué hace la persona en cada caso, con ejemplos del campo, y qué pasa si no se marca nada.
 */
function Glosario() {
  const filas = [
    {
      icono: <Icono nombre="Ver" tamano={16} />,
      fondo: 'bg-superficie-hundida text-texto',
      titulo: 'Ve en la app',
      texto: 'Entra a Troppero con su celular y mira esa sección: los animales, el mapa o los vencimientos. No carga ni corrige nada. También le puede preguntar al bot, por ejemplo «¿cuántas vacas hay en el 4C?».',
    },
    {
      icono: <LogoWhatsapp className="size-4" />,
      fondo: 'bg-[#dcf8c6] text-[#1fae55]',
      titulo: 'Manda por WhatsApp',
      texto: 'Le escribe al número de Troppero: un nacimiento, la lluvia, la foto de un ticket. Te llega a «Lo nuevo» con su nombre, para que lo revises o lo corrijas.',
    },
    {
      icono: <Icono nombre="Ocultar" tamano={16} />,
      fondo: 'bg-neutro-100 text-texto-suave',
      titulo: 'Sin marcar',
      texto: 'No ve esa sección ni puede mandar nada de ella. Si le pregunta al bot, le dice que te lo pida a vos.',
    },
  ]
  return (
    <section aria-label="Qué significa cada cosa" className="mt-3 rounded-[16px] bg-superficie-hundida/45 p-4">
      <p className="mb-3 flex items-center gap-2 text-[14px] font-bold text-texto">
        <Icono nombre="Ayuda" tamano={16} className="text-texto-suave" />
        Qué significa cada cosa
      </p>
      <dl className="flex flex-col gap-3">
        {filas.map((f) => (
          <div key={f.titulo} className="flex items-start gap-3">
            <span aria-hidden className={cn('mt-0.5 grid size-7 shrink-0 place-items-center rounded-full', f.fondo)}>{f.icono}</span>
            <div className="min-w-0">
              <dt className="text-[14px] font-semibold text-texto">{f.titulo}</dt>
              <dd className="text-[13.5px] leading-snug text-texto-suave">{f.texto}</dd>
            </div>
          </div>
        ))}
      </dl>
      <p className="mt-3 border-t border-borde/70 pt-3 text-[13.5px] leading-snug text-texto-suave">
        Si ve algo en la app, entra con su número y un código por WhatsApp. Si sólo manda, no necesita la app: le alcanza con WhatsApp.
      </p>
    </section>
  )
}
