import { useEffect, useState } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { toast } from 'sonner'
import { BotonPrincipal } from '@/components/tropero/boton'
import { Icono, type NombreIcono } from '@/components/tropero/icono'
import { PanelLateral } from '@/components/tropero/panel-lateral'
import { Motivo, useAccion } from '@/components/tropero/use-accion'
import { useMovimientos } from '@/features/analitica/hooks'
import { eliminarCampo, type QueHacer } from '@/features/campos/api'
import { useCampoElegido } from '@/features/campos/campo-elegido'
import { ElegirCampo, Potreros } from '@/features/hacienda/tropero/entradas-salidas-panel'
import type { CampoMapa } from '@/features/mapa/reglas'
import { hoyLocal } from '@/lib/fecha'
import { cn } from '@/lib/utils'
import { mesYAnio, plataDelCampo, tituloDelTramo, type Tramo } from './plata-del-campo'

const pesos = (n: number) => `$ ${Math.round(n).toLocaleString('es-AR')}`
const cabezasDe = (c: CampoMapa) => c.potreros.reduce((s, p) => s + p.cabezas, 0)
const animales = (n: number) => (n === 1 ? '1 animal' : `${n.toLocaleString('es-AR')} animales`)
const listaY = (xs: string[]) => (xs.length > 1 ? `${xs.slice(0, -1).join(', ')} y ${xs[xs.length - 1]}` : (xs[0] ?? ''))

/**
 * Eliminar un campo (Lau, 23/12): una sola pantalla que pregunta sólo por lo que
 * el campo tiene. Los animales se pasan a otro campo o se borran; la plata va en
 * una línea de tiempo, antes y después de hoy, y cada parte se guarda o se borra.
 * Nada viene elegido y se dice qué es lo que no se recupera.
 */
