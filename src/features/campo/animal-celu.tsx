import { useMemo, useState } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { toast } from 'sonner'
import { tiempoEnRodeo } from '@/features/hacienda/tiempo-en-rodeo'
import { useLocation, useNavigate, useParams } from 'react-router-dom'
import textura from '@/assets/tropero/textura-campo.webp'
import { BotonChico } from '@/components/tropero/boton'
import { Icono } from '@/components/tropero/icono'
import { useAccion, type ResultadoAccion } from '@/components/tropero/use-accion'
import { useCampoElegido } from '@/features/campos/campo-elegido'
import { useNombres } from '@/features/empresa/use-nombres'
import { usePermiso } from '@/features/empresa/use-permiso'
import type { AnimalConCaravana } from '@/features/hacienda/api'
import { useAnimal, useEventos, useIdentificarAnimal, useLote, usePotreros, useReabrirSinSaber, useSalidasSinIdentificar } from '@/features/hacienda/hooks'
import { categoriaNombre } from '@/features/hacienda/labels'
import { resumirEventos } from '@/features/hacienda/senales'
import { CaravanaDibujo, SinCaravanaDibujo } from '@/features/hacienda/tropero/caravana-dibujo'
import { avisoDelAnimal, desdeCuando, fraseDelAnimal, historiaDelAnimal, loQueHayQueSaber, rasgosDelAnimal, tituloDelAnimal, type Tono } from '@/features/hacienda/tropero/ficha'
import { AnotarleAlgo, CorregirDatos, DarDeBaja } from '@/features/hacienda/tropero/paneles'
import { estadoDe } from '@/features/hacienda/tropero/rodeo'
import { useMapa } from '@/features/mapa/api'
import { CroquisDibujo } from '@/features/mapa/croquis-dibujo'
import { hoyLocal } from '@/lib/fecha'
import { useOnline } from '@/lib/use-online'
import { cn } from '@/lib/utils'
import { otroIgual } from './sin-caravana'
import { SinDatos } from './sin-datos'
import { BAJADA, TARJETA } from './sistema'
import { Encabezado } from './sistema-ui'
import { Autor } from '@/components/tropero/autor'

/**
 * La ficha del animal en el celular (Lau, 17/11), la misma de la compu: la
 * caravana como está en la oreja, qué es y qué hay que hacer, sus datos, dónde
 * está en el croquis y su historia. Quien carga Hacienda le anota, lo corrige,
 * le pone la caravana y le da de baja con los mismos paneles; quien la ve, mira.
 */

const AVISO: Record<Tono, string> = {
  principal: 'bg-principal-suave text-principal',
  bien: 'bg-estado-bien-suave text-estado-bien-texto',
  atencion: 'bg-estado-atencion-suave text-estado-atencion-texto',
  problema: 'bg-estado-problema-suave text-estado-problema-texto',
  neutro: 'bg-superficie-hundida text-texto-suave',
}
const PUNTO: Record<Tono, string> = { principal: 'bg-principal', bien: 'bg-salvia', atencion: 'bg-trigo-500', problema: 'bg-estado-problema', neutro: 'bg-neutro-400' }
const ddmmaa = (f: string) => `${f.slice(8, 10)}/${f.slice(5, 7)}/${f.slice(2, 4)}`

const PRINCIPAL = 'flex min-h-11 items-center justify-center gap-2 rounded-full bg-principal px-4 text-[14.5px] font-bold text-principal-texto'
const SECUNDARIO = 'flex min-h-11 items-center justify-center gap-1.5 rounded-full border-[1.5px] border-principal/55 px-3 text-[14px] font-bold text-principal'

