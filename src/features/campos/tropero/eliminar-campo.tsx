import { useEffect, useState } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { toast } from 'sonner'
import { BotonPrincipal } from '@/components/tropero/boton'
import { Icono, type NombreIcono } from '@/components/tropero/icono'
import { Opciones, PanelLateral } from '@/components/tropero/panel-lateral'
import { Motivo, useAccion } from '@/components/tropero/use-accion'
import { useMovimientos } from '@/features/analitica/hooks'
import { eliminarCampo, type QueHacer } from '@/features/campos/api'
import { useCampoElegido } from '@/features/campos/campo-elegido'
import { ElegirCampo, Potreros } from '@/features/hacienda/tropero/entradas-salidas-panel'
import type { CampoMapa } from '@/features/mapa/reglas'
import { hoyLocal } from '@/lib/fecha'
import { cn } from '@/lib/utils'
import { plataDelCampo, rangoDeMeses, tituloDelTramo, type Tramo } from './plata-del-campo'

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
            <Parte icono="Vaca" titulo={losN}>
              <Opciones
                etiqueta="Qué pasa con los animales"
                opciones={[...(destinos.length ? [{ valor: 'pasar' as const, texto: cabezas === 1 ? 'Pasarlo a otro campo' : 'Pasarlos a otro campo' }] : []), { valor: 'borrar' as const, texto: cabezas === 1 ? 'Borrarlo' : 'Borrarlos' }]}
                elegidas={que ? [que] : []}
                onTocar={(v) => (setQue(v), setError(null))}
              />
              {!destinos.length && <p className="mt-3 text-[14.5px] text-texto-suave">Para conservarlos, sumá primero el campo adonde van.</p>}
              {que === 'borrar' && <p className="mt-3 text-[14.5px] text-texto-suave">Se borran con sus caravanas y su historia. Si los vendiste, anotá la venta antes.</p>}
              {que === 'pasar' && (
                <div className="mt-5 flex flex-col gap-5">
                  <ElegirCampo titulo="¿A qué campo van?" identidad={identidad} campos={destinos} valor={destId} onCambio={(id) => (setDestId(id), setPotreroId(null), setError(null))} nota={(id) => animales(cabezasDe(destinos.find((c) => c.id === id)!))} />
                  {dest && (
                    <div>
                      <p className="mb-2.5 text-[14.5px] font-bold text-texto">¿A qué potrero de {dest.nombre}? Tocalo</p>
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
            </Parte>
          )}

          {(pagado.cuantos > 0 || falta.cuantos > 0) && (
            <Parte icono="Plata" titulo={`La plata de ${campo.nombre}`}>
              {/* La línea de tiempo: lo que ya pasó, hoy, y lo que viene. */}
              <ol aria-label="Antes y después de hoy" className="flex flex-col">
                {pagado.cuantos > 0 && (
                  <Momento paso="antes" titulo={tituloDelTramo(movs.data ?? [], campo.id, 'pagado')} tramo={pagado} valor={conPagado} onElegir={(v) => (setConPagado(v), setError(null))} guardar={`Queda en Plata como «${campo.nombre} (eliminado)». Tus totales no cambian.`} borrar="Se borra de Plata. Tus totales cambian." />
                )}
                <li className="flex items-center gap-4 py-1">
                  <span className="relative grid w-[14px] shrink-0 place-items-center self-stretch">
                    {pagado.cuantos > 0 && <span aria-hidden className="absolute top-0 h-1/2 w-[3px] bg-principal" />}
                    {falta.cuantos > 0 && <span aria-hidden className="absolute bottom-0 h-1/2 border-l-[3px] border-dashed border-neutro-300" />}
                    <span aria-hidden className="relative size-[14px] rounded-full bg-tinta" />
                  </span>
                  <span className="rounded-full bg-tinta px-3 py-1 text-[13px] font-bold text-superficie">Hoy, {new Date().toLocaleDateString('es-AR', { day: 'numeric', month: 'long' })}</span>
                </li>
                {falta.cuantos > 0 && (
                  <Momento paso="despues" titulo={tituloDelTramo(movs.data ?? [], campo.id, 'falta')} tramo={falta} valor={conFalta} onElegir={(v) => (setConFalta(v), setError(null))} guardar="Queda en la Agenda, cada uno con su fecha." borrar="Se borra de la Agenda." />
                )}
              </ol>
            </Parte>
          )}
        </>
      )}
    </PanelLateral>
  )
}