export function EliminarCampo({ campo, campos, onCerrar, onListo }: { campo: CampoMapa; campos: CampoMapa[]; onCerrar: () => void; onListo: () => void }) {
  const qc = useQueryClient()
  const { campos: identidad } = useCampoElegido()
  const movs = useMovimientos()
  // Se pregunta sobre lo que hay ahora: pudo entrar algo por WhatsApp con la app abierta.
  const [alDia, setAlDia] = useState(false)
  useEffect(() => {
    let vivo = true
    void Promise.all([qc.invalidateQueries({ queryKey: ['movimientos'] }), qc.invalidateQueries({ queryKey: ['mapa'] })]).finally(() => vivo && setAlDia(true))
    return () => {
      vivo = false
    }
  }, [qc])
  const cargando = !alDia || movs.isLoading

  const cabezas = cabezasDe(campo)
  const conAnimales = campo.potreros.filter((p) => p.cabezas > 0).length
  const { pagado, falta } = plataDelCampo(movs.data ?? [], campo.id, hoyLocal())
  const destinos = campos.filter((c) => c.id !== campo.id && c.potreros.length > 0)

  const [que, setQue] = useState<'pasar' | 'borrar' | null>(null)
  const [destId, setDestId] = useState<string | null>(destinos.length === 1 ? destinos[0]!.id : null)
  const [potreroId, setPotreroId] = useState<string | null>(null)
  const [conPagado, setConPagado] = useState<QueHacer | null>(null)
  const [conFalta, setConFalta] = useState<QueHacer | null>(null)
  const [error, setError] = useState<string | null>(null)
  const dest = destinos.find((c) => c.id === destId)
  const potrero = dest?.potreros.find((p) => p.id === potreroId)

  const vacio = !cabezas && !pagado.cuantos && !falta.cuantos
  const losN = cabezas === 1 ? 'El animal' : `Los ${cabezas.toLocaleString('es-AR')} animales`

  function loQueFalta(): string | null {
    if (cabezas && !que) return 'Tocá qué pasa con los animales.'
    if (cabezas && que === 'pasar' && !dest) return 'Tocá a qué campo van los animales.'
    if (cabezas && que === 'pasar' && !potrero) return `Tocá a qué potrero de ${dest!.nombre} van.`
    if (pagado.cuantos && !conPagado) return `Tocá si guardás o borrás ${tituloDelTramo(movs.data ?? [], campo.id, 'pagado').toLowerCase()}.`
    if (falta.cuantos && !conFalta) return `Tocá si guardás o borrás ${tituloDelTramo(movs.data ?? [], campo.id, 'falta').toLowerCase()}.`
    return null
  }

  const accion = useAccion(
    async () => {
      const f = loQueFalta()
      setError(f)
      if (f) return 'falta'
      if (movs.isError) throw new Motivo('No pudimos ver la plata de este campo. Probá de nuevo.')
      await eliminarCampo({
        id: campo.id,
        potreroDestino: cabezas && que === 'pasar' ? potreroId : null,
        borrarAnimales: !!cabezas && que === 'borrar',
        pagado: pagado.cuantos ? conPagado : null,
        pendiente: falta.cuantos ? conFalta : null,
      })
      const guardo = (pagado.cuantos && conPagado === 'guardar') || (falta.cuantos && conFalta === 'guardar')
      const detalle = [cabezas && que === 'pasar' ? `${losN} ${cabezas === 1 ? 'está' : 'están'} en el ${potrero!.nombre} de ${dest!.nombre}.` : null, guardo ? `La plata que guardaste figura como «${campo.nombre} (eliminado)».` : null].filter(Boolean).join(' ')
      return () => toast.success(`Listo: eliminaste ${campo.nombre}`, { description: detalle || 'Ya no aparece en Campos.' })
    },
    { sinListo: true, alTerminar: onListo },
  )

  const pierde = ['el mapa', 'los potreros', cabezas && que === 'borrar' ? 'los animales' : null, (pagado.cuantos && conPagado === 'borrar') || (falta.cuantos && conFalta === 'borrar') ? 'la plata que borrás' : null].filter((x): x is string => !!x)

  return (
    <PanelLateral
      abierto
      ancho={!vacio}
      chico={vacio}
      onCerrar={onCerrar}
      titulo={`Eliminar ${campo.nombre}`}
      bajada={cargando ? 'Mirando qué tiene cargado…' : vacio ? 'No tiene animales ni plata. Se borran el mapa y sus potreros.' : 'Se borran el mapa, los potreros, las lluvias, las recorridas y las tareas.'}
      pie={
        <>
          <p role={error ? 'alert' : undefined} className={cn('mb-3 text-[14.5px]', error ? 'font-semibold text-estado-problema-texto' : 'text-texto-suave')}>
            {error ?? (vacio ? 'Si te equivocás, lo volvés a cargar.' : `Lo que se borra no se recupera: ${listaY(pierde)}.`)}
          </p>
          <BotonPrincipal icono="Borrar" accion={accion} disabled={cargando} className="bg-estado-problema hover:bg-estado-problema-texto">
            Eliminar {campo.nombre}
          </BotonPrincipal>
        </>
      }
    >
      {cargando ? (
        <div className="h-40 animate-pulse rounded-[20px] bg-superficie-hundida" aria-busy />
      ) : (
        <>
          {cabezas > 0 && (
            <Decision
              icono="Vaca"
              pregunta={cabezas === 1 ? '¿Qué hacemos con el animal?' : '¿Qué hacemos con los animales?'}
              dato={`${animales(cabezas)} en ${conAnimales === 1 ? '1 potrero' : `${conAnimales} potreros`}`}
            >
              <div role="group" aria-label="Qué pasa con los animales" className={cn('grid gap-2.5', destinos.length > 0 && 'sm:grid-cols-2')}>
                {destinos.length > 0 && (
                  <Opcion icono="Campos" tono="queda" titulo={cabezas === 1 ? 'Pasarlo a otro campo' : 'Pasarlos a otro campo'} pasa={cabezas === 1 ? 'Sigue en tu hacienda, con su historia.' : 'Siguen en tu hacienda, con su historia.'} elegida={que === 'pasar'} onClick={() => (setQue('pasar'), setError(null))} />
                )}
                <Opcion icono="Borrar" tono="seva" titulo={cabezas === 1 ? 'Borrarlo' : 'Borrarlos'} pasa="Se pierden las caravanas y toda la historia." elegida={que === 'borrar'} onClick={() => (setQue('borrar'), setError(null))} />
              </div>
              {!destinos.length && <p className="mt-3 text-[14.5px] text-texto-suave">Para conservarlos, sumá primero el campo adonde van.</p>}
              {que === 'pasar' && (
                <div className="mt-5 flex flex-col gap-5 border-t border-borde pt-5">
                  <div>
                    {destinos.length > 4 && <p className="mb-2.5 text-[15.5px] font-bold text-texto">¿A qué campo van?</p>}
                    <ElegirCampo titulo={destinos.length > 4 ? 'Campo' : '¿A qué campo van?'} identidad={identidad} campos={destinos} valor={destId} onCambio={(id) => (setDestId(id), setPotreroId(null), setError(null))} nota={(id) => animales(cabezasDe(destinos.find((c) => c.id === id)!))} />
                  </div>
                  {dest && (
                    <div>
                      <p className="mb-2.5 text-[15.5px] font-bold text-texto">¿A qué potrero de {dest.nombre}? Tocalo</p>
                      <div className={cn('rounded-[18px] transition-shadow', !potrero && 'ring-3 ring-acento')}>
                        <Potreros campo={dest} elegido={potreroId} onElegir={(id) => (setPotreroId(id), setError(null))} dato={(p) => (p.id === potreroId ? `${p.cabezas} + ${cabezas}` : p.cabezas ? animales(p.cabezas) : 'vacío')} />
                      </div>
                      {potrero && (
                        <p role="status" className="mt-3 flex items-center gap-2.5 rounded-[14px] bg-listo-suave px-4 py-3 text-[15px] font-semibold text-listo-texto">
                          <Icono nombre="Guardar" />
                          {losN} {cabezas === 1 ? 'va' : 'van'} al potrero {potrero.nombre} de {dest.nombre}
                        </p>
                      )}
                    </div>
                  )}
                </div>
              )}
            </Decision>
          )}

          {(pagado.cuantos > 0 || falta.cuantos > 0) && (
            <Decision icono="Plata" pregunta="¿Qué hacemos con la plata?" dato={`Lo que cargaste en ${campo.nombre}`}>
              <LineaDeTiempo desde={pagado.desde} hasta={falta.hasta} />
              <div className={cn('mt-5 grid gap-6', pagado.cuantos > 0 && falta.cuantos > 0 && 'sm:grid-cols-2 sm:gap-0 sm:divide-x sm:divide-borde')}>
                {pagado.cuantos > 0 && (
                  <Lado titulo={tituloDelTramo(movs.data ?? [], campo.id, 'pagado')} tramo={pagado} rotulos={['Pagaste', 'Cobraste']} valor={conPagado} onElegir={(v) => (setConPagado(v), setError(null))} guardar="Sigue en Plata. Tus totales no cambian." borrar="Sale de Plata. Tus totales cambian." />
                )}
                {falta.cuantos > 0 && (
                  <Lado titulo={tituloDelTramo(movs.data ?? [], campo.id, 'falta')} tramo={falta} rotulos={['A pagar', 'A cobrar']} valor={conFalta} onElegir={(v) => (setConFalta(v), setError(null))} guardar="Sigue en la Agenda, con sus fechas." borrar="Sale de la Agenda. No te avisamos más." />
                )}
              </div>
            </Decision>
          )}
        </>
      )}
    </PanelLateral>
  )
}