export function AnimalCelu() {
  const { id = '' } = useParams()
  const navigate = useNavigate()
  const { key: entrada, state } = useLocation()
  const { carga } = usePermiso('hacienda')
  const online = useOnline()
  const qc = useQueryClient()
  const [panel, setPanel] = useState<'anotar' | 'corregir' | 'baja' | null>(null)
  const salidasQ = useSalidasSinIdentificar()
  const fueEsta = useIdentificarAnimal()
  const reabrir = useReabrirSinSaber()
  const animal = useAnimal(id)
  // Si la ficha no baja (sin señal), lo que ya trajo la lista alcanza para mostrar quién es.
  const a = animal.data !== undefined ? animal.data : qc.getQueryData<AnimalConCaravana[]>(['animales'])?.find((x) => x.id === id)
  const eventos = useEventos(id)
  const potreros = usePotreros()
  const lote = useLote(a?.lote_id)
  const { campos } = useCampoElegido()
  const { autor } = useNombres()
  const { data: mapa } = useMapa(a?.empresa_id ?? undefined)
  const hoyISO = hoyLocal()
  const resumen = useMemo(() => (eventos.data ? resumirEventos(eventos.data.map((e) => ({ animal_id: e.animal_id, tipo: e.tipo, fecha: e.fecha, datos: e.datos }))).get(id) : undefined), [eventos.data, id])
  // Atrás de verdad: la lista vuelve como estaba. Entrando directo a la ficha no hay atrás.
  const volver = () => (entrada !== 'default' ? navigate(-1) : navigate('/campo/hacienda'))

  if (!a && animal.isLoading) return <div className="m-4 h-[420px] animate-pulse rounded-[20px] bg-superficie-hundida" aria-busy />
  if (!a)
    return (
      <div className="flex flex-col items-start gap-3 px-4 pt-[calc(var(--enc,0px)+12px)]">
        <Volver onClick={volver} />
        {animal.data === null ? <p className="text-texto-suave">No encontramos ese animal.</p> : <SinDatos que="la ficha de este animal" cargando={animal.isFetching} onProbar={() => void animal.refetch()} />}
      </div>
    )

  const activo = a.estado === 'activo'
  const potrero = potreros.data?.find((p) => p.id === a.potrero_id)
  const identidad = campos.find((c) => c.id === potrero?.campo_id)
  const estado = activo ? estadoDe({ id, categoria: a.categoria, fecha_nacimiento: a.fecha_nacimiento, potrero_id: a.potrero_id, caravana_visual: a.caravana_visual, caravana_rfid: a.caravana_rfid }, resumen, hoyISO) : 'nada'
  const aviso = avisoDelAnimal(estado, resumen)
  const evs = (eventos.data ?? []).map((e) => ({ id: e.id, tipo: e.tipo, fecha: e.fecha, datos: e.datos, nota: e.nota }))
  const saber = loQueHayQueSaber(a, resumen, evs, lote.data?.nombre ?? null, new Date(), estado === 'prenada' || estado === 'vacia').filter((f) => f.nombre !== 'Último peso')
  const rasgos = rasgosDelAnimal(a)
  const rodeo = tiempoEnRodeo({ estado: a.estado ?? 'activo', eventos: eventos.data ?? [], createdAt: a.created_at, updatedAt: a.updated_at, hoy: hoyISO, cargando: !eventos.data })
  const datos: { nombre: string; valor: string | null; sub?: string; cargar?: boolean }[] = [
    { nombre: 'Edad', valor: rasgos.find((r) => r.nombre === 'Edad')?.valor ?? null, cargar: true },
    { nombre: 'Raza', valor: rasgos.find((r) => r.nombre !== 'Edad')?.valor ?? null, cargar: true },
    { nombre: 'Último peso', valor: resumen?.ultimoPeso ? `${resumen.ultimoPeso.kg.toLocaleString('es-AR')} kg` : null, sub: resumen?.ultimoPeso ? `el ${ddmmaa(resumen.ultimoPeso.fecha)}` : undefined },
    { nombre: rodeo.nombre, valor: rodeo.valor, sub: rodeo.sub },
  ]
  const campoMapa = mapa?.find((c) => c.potreros.some((p) => p.id === a.potrero_id))
  const historia = historiaDelAnimal(evs, a.created_at)
  const autorDe = (eid: string) => {
    const e = (eventos.data ?? []).find((x) => x.id === eid)
    return e ? autor(e.created_by, e.canal, e.created_at) : null
  }
  // Con Hacienda en «Ve» la ficha se mira, no se corrige (permisos, 13/11).
  const editable = activo && !!a.empresa_id && carga
  const panelAnimal = { id, empresaId: a.empresa_id ?? '', visual: a.caravana_visual, rfid: a.caravana_rfid, potreroId: a.potrero_id }
  const baja = activo ? undefined : (eventos.data ?? []).filter((e) => e.tipo === 'baja').sort((x, y) => y.created_at.localeCompare(x.created_at))[0]
  const salio = baja ? { fecha: baja.fecha, murio: a.estado === 'muerto', corregido: a.estado === 'corregido' } : null
  const sinIdentificar = !!(baja?.datos as Record<string, unknown> | undefined)?.sin_identificar
  const posibles = activo && carga ? (salidasQ.data ?? []).filter((x) => x.posiblesIds.includes(id)) : []
  // Vino de un renglón de varios iguales: se puede pasar a otro sin volver a la lista.
  const iguales = (state as { iguales?: string[] } | null)?.iguales ?? []
  const otro = otroIgual(iguales, id)
  const estadoTexto = a.estado === 'activo' ? 'Activo' : a.estado === 'vendido' ? 'Vendido' : a.estado === 'muerto' ? 'Murió' : a.estado === 'corregido' ? 'Corregido' : 'De baja'

  return (
    // Con otra ficha se arranca arriba y los paneles, vacíos.
    <div key={id} className="h-full overflow-y-auto">
      <div className="flex flex-col gap-6 px-4 pt-[calc(var(--enc,0px)+12px)] pb-[calc(var(--barra,0px)+24px)]">
        <Volver onClick={volver} />

        {otro && (
          <div className={cn(TARJETA, 'flex items-center justify-between gap-3 py-2 pr-2 pl-4')}>
            <p className={BAJADA}>
              Es uno de <b className="font-bold text-texto">{iguales.length.toLocaleString('es-AR')} iguales</b>
            </p>
            <button type="button" onClick={() => navigate(`/campo/hacienda/${otro}`, { replace: true, state })} className={SECUNDARIO}>
              Ver otro
              <Icono nombre="Siguiente" tamano={16} />
            </button>
          </div>
        )}

        {/* La caravana y quién es. */}
        <section aria-labelledby="animal-titulo" className={cn(TARJETA, 'overflow-hidden')}>
          <div className="relative grid h-[210px] place-items-center overflow-hidden bg-tinta">
            <img src={textura} alt="" className="absolute inset-0 size-full object-cover opacity-35" />
            <div className="relative drop-shadow-[0_18px_24px_rgba(0,0,0,0.35)]">
              {a.caravana_visual || a.caravana_rfid ? <CaravanaDibujo visual={a.caravana_visual} rfid={a.caravana_rfid} campo={identidad?.nombre ?? null} ancho={118} /> : <SinCaravanaDibujo ancho={118} onPoner={editable ? () => setPanel('corregir') : undefined} />}
            </div>
          </div>
          <div className="flex flex-col gap-3 p-4">
            <div className="flex flex-wrap items-center gap-2">
              <span className={cn('inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[13px] font-bold', activo ? 'bg-estado-bien-suave text-estado-bien-texto' : 'bg-superficie-hundida text-texto-suave')}>
                <span className={cn('size-2 rounded-full', activo ? 'bg-estado-bien' : 'bg-neutro-400')} />
                {estadoTexto}
              </span>
              {aviso && <span className={cn('rounded-full px-2.5 py-1 text-[13px] font-bold', AVISO[aviso.tono])}>{aviso.texto}</span>}
            </div>
            <h1 id="animal-titulo" className="titulo-display text-[28px] leading-tight text-texto">
              {tituloDelAnimal(a.categoria, a.sexo)}
            </h1>
            {salio && <p className="text-[14.5px] text-texto-suave">{fraseDelAnimal({ fecha_nacimiento: null, raza: null, pelaje: null }, potrero ? { potrero: potrero.nombre, campo: identidad?.nombre ?? null } : null, new Date(), salio)}</p>}
            <dl className="grid grid-cols-2 gap-2">
              {datos.map((d) => (
                <div key={d.nombre} className="flex flex-col gap-0.5 rounded-[14px] bg-fondo px-3 py-2.5">
                  <dt className={BAJADA}>{d.nombre}</dt>
                  <dd className="text-[15px] font-bold text-texto">
                    {d.valor ??
                      (d.cargar && editable ? (
                        <button type="button" onClick={() => setPanel('corregir')} aria-label={`Cargar ${d.nombre.toLowerCase()}`} className="mt-1 inline-flex min-h-11 items-center rounded-full border-[1.5px] border-borde bg-superficie px-4 text-[14px] font-bold text-texto">
                          + Cargar
                        </button>
                      ) : (
                        <span className="font-normal text-texto-suave">{!eventos.data && !d.cargar ? '—' : 'Sin dato'}</span>
                      ))}
                    {d.sub && <span className="block text-[12.5px] font-normal text-texto-suave">{d.sub}</span>}
                  </dd>
                </div>
              ))}
            </dl>
            {editable && (
              <div role="group" aria-label="Qué hacer con este animal" className="grid grid-cols-2 gap-2">
                <button type="button" onClick={() => setPanel('anotar')} className={cn(PRINCIPAL, 'col-span-2')}>
                  <Icono nombre="Agregar" tamano={16} />
                  Anotarle algo
                </button>
                <button type="button" onClick={() => setPanel('corregir')} className={SECUNDARIO}>
                  Corregir datos
                </button>
                <button type="button" onClick={() => setPanel('baja')} className={cn(SECUNDARIO, 'border-borde font-semibold text-texto-suave')}>
                  Dar de baja
                </button>
                {!online && <p className={cn(BAJADA, 'col-span-2')}>Estás sin señal: por ahora podés mirar. Para anotar o corregir, esperá a que vuelva.</p>}
              </div>
            )}
          </div>
        </section>
        {editable && (
          <>
            <AnotarleAlgo animal={panelAnimal} abierto={panel === 'anotar'} onCerrar={() => setPanel(null)} />
            <CorregirDatos animal={{ ...panelAnimal, categoria: a.categoria, fechaNacimiento: a.fecha_nacimiento, raza: a.raza, pelaje: a.pelaje }} abierto={panel === 'corregir'} onCerrar={() => setPanel(null)} />
            <DarDeBaja animal={panelAnimal} abierto={panel === 'baja'} onCerrar={() => setPanel(null)} />
          </>
        )}

        {/* Salió «sin identificar»: la eligió Troppero porque no se supo cuál fue. */}
        {baja && sinIdentificar && (
          <section aria-label="Salió sin identificar" className={cn(TARJETA, 'flex flex-col items-start gap-3 p-4')}>
            <p className="text-[15px] font-semibold text-texto">Figura como {a.estado === 'muerto' ? 'muerta' : 'vendida'} sin identificar</p>
            <p className={BAJADA}>
              El {ddmmaa(baja.fecha).slice(0, 5)} salió una del {potrero?.nombre ?? 'potrero'} y no se supo cuál; la eligió Troppero. Si la ves en el campo, no fue ésta: vuelve al rodeo y la salida queda otra vez sin identificar.
            </p>
            {carga && (
              <BotonQueHace
                hacer={async () => {
                  await reabrir.mutateAsync(id)
                  return () => toast.success('Listo: volvió al rodeo', { description: 'La salida quedó otra vez sin identificar, ya sin ésta entre las posibles.' })
                }}
              >
                Sigue en el campo
              </BotonQueHace>
            )}
          </section>
        )}

        {/* Puede ser la que salió: estaba en ese potrero el día de una salida sin identificar. */}
        {posibles.map((x) => {
          const una = x.pendientes === 1
          const verbo = x.motivo === 'muerte' ? (una ? 'murió' : 'murieron') : una ? 'se vendió' : 'se vendieron'
          const fecha = ddmmaa(x.fecha).slice(0, 5)
          return (
            <section key={`${x.salidaId}:${x.potreroId}:${x.categoria}`} aria-label="¿Fue ésta?" className="flex flex-col items-start gap-3 rounded-[20px] border border-estado-atencion/40 bg-estado-atencion-suave/40 p-4">
              <p className="text-[15px] font-semibold text-texto">¿Fue ésta?</p>
              <p className={BAJADA}>
                El {fecha} {verbo} {x.pendientes} {categoriaNombre(x.categoria, x.pendientes).toLowerCase()} del {potreros.data?.find((p) => p.id === x.potreroId)?.nombre ?? ''} sin decir {una ? 'cuál' : 'cuáles'}. Puede ser {una ? 'la que salió' : 'una de las que salieron'} ({x.posibles} posibles).
              </p>
              <BotonQueHace
                hacer={async () => {
                  await fueEsta.mutateAsync({ animalId: id, salidaId: x.salidaId })
                  return () => toast.success(`Listo: quedó como ${x.motivo === 'muerte' ? 'muerta' : 'vendida'} el ${fecha}`, { description: 'El número del rodeo no cambia: ya estaba restado.' })
                }}
              >
                Sí, fue ésta
              </BotonQueHace>
            </section>
          )
        })}

        {/* Dónde está. */}
        <section aria-labelledby="animal-donde" className={cn(TARJETA, 'flex flex-col gap-3 p-4')}>
          <div className="flex items-baseline justify-between gap-3">
            <h2 id="animal-donde" className="flex items-baseline gap-2 titulo-display text-[20px] text-texto">
              {activo ? 'Dónde está' : 'Dónde estaba'}
              <span>{potrero?.nombre ?? '—'}</span>
            </h2>
            {identidad && (
              <span className="inline-flex items-center gap-1.5 text-[14px] font-semibold text-texto">
                <span className="grid size-5 place-items-center rounded-full text-[11px] font-extrabold text-white" style={{ background: identidad.color }}>
                  {identidad.letra}
                </span>
                {identidad.nombre}
              </span>
            )}
          </div>
          {campoMapa?.potreros.some((p) => p.poligono) && <CroquisDibujo campo={campoMapa} elegido={a.potrero_id} llenar className="h-[200px]" />}
          {potrero && activo ? <p className={BAJADA}>{desdeCuando(evs, potrero.nombre)}</p> : !potrero && <p className={BAJADA}>Todavía no está en un potrero.</p>}
          {!potrero && editable && (
            <button type="button" onClick={() => setPanel('corregir')} className={cn(SECUNDARIO, 'self-start px-4')}>
              Elegir el potrero
            </button>
          )}
        </section>

        {saber.length > 0 && (
          <section aria-labelledby="animal-saber" className={cn(TARJETA, 'p-4')}>
            <Encabezado id="animal-saber" titulo="Lo que hay que saber" bajada="Lo que se cargó de él" />
            <dl className="mt-3 divide-y divide-borde">
              {saber.map((f) => (
                <div key={f.nombre} className="flex items-baseline justify-between gap-3 py-2.5 first:pt-0 last:pb-0">
                  <dt className={BAJADA}>{f.nombre}</dt>
                  <dd className="text-right text-[15px] font-semibold text-texto">{f.valor}</dd>
                </div>
              ))}
            </dl>
          </section>
        )}

        <section aria-labelledby="animal-historia" className={cn(TARJETA, 'p-4')}>
          <Encabezado id="animal-historia" titulo="Su historia" bajada="Todo lo que le pasó. No se borra nunca." />
          {!eventos.data && !eventos.isLoading ? (
            <p className={cn(BAJADA, 'mt-3')}>{online ? 'No pudimos traer su historia. Volvé a entrar en un momento.' : 'Sin señal no se puede ver su historia. Aparece cuando vuelva.'}</p>
          ) : historia.length === 0 ? (
            <p className={cn(BAJADA, 'mt-3')}>Todavía no tiene nada anotado.</p>
          ) : (
            <ol className="mt-3 flex flex-col">
              {historia.map((h, i) => (
                <li key={h.id} className="relative flex gap-3 pb-4 last:pb-0">
                  {i < historia.length - 1 && <span aria-hidden className="absolute top-4 bottom-0 left-[5px] w-px bg-borde" />}
                  <span aria-hidden className={cn('relative mt-1.5 size-[11px] shrink-0 rounded-full', PUNTO[h.tono])} />
                  <div className="min-w-0 flex-1">
                    <p className="flex items-baseline justify-between gap-2">
                      <span className="text-[15px] font-semibold text-texto">{h.titulo}</span>
                      <span className="shrink-0 text-[13px] font-semibold text-texto-suave">
                        {h.dia} {h.anio}
                      </span>
                    </p>
                    {h.detalle && <p className={BAJADA}>{h.detalle}</p>}
                    {autorDe(h.id) && <p className="mt-0.5 text-[12.5px] text-texto"><Autor {...autorDe(h.id)!} /></p>}
                  </div>
                </li>
              ))}
            </ol>
          )}
        </section>
      </div>
    </div>
  )
}

function Volver({ onClick }: { onClick: () => void }) {
  return (
    <button type="button" onClick={onClick} className="-my-2 flex min-h-11 items-center gap-1 self-start pr-3 text-[14px] font-bold text-principal">
      <Icono nombre="Siguiente" tamano={16} className="rotate-180" />
      Hacienda
    </button>
  )
}

/** Guarda algo y su propio aviso desaparece: eso confirma (como en la ficha de la compu). */
function BotonQueHace({ hacer, children }: { hacer: () => Promise<ResultadoAccion>; children: React.ReactNode }) {
  return <BotonChico accion={useAccion(hacer, { sinListo: true })}>{children}</BotonChico>
}