/** La entrada, abajo de todo en «Corregir el campo». */
export function BotonEliminarCampo({ onClick }: { onClick: () => void }) {
  return (
    <button type="button" onClick={onClick} className="inline-flex h-10 items-center gap-2 self-start rounded-full border-[1.5px] border-estado-problema/40 bg-superficie px-4 text-[14px] font-bold text-estado-problema-texto transition-colors hover:border-estado-problema hover:bg-estado-problema-suave">
      <Icono nombre="Borrar" tamano={16} />
      Eliminar este campo
    </button>
  )
}

function Parte({ icono, titulo, children }: { icono: NombreIcono; titulo: string; children: React.ReactNode }) {
  return (
    <section aria-label={titulo} className="border-t border-borde py-6 first:border-t-0 first:pt-0">
      <h3 className="mb-3.5 flex items-center gap-2.5 text-[17px] font-bold text-texto">
        <Icono nombre={icono} className="text-principal" />
        {titulo}
      </h3>
      {children}
    </section>
  )
}

/** Un tramo de la línea de tiempo: qué es, de cuándo a cuándo, cuánto, y guardar o borrar. */
function Momento({ paso, titulo, tramo: t, valor, onElegir, guardar, borrar }: { paso: 'antes' | 'despues'; titulo: string; tramo: Tramo; valor: QueHacer | null; onElegir: (v: QueHacer) => void; guardar: string; borrar: string }) {
  const montos = [t.sale > 0 ? `${t.entra > 0 ? '−' : ''}${pesos(t.sale)}` : null, t.entra > 0 ? `${t.sale > 0 ? '+' : ''}${pesos(t.entra)}` : null].filter(Boolean)
  const cuantos = [paso === 'antes' ? `${t.cuantos} ${t.cuantos === 1 ? 'movimiento' : 'movimientos'}` : `${t.cuantos} ${t.cuantos === 1 ? 'pendiente' : 'pendientes'}`, t.vencidos ? `${t.vencidos} ${t.vencidos === 1 ? 'vencido' : 'vencidos'}` : null, t.sinPesos ? `${t.sinPesos} sin pesos todavía` : null].filter(Boolean)
  return (
    <li className="flex gap-4">
      <span aria-hidden className="relative flex w-[14px] shrink-0 justify-center">
        {paso === 'antes' ? <span className="absolute top-7 bottom-0 w-[3px] bg-principal" /> : <span className="absolute top-0 h-7 border-l-[3px] border-dashed border-neutro-300" />}
        <span className={cn('relative mt-[22px] size-[14px] rounded-full', paso === 'antes' ? 'bg-principal' : 'border-[3px] border-neutro-300 bg-fondo')} />
      </span>
      <div role="group" aria-label={titulo} className={cn('my-1.5 min-w-0 flex-1 rounded-[20px] border-[1.5px] p-4 transition-colors', valor === 'guardar' ? 'border-listo bg-listo-suave' : valor === 'borrar' ? 'border-estado-problema/35 bg-estado-problema-suave' : 'border-borde bg-superficie')}>
        <p className="text-[13.5px] font-semibold text-texto-suave">{rangoDeMeses(t.desde, t.hasta)}</p>
        <div className="mt-0.5 flex flex-wrap items-baseline justify-between gap-x-4 gap-y-0.5">
          <h4 className="text-[16.5px] font-bold text-texto">{titulo}</h4>
          {montos.length > 0 && <p className={cn('text-[16.5px] font-bold tabular-nums', valor === 'borrar' ? 'text-estado-problema-texto line-through' : 'text-texto')}>{montos.join('  ')}</p>}
        </div>
        <p className="text-[14px] text-texto-suave">{cuantos.join(' · ')}</p>
        <div className="mt-3 grid grid-cols-2 gap-2">
          {(['guardar', 'borrar'] as const).map((v) => (
            <button
              key={v}
              type="button"
              aria-pressed={valor === v}
              onClick={() => onElegir(v)}
              className={cn(
                'inline-flex h-11 items-center justify-center gap-2 rounded-full border-[1.5px] text-[15px] font-bold transition-colors',
                valor !== v ? 'border-borde bg-superficie text-texto hover:border-neutro-300' : v === 'guardar' ? 'border-listo-fuerte bg-listo-fuerte text-superficie' : 'border-estado-problema bg-estado-problema text-superficie',
              )}
            >
              <Icono nombre={v === 'guardar' ? 'Guardar' : 'Borrar'} tamano={16} />
              {v === 'guardar' ? 'Guardar' : 'Borrar'}
            </button>
          ))}
        </div>
        {valor && (
          <p role="status" className={cn('mt-3 text-[14.5px] font-semibold', valor === 'guardar' ? 'text-listo-texto' : 'text-estado-problema-texto')}>
            {valor === 'guardar' ? guardar : borrar}
          </p>
        )}
      </div>
    </li>
  )
}