/** La entrada, abajo de todo en «Corregir el campo». */
export function BotonEliminarCampo({ onClick }: { onClick: () => void }) {
  return (
    <button type="button" onClick={onClick} className="flex h-12 w-full items-center justify-center gap-2 rounded-full border-[1.5px] border-estado-problema/40 bg-superficie px-4 text-[15px] font-bold text-estado-problema-texto transition-colors hover:border-estado-problema hover:bg-estado-problema-suave">
      <Icono nombre="Borrar" tamano={16} />
      Eliminar este campo
    </button>
  )
}

/** Una decisión: qué se pregunta, sobre cuánto, y las opciones. */
function Decision({ icono, pregunta, dato, children }: { icono: NombreIcono; pregunta: string; dato: string; children: React.ReactNode }) {
  return (
    <section aria-label={pregunta} className="mb-4 rounded-[22px] border-[1.5px] border-borde bg-superficie p-5 last:mb-0">
      <div className="mb-4 flex items-center gap-3.5">
        <span className="grid size-12 shrink-0 place-items-center rounded-full bg-principal-suave text-principal">
          <Icono nombre={icono} tamano={24} />
        </span>
        <div className="min-w-0">
          <h3 className="text-[20px] leading-tight font-bold text-texto">{pregunta}</h3>
          <p className="mt-0.5 text-[15px] text-texto-suave">{dato}</p>
        </div>
      </div>
      {children}
    </section>
  )
}

