import { useNavigate } from 'react-router-dom'
import { Icono } from '@/components/tropero/icono'
import { Grupo, PanelLateral } from '@/components/tropero/panel-lateral'
import { useNombres } from '@/features/empresa/use-nombres'
import { cn } from '@/lib/utils'
import { haceLabel, type PotreroAtencion } from '../para-atender-api'
import { botonFila } from './boton-fila'
import { ICONO_SENAL } from './dia'
import { FilaPlegable } from './fila-plegable'
import { fechaDeRecorrida, loQueSeVio, useUltimaRecorrida, type ObservacionVista, type Visto } from './ultima-recorrida'

const TONO_ICONO = {
  atender: 'bg-estado-problema-suave text-estado-problema-texto',
  prevenir: 'bg-estado-atencion-suave text-estado-atencion-texto',
  nota: 'bg-superficie-hundida text-texto-suave',
} as const

const TONO_VISTO: Record<Visto['tono'], string> = {
  problema: 'bg-estado-problema-suave text-estado-problema-texto',
  atencion: 'bg-estado-atencion-suave text-estado-atencion-texto',
  bien: 'bg-superficie-hundida text-texto-suave',
}

/**
 * La última recorrida, sobre el Inicio (INI-03, auditoría del 7/12): la tarjeta
 * «Última recorrida» sólo bajaba la página. Arriba, los potreros que quedaron
 * para mirar (los mismos que cuenta la tarjeta, «N potreros para mirar», MOV-04);
 * abajo, qué se vio en cada potrero ese día.
 */
export function RecorridaPanel({
  abierto,
  onCerrar,
  campoId,
  potreros,
}: {
  abierto: boolean
  onCerrar: () => void
  /** El campo elegido en la barra; null = todos. */
  campoId: string | null
  /** Lo que quedó para mirar, ya recortado al campo elegido (la misma lista que cuenta la tarjeta). */
  potreros: PotreroAtencion[]
}) {
  const navigate = useNavigate()
  const { quienCargo } = useNombres()
  const q = useUltimaRecorrida(campoId, abierto)
  const r = q.data
  const quien = r ? quienCargo(r.createdBy, r.canal) : null
  const bajada = r
    ? `${r.campos.join(' y ')}${r.campos.length ? ' · ' : ''}${fechaDeRecorrida(r.fecha)}${quien ? ` · ${quien.replace(/^Cargó /, 'La mandó ')}` : ''}`
    : q.isLoading
      ? 'Buscando la recorrida…'
      : undefined
  const ir = (to: string) => {
    onCerrar()
    navigate(to)
  }

  return (
    <PanelLateral abierto={abierto} onCerrar={onCerrar} titulo="La última recorrida" bajada={bajada}>
      <Grupo titulo={potreros.length ? `Para mirar (${potreros.length})` : 'Para mirar'}>
        {potreros.length === 0 ? (
          <p className="rounded-[14px] bg-superficie px-4 py-3 text-[15px] text-texto-suave">No quedó nada para mirar.</p>
        ) : (
          <ul className="divide-y divide-borde overflow-hidden rounded-[16px] border border-borde bg-superficie">
            {potreros.map((p) => (
              <li key={p.key}>
                <FilaPlegable
                  icono={<Icono nombre={ICONO_SENAL[p.avisos[0]!.tipo]} />}
                  iconoClase={TONO_ICONO[p.nivel]}
                  titulo={
                    <>
                      <b className="font-heading font-extrabold">{p.potrero}</b> · {p.avisos.map((a) => a.titulo).join(' · ')}
                    </>
                  }
                  meta={[campoId ? null : p.campo, mayuscula(haceLabel(p.hace)), p.cabezas > 0 ? (p.cabezas === 1 ? '1 animal' : `${p.cabezas} animales`) : null].filter(Boolean).join(' · ')}
                  metaClase={p.nivel === 'atender' ? 'font-semibold text-estado-problema-texto' : undefined}
                >
                  {p.avisos.some((a) => a.detalle) && (
                    <p className="w-full text-[14px] text-texto-suave">
                      {p.avisos
                        .filter((a) => a.detalle)
                        .map((a) => (a.tipo === 'novedad' ? `«${a.detalle}»` : mayuscula(a.detalle!)))
                        .join('. ')}
                    </p>
                  )}
                  <button type="button" className={botonFila(true)} onClick={() => ir(p.to)}>
                    Ver el potrero
                  </button>
                </FilaPlegable>
              </li>
            ))}
          </ul>
        )}
      </Grupo>

      <Grupo titulo="Qué se vio">
        {q.isLoading ? (
          <div className="flex flex-col gap-2" aria-busy aria-label="Cargando la recorrida">
            {[0, 1, 2].map((i) => (
              <div key={i} className="h-[68px] animate-pulse rounded-[16px] bg-superficie-hundida" />
            ))}
          </div>
        ) : q.isError ? (
          <p className="rounded-[14px] bg-superficie px-4 py-3 text-[15px] text-texto-suave">No pudimos traer la recorrida. Revisá la conexión y probá de nuevo.</p>
        ) : !r || r.observaciones.length === 0 ? (
          <p className="rounded-[14px] bg-superficie px-4 py-3 text-[15px] text-texto-suave">{r ? 'La recorrida no anotó nada de los potreros.' : 'Todavía no hay ninguna recorrida.'}</p>
        ) : (
          <ul className="divide-y divide-borde overflow-hidden rounded-[16px] border border-borde bg-superficie">
            {r.observaciones.map((o) => (
              <PotreroVisto key={o.id} o={o} onVer={() => ir(`/campos?potrero=${o.potreroId}`)} />
            ))}
          </ul>
        )}
      </Grupo>
    </PanelLateral>
  )
}

/** Un potrero de la recorrida: su nombre, lo que se vio en chips y la novedad entre comillas. */
function PotreroVisto({ o, onVer }: { o: ObservacionVista; onVer: () => void }) {
  const vistos = loQueSeVio(o)
  return (
    <li className="flex items-start gap-3 px-4 py-3">
      <div className="min-w-0 flex-1">
        <p className="font-heading text-[16px] font-extrabold text-texto">{o.potrero}</p>
        {vistos.length > 0 && (
          <ul className="mt-1.5 flex flex-wrap gap-1.5">
            {vistos.map((x) => (
              <li key={x.texto} className={cn('rounded-full px-2.5 py-0.5 text-[13px] font-semibold', TONO_VISTO[x.tono])}>
                {x.texto}
              </li>
            ))}
          </ul>
        )}
        {o.novedad && <p className="mt-1.5 text-[14px] text-texto-suave">«{o.novedad}»</p>}
        {vistos.length === 0 && !o.novedad && <p className="text-[14px] text-texto-suave">Pasó por el potrero sin anotar nada.</p>}
      </div>
      <button type="button" onClick={onVer} aria-label={`Ver el potrero ${o.potrero}`} className="grid size-9 shrink-0 place-items-center rounded-full text-texto-suave transition-colors hover:bg-superficie-hundida hover:text-principal">
        <Icono nombre="Siguiente" tamano={16} />
      </button>
    </li>
  )
}

const mayuscula = (x: string) => x.charAt(0).toUpperCase() + x.slice(1)