/** Una opción con lo que pasa si se elige: verde si queda, rojo si se va. */
function Opcion({ icono, tono, titulo, pasa, elegida, onClick }: { icono: NombreIcono; tono: 'queda' | 'seva'; titulo: string; pasa: string; elegida: boolean; onClick: () => void }) {
  const queda = tono === 'queda'
  return (
    <button
      type="button"
      aria-pressed={elegida}
      onClick={onClick}
      className={cn(
        'flex min-h-[92px] w-full items-start gap-3 rounded-[16px] border-[1.5px] p-3.5 text-left transition-colors',
        !elegida ? 'border-borde bg-fondo hover:border-neutro-300' : queda ? 'border-listo-fuerte bg-listo-suave' : 'border-estado-problema bg-estado-problema-suave',
      )}
    >
      <span className={cn('grid size-9 shrink-0 place-items-center rounded-full', !elegida ? 'bg-superficie text-texto' : queda ? 'bg-listo-fuerte text-superficie' : 'bg-estado-problema text-superficie')}>
        <Icono nombre={icono} tamano={16} />
      </span>
      <span className="min-w-0">
        <span className="block text-[15.5px] leading-tight font-bold text-texto">{titulo}</span>
        <span className="mt-1 block text-[14px] leading-snug text-texto-suave">{pasa}</span>
      </span>
    </button>
  )
}

/** Lo que ya pasó a la izquierda de hoy, lo que falta a la derecha. */
function LineaDeTiempo({ desde, hasta }: { desde: string | null; hasta: string | null }) {
  return (
    <div className="rounded-[16px] bg-fondo px-4 py-3.5">
      <div aria-hidden className="flex items-center">
        {desde && (
          <>
            <span className="size-3.5 shrink-0 rounded-full bg-principal" />
            <span className="h-[3px] flex-1 bg-principal" />
          </>
        )}
        <span className="shrink-0 rounded-full bg-tinta px-3.5 py-1 text-[13.5px] font-bold text-superficie">Hoy</span>
        {hasta && (
          <>
            <span className="flex-1 border-t-[3px] border-dashed border-neutro-300" />
            <span className="size-3.5 shrink-0 rounded-full border-[3px] border-neutro-300" />
          </>
        )}
      </div>
      <div className="mt-1.5 flex justify-between text-[13.5px] font-semibold text-texto-suave">
        <span>{desde && mesYAnio(desde)}</span>
        <span>{hasta && (hasta < hoyLocal() ? 'Ya venció' : mesYAnio(hasta))}</span>
      </div>
    </div>
  )
}

/** Un lado de la línea: cuánto es y si se guarda o se borra. */
function Lado({ titulo, tramo: t, rotulos, valor, onElegir, guardar, borrar }: { titulo: string; tramo: Tramo; rotulos: [string, string]; valor: QueHacer | null; onElegir: (v: QueHacer) => void; guardar: string; borrar: string }) {
  const montos = [
    { que: rotulos[0], n: t.sale, entra: false },
    { que: rotulos[1], n: t.entra, entra: true },
  ].filter((m) => m.n > 0)
  return (
    <div role="group" aria-label={titulo} className="flex min-w-0 flex-col sm:first:pr-5 sm:last:pl-5 sm:only:px-0">
      <h4 className="text-[17px] font-bold text-texto">{titulo}</h4>
      <p className="text-[14px] text-texto-suave">
        {t.cuantos.toLocaleString('es-AR')} {t.cuantos === 1 ? 'movimiento' : 'movimientos'}
        {t.vencidos > 0 && `, ${t.vencidos.toLocaleString('es-AR')} ${t.vencidos === 1 ? 'vencido' : 'vencidos'}`}
      </p>
      {/* Rojo lo que sale, verde lo que entra, como en Movimientos. Lo que se borra queda gris y tachado. */}
      <dl className="mt-3 mb-4 flex flex-1 flex-col gap-2">
        {montos.map((m) => {
          const seBorra = valor === 'borrar'
          return (
            <div key={m.que} className={cn('flex items-center gap-3 rounded-[14px] px-3 py-2.5 transition-colors', seBorra ? 'bg-superficie-hundida' : m.entra ? 'bg-estado-bien-suave' : 'bg-estado-problema-suave')}>
              <span aria-hidden className={cn('grid size-8 shrink-0 place-items-center rounded-full text-[19px] leading-none font-bold text-superficie', seBorra ? 'bg-neutro-300' : m.entra ? 'bg-estado-bien' : 'bg-estado-problema')}>
                {m.entra ? '+' : '−'}
              </span>
              <div className="min-w-0">
                <dt className={cn('text-[13.5px] leading-tight font-semibold', seBorra ? 'text-texto-suave' : m.entra ? 'text-estado-bien-texto' : 'text-estado-problema-texto')}>{m.que}</dt>
                <dd className={cn('text-[18px] leading-tight font-bold tabular-nums', seBorra ? 'text-texto-suave line-through' : m.entra ? 'text-estado-bien-texto' : 'text-estado-problema-texto')}>{pesos(m.n)}</dd>
              </div>
            </div>
          )
        })}
        {!montos.length && <p className="text-[14.5px] text-texto-suave">Todavía sin los pesos</p>}
      </dl>
      <div className="flex gap-2">
        {(['guardar', 'borrar'] as const).map((v) => (
          <button
            key={v}
            type="button"
            aria-pressed={valor === v}
            onClick={() => onElegir(v)}
            className={cn(
              'inline-flex h-10 flex-1 items-center justify-center gap-1.5 rounded-full border-[1.5px] text-[14.5px] font-bold transition-colors',
              valor !== v ? 'border-borde bg-superficie text-texto hover:border-neutro-300' : v === 'guardar' ? 'border-listo-fuerte bg-listo-fuerte text-superficie' : 'border-estado-problema bg-estado-problema text-superficie',
            )}
          >
            <Icono nombre={v === 'guardar' ? 'Guardar' : 'Borrar'} tamano={16} />
            {v === 'guardar' ? 'Guardar' : 'Borrar'}
          </button>
        ))}
      </div>
      {/* El renglón ya tiene su lugar: elegir no mueve lo de abajo. */}
      <p role="status" className={cn('mt-2 min-h-10 text-[14px] leading-snug font-semibold', valor === 'borrar' ? 'text-estado-problema-texto' : 'text-listo-texto')}>
        {valor && (valor === 'guardar' ? guardar : borrar)}
      </p>
    </div>
  )
}
