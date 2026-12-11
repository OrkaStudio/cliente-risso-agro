import { useMemo, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { BotonPrincipal } from '@/components/tropero/boton'
import { useAccion } from '@/components/tropero/use-accion'
import { Icono, type NombreIcono } from '@/components/tropero/icono'
import { Grupo, PanelLateral } from '@/components/tropero/panel-lateral'
import { Segmentos } from '@/components/tropero/segmentos'
import { CampoTexto } from '@/components/tropero/campo-texto'
import { CampoFecha } from '@/components/ui/campo-fecha'
import { elegirCampo, useCampoElegido } from '@/features/campos/campo-elegido'
import { useAnimales, useCrearAnimalesMasivo, useMoverAnimales, useSalidaPorCantidad, useSalidasSinIdentificar } from '@/features/hacienda/hooks'
import { categoriaNombre, especiePorCategoria, type Especie } from '@/features/hacienda/labels'
import { CroquisDibujo } from '@/features/mapa/croquis-dibujo'
import { CaravanasQueSalieron } from './caravanas'
import { usePosibles } from './posibles'
import { useMapa } from '@/features/mapa/api'
import type { CampoMapa } from '@/features/mapa/reglas'
import type { Database } from '@/lib/supabase/types'
import { hoyLocal } from '@/lib/fecha'
import { cn } from '@/lib/utils'
import {
  botonConfirmar,
  categoriasParaContar,
  composicionPorPotrero,
  cuantosTexto,
  OPCIONES_ENTRADA,
  OPCIONES_SALIDA,
  pendientesDeIdentificar,
  seleccionarTraslado,
  tituloListo,
  type Que,
} from './entradas-salidas'

type Categoria = Database['public']['Enums']['categoria_animal']
// Dos pasos cortos (Lau, 30/10): primero el potrero sobre el croquis, después cuántos.
type Paso = 'que' | 'potrero' | 'cuantos' | 'adonde' | 'revisa' | 'listo'
type Resultado = { titulo: string; quedan: string; sinIdentificar: number; mov: Mov }

const ICONO_QUE: Record<string, NombreIcono> = {
  venta: 'Plata',
  muerte: 'Borrar',
  otroCampo: 'Campos',
  correccion: 'Editar',
  compra: 'Plata',
  nacimiento: 'Ternero',
  deOtroCampo: 'Campos',
}

/**
 * Entraron · Salieron (página 35). La hacienda que entra o sale por cantidad,
 * sin leer caravanas: qué pasó → de qué potrero y cuántos, sobre el croquis →
 * revisá (antes y después) → listo, con lo que queda por hacer.
 */
export function EntradasSalidas({
  modo,
  empresaId,
  abierto,
  onCerrar,
  onUnoConCaravana,
}: {
  modo: 'entraron' | 'salieron'
  empresaId: string
  abierto: boolean
  onCerrar: () => void
  /** Entraron · «Uno solo, con su caravana»: abre el alta de a uno. */
  onUnoConCaravana?: () => void
}) {
  const { data: mapa } = useMapa(empresaId)
  const animales = useAnimales()
  const { elegido, campos: identidad } = useCampoElegido()
  const salida = useSalidaPorCantidad()
  const alta = useCrearAnimalesMasivo()
  const mover = useMoverAnimales()

  const [paso, setPaso] = useState<Paso>('que')
  const [q, setQ] = useState<Que | null>(null)
  const [campoId, setCampoId] = useState<string | null>(null)
  const [potreroId, setPotreroId] = useState<string | null>(null)
  const [destCampoId, setDestCampoId] = useState<string | null>(null)
  const [destinoId, setDestinoId] = useState<string | null>(null)
  const [tropaDestino, setTropaDestino] = useState('')
  const reintentoTraslado = useRef<{ datos: string; id: string } | null>(null)
  const [cuantos, setCuantos] = useState<Partial<Record<Categoria, number>>>({})
  const [cuando, setCuando] = useState<'hoy' | 'otro'>('hoy')
  const [fecha, setFecha] = useState(hoyLocal())
  const [error, setError] = useState<string | null>(null)
  const [hecho, setHecho] = useState<Resultado | null>(null)
  const [caravanas, setCaravanas] = useState<string[]>([])
  const [especieElegida, setEspecie] = useState<Especie | null>(null)

  const campos = useMemo(() => (mapa ?? []).filter((c) => c.potreros.length > 0), [mapa])
  const salidasQ = useSalidasSinIdentificar()
  // Lo que hay de verdad en cada potrero: sin las salidas sin identificar.
  const comp = useMemo(() => composicionPorPotrero(animales.data ?? [], salidasQ.data ?? []), [animales.data, salidasQ.data])
  const cabezasDe = (campoId: string) => (mapa ?? []).find((c) => c.id === campoId)?.potreros.reduce((t, p) => t + [...(comp.get(p.id)?.values() ?? [])].reduce((u, h) => u + h.total, 0), 0) ?? 0
  const campo = campos.find((c) => c.id === campoId) ?? null
  const potrero = campo?.potreros.find((p) => p.id === potreroId) ?? null
  const destCampo = campos.find((c) => c.id === destCampoId) ?? null
  const destino = destCampo?.potreros.find((p) => p.id === destinoId) ?? null
  const enPotrero = potreroId ? comp.get(potreroId) : undefined
  const items = Object.entries(cuantos)
    .filter(([, n]) => (n ?? 0) > 0)
    .map(([categoria, cantidad]) => ({ categoria: categoria as Categoria, cantidad: cantidad! }))
  const total = items.reduce((s, it) => s + it.cantidad, 0)
  const mueve = q && (q.modo === 'salieron' ? q.que === 'otroCampo' : q.que === 'deOtroCampo')
  const sacan = q?.modo === 'salieron' || (q?.modo === 'entraron' && q.que === 'deOtroCampo')
  // Primero la especie, después la categoría. En una salida, sólo las que hay en el potrero.
  const especies: Especie[] = sacan
    ? (['bovino', 'ovino', 'equino'] as Especie[]).filter((e) => [...(enPotrero?.keys() ?? [])].some((c) => especiePorCategoria[c] === e && (enPotrero!.get(c)!.total ?? 0) > 0))
    : ['bovino', 'ovino', 'equino']
  const especie: Especie = especieElegida && especies.includes(especieElegida) ? especieElegida : (especies[0] ?? 'bovino')
  const cabezasEn = (id: string | null) => (id ? [...(comp.get(id)?.values() ?? [])].reduce((t, h) => t + h.total, 0) : 0)
  const lado = (c: CampoMapa | null, p: { id: string; nombre: string } | null, delta: number): Lado | undefined =>
    c && p ? { letra: identidad.find((i) => i.id === c.id), campo: c.nombre, potrero: p.nombre, antes: cabezasEn(p.id), despues: cabezasEn(p.id) + delta } : undefined
  // El movimiento, para mostrarlo: de dónde sale, a dónde llega y cómo cambian los números.
  const mov: Mov | null = q
    ? {
        que: cuantosTexto(items),
        origen: sacan ? lado(campo, potrero, -total) : undefined,
        destino: mueve ? lado(destCampo, destino, total) : !sacan ? lado(campo, potrero, total) : undefined,
        fin:
          q.modo === 'salieron' && q.que !== 'otroCampo'
            ? { texto: q.que === 'venta' ? 'Vendidos' : q.que === 'muerte' ? 'Murieron' : 'Cargados de más', icono: q.que === 'venta' ? 'Plata' : 'Borrar' }
            : undefined,
        inicio: q.modo === 'entraron' && q.que !== 'deOtroCampo' ? { texto: q.que === 'compra' ? 'Comprados' : q.que === 'nacimiento' ? 'Nacieron' : 'Faltaban cargar', icono: q.que === 'compra' ? 'Plata' : q.que === 'nacimiento' ? 'Ternero' : 'Editar' } : undefined,
      }
    : null
  const posibles = usePosibles((a) => a.estado === 'activo' && a.potrero_id === potreroId && !!a.categoria && !!cuantos[a.categoria])
    .map((a) => ({ ...a, caravana: a.id }))
  const categoriaDe = new Map(posibles.map((a) => [a.id, a.categoria]))
  const identificadasPor = (categoria: Categoria, ids = caravanas) =>
    ids.filter((id) => categoriaDe.get(id) === categoria).length
  const puedeElegir = (id: string, elegidas: string[]) => {
    const categoria = categoriaDe.get(id)
    return !!categoria && identificadasPor(categoria, elegidas) < (cuantos[categoria] ?? 0)
  }
  const puedeIdentificar = mueve || (q?.modo === 'salieron' && (q.que === 'venta' || q.que === 'muerte'))
  const delOrigen = (animales.data ?? []).flatMap((a) =>
    a.id && a.categoria && a.estado === 'activo' && a.potrero_id === potreroId
      ? [{ id: a.id, categoria: a.categoria, caravana: !!(a.caravana_visual || a.caravana_rfid), lote: a.lote_id }]
      : [])
  const idsTraslado = mueve ? seleccionarTraslado(delOrigen, items, caravanas) : null
  const requiereTropa = !!idsTraslado?.some((id) => delOrigen.some((a) => a.id === id && a.lote))

  function limpiarDestino() {
    setDestCampoId(null)
    setDestinoId(null)
    setTropaDestino('')
  }

  function reiniciar() {
    setPaso('que')
    setQ(null)
    setPotreroId(null)
    limpiarDestino()
    setCuantos({})
    setCuando('hoy')
    setFecha(hoyLocal())
    setError(null)
    setHecho(null)
    setCaravanas([])
    reintentoTraslado.current = null
  }
  function cerrar() {
    reiniciar()
    onCerrar()
  }
  function elegirQue(nuevo: Que) {
    setQ(nuevo)
    const visto = campos.find((c) => c.id === elegido?.id)
    const traslado = nuevo.que === 'deOtroCampo' || nuevo.que === 'otroCampo'
    const elegibles = nuevo.modo === 'salieron' ? campos.filter((c) => cabezasDe(c.id) > 0) : campos
    setCampoId(traslado ? null : (visto?.id ?? (elegibles.length === 1 ? elegibles[0]?.id ?? null : null)))
    setPotreroId(null)
    setCuantos({})
    setCaravanas([])
    limpiarDestino()
    setPaso('potrero')
  }

  async function confirmar() {
    if (!q || !campo || !potrero || !mov || total === 0) return 'falta'
    if (sacan && items.some(({ categoria, cantidad }) => cantidad > (enPotrero?.get(categoria)?.total ?? 0))) {
      setError('Cambió la cantidad del potrero. Volvé a revisar cuántos quedan.')
      return 'falta'
    }
    setError(null)
    const antes = [...(enPotrero?.values() ?? [])].reduce((s, h) => s + h.total, 0)
    {
      if (q.modo === 'salieron' && q.que !== 'otroCampo') {
        const r = await salida.mutateAsync({ empresaId, potreroId: potrero.id, items, motivo: q.que === 'venta' ? 'venta' : q.que === 'muerte' ? 'muerte' : 'correccion', fecha: cuando === 'hoy' ? hoyLocal() : fecha, caravanas: posibles.filter((a) => caravanas.includes(a.id)).map((a) => a.rfid ?? a.visual!) })
        setHecho({ titulo: tituloListo(q, items), quedan: `En el ${potrero.nombre} quedan ${antes - r.salieron}.`, sinIdentificar: r.sinIdentificar, mov })
      } else if (mueve) {
        if (!destCampo || !destino || campo.id === destCampo.id || !idsTraslado?.length || (requiereTropa && !tropaDestino.trim())) return 'falta'
        const datos = JSON.stringify([potrero.id, destino.id, items, caravanas, tropaDestino.trim()])
        if (reintentoTraslado.current?.datos !== datos) {
          reintentoTraslado.current = { datos, id: crypto.randomUUID() }
        }
        await mover.mutateAsync({
          empresaId, operacionId: reintentoTraslado.current.id,
          potreroOrigenId: potrero.id, potreroDestinoId: destino.id, loteId: null,
          seleccion: { animalIds: idsTraslado },
          destino: requiereTropa ? { nuevoNombre: tropaDestino.trim() } : undefined,
        })
        setHecho({ titulo: tituloListo(q, items), quedan: `Ahora están en el ${destino.nombre} de ${destCampo.nombre}.`, sinIdentificar: 0, mov })
      } else {
        await alta.mutateAsync({ empresaId, campoId, origen: q.que === 'compra' ? 'compra' : q.que === 'nacimiento' ? 'nacimiento' : 'correccion', bloques: [{ potreroId: potrero.id, items }] })
        setHecho({ titulo: tituloListo(q, items), quedan: `En el ${potrero.nombre} ahora hay ${antes + total}.`, sinIdentificar: 0, mov })
      }
    }
  }
  // Guarda y pasa a su pantalla de «listo», que ya dice qué cambió: el botón no dice «Listo».
  // Si no sale, el motivo lo dice el botón.
  const confirmarAccion = useAccion(confirmar, { sinListo: true, alTerminar: () => setPaso('listo') })

  const titulo =
    paso === 'que'
      ? modo === 'salieron'
        ? 'Salieron'
        : 'Entraron'
      : paso === 'listo'
        ? (hecho?.titulo ?? 'Listo')
        : paso === 'revisa'
          ? 'Revisá'
          : paso === 'adonde'
            ? '¿A qué potrero van?'
            : q
              ? ((q.modo === 'salieron' ? OPCIONES_SALIDA : OPCIONES_ENTRADA).find((o) => o.que === q.que)?.titulo ?? '')
              : ''
  const bajada =
    paso === 'que'
      ? modo === 'salieron'
        ? '¿Qué pasó?'
        : '¿De dónde vienen?'
      : paso === 'potrero'
        ? sacan
          ? '¿De qué potrero salen?'
          : '¿A qué potrero entran?'
        : paso === 'cuantos'
          ? `¿Cuántos ${sacan ? 'salen del' : 'entran al'} ${potrero?.nombre ?? ''}?`
        : paso === 'adonde'
          ? `${cuantosTexto(items)} del ${potrero?.nombre ?? ''}${campo ? ` de ${campo.nombre}` : ''}. Elegí el campo y tocá el potrero.`
          : undefined

  const pie =
    paso === 'potrero' ? (
      <BotonPrincipal icono="Siguiente" disabled={!potreroId} onClick={() => setPaso('cuantos')}>
        {potrero ? `Seguir con el ${potrero.nombre}` : 'Tocá un potrero'}
      </BotonPrincipal>
    ) : paso === 'cuantos' ? (
      <BotonPrincipal icono="Siguiente" disabled={!potreroId || total === 0} onClick={() => setPaso(mueve ? 'adonde' : 'revisa')}>
        {total === 0 ? 'Contá cuántos' : `Revisar: ${cuantosTexto(items)}`}
      </BotonPrincipal>
    ) : paso === 'adonde' ? (
      <BotonPrincipal icono="Siguiente" disabled={!destino || campo?.id === destCampo?.id} onClick={() => setPaso('revisa')}>
        {destino ? `Revisar: al ${destino.nombre}` : 'Tocá el potrero'}
      </BotonPrincipal>
    ) : paso === 'revisa' && q ? (
      <BotonPrincipal icono="Siguiente" accion={confirmarAccion} disabled={confirmarAccion.estado === 'reposo' && !!mueve && (!idsTraslado?.length || (requiereTropa && !tropaDestino.trim()))}>
        {botonConfirmar(q, items, destino?.nombre)}
      </BotonPrincipal>
    ) : paso === 'listo' ? (
      <BotonPrincipal icono="Siguiente" onClick={cerrar}>
        Volver a Hacienda
      </BotonPrincipal>
    ) : undefined

  return (
    <PanelLateral
      abierto={abierto}
      onCerrar={cerrar}
      titulo={titulo}
      bajada={bajada}
      pie={pie}
      ancho={paso === 'potrero' || paso === 'cuantos' || paso === 'adonde'}
      onVolver={paso !== 'que' && paso !== 'listo' ? () => setPaso(paso === 'revisa' ? (mueve ? 'adonde' : 'cuantos') : paso === 'adonde' ? 'cuantos' : paso === 'cuantos' ? 'potrero' : 'que') : undefined}
    >
      {paso === 'que' && (
        <ul className="flex flex-col gap-3">
          {(modo === 'salieron' ? OPCIONES_SALIDA : OPCIONES_ENTRADA)
            .filter((o) => campos.length > 1 || (o.que !== 'otroCampo' && o.que !== 'deOtroCampo'))
            .map((o) => (
              <li key={o.que}>
                <button
                  type="button"
                  onClick={() => elegirQue(modo === 'salieron' ? { modo, que: o.que as never } : { modo, que: o.que as never })}
                  className="flex w-full items-center gap-4 rounded-[18px] bg-superficie px-5 py-4 text-left transition-colors hover:bg-superficie-hundida"
                >
                  <span className="grid size-11 shrink-0 place-items-center rounded-full bg-superficie-hundida text-texto">
                    <Icono nombre={ICONO_QUE[o.que] ?? 'Hacienda'} />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block font-heading text-[18px] font-extrabold text-texto">{o.titulo}</span>
                    <span className="block text-[14px] text-texto-suave">{o.bajada}</span>
                  </span>
                  <Icono nombre="Siguiente" tamano={16} />
                </button>
              </li>
            ))}
          {modo === 'entraron' && onUnoConCaravana && (
            <li>
              <button
                type="button"
                onClick={() => {
                  cerrar()
                  onUnoConCaravana()
                }}
                className="flex w-full items-center gap-4 rounded-[18px] border-[1.5px] border-dashed border-borde px-5 py-4 text-left transition-colors hover:bg-superficie"
              >
                <span className="grid size-11 shrink-0 place-items-center rounded-full bg-superficie-hundida text-texto">
                  <Icono nombre="Caravana" />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block font-heading text-[18px] font-extrabold text-texto">Uno solo, con su caravana</span>
                  <span className="block text-[14px] text-texto-suave">Un toro que compraste, por ejemplo: lo cargás con su número</span>
                </span>
                <Icono nombre="Siguiente" tamano={16} />
              </button>
            </li>
          )}
        </ul>
      )}

      {paso === 'potrero' && q && (
        <div className="flex min-h-0 flex-col gap-4">
          {mueve ? (
            <ElegirCampo
              titulo="Vienen de"
              identidad={identidad}
              campos={campos}
              valor={campoId}
              onCambio={(id) => { setCampoId(id); setPotreroId(null); setCuantos({}); setCaravanas([]); limpiarDestino() }}
              apagado={(id) => cabezasDe(id) === 0}
              nota={(id) => (cabezasDe(id) === 0 ? 'sin hacienda' : `${cabezasDe(id)} cab`)}
            />
          ) : (
            <ElegirCampo compacto titulo="Campo" identidad={identidad} campos={campos} valor={campoId} onCambio={(id) => { setCampoId(id); setPotreroId(null); setCuantos({}); setCaravanas([]) }} />
          )}
          {mueve && !campoId ? (
            <p className="rounded-[14px] border-[1.5px] border-dashed border-borde px-4 py-5 text-center text-[14.5px] text-texto-suave">Elegí de qué campo vienen.</p>
          ) : (
            campo && (
              <Potreros
                campo={campo}
                elegido={potreroId}
                grande
                // Tocar el potrero ya es la respuesta: pasa solo a contar.
                onElegir={(id) => (setPotreroId(id), setCuantos({}), setCaravanas([]), setPaso('cuantos'))}
                apagado={sacan ? (p) => q.que === 'correccion'
                  ? ![...(comp.get(p.id)?.values() ?? [])].some((h) => h.total > 0 && h.sinCaravana > 0)
                  : cabezasEn(p.id) === 0 : undefined}
                dato={(p) => {
                  const n = [...(comp.get(p.id)?.values() ?? [])].reduce((s, h) => s + h.total, 0)
                  return n ? `${n} cab` : null
                }}
              />
            )
          )}
        </div>
      )}

      {paso === 'cuantos' && q && campo && potrero && (
        <div className="flex flex-col gap-4">
          {/* El potrero elegido, chico y marcado: se ve dónde, sin ocupar la pantalla. */}
          <div className="flex items-center gap-3 rounded-[16px] bg-superficie p-2 pr-4">
            <div className="h-[84px] w-[132px] shrink-0 overflow-hidden rounded-[12px]">
              {potrero.poligono && potrero.poligono.length >= 3 ? (
                <CroquisDibujo campo={campo} elegido={potrero.id} llenar className="size-full rounded-[12px]" />
              ) : (
                <span className="grid size-full place-items-center bg-pasto-oscuro/20 text-[13px] font-semibold text-texto-suave">Sin dibujar</span>
              )}
            </div>
            <div className="min-w-0 flex-1">
              <p className="t-cifra font-bold text-texto">{potrero.nombre}</p>
              <p className="mt-1 truncate text-[13.5px] text-texto-suave">
                {campo.nombre} · hoy hay {cabezasEn(potrero.id)}
              </p>
            </div>
            <button type="button" onClick={() => setPaso('potrero')} className="shrink-0 inline-flex h-9 items-center gap-1.5 rounded-full border-[1.5px] border-borde bg-superficie px-3.5 text-[14px] font-bold text-texto transition-colors hover:border-principal hover:text-principal">
              Cambiar
            </button>
          </div>
          {especies.length > 1 && <Segmentos etiqueta="Especie" opciones={especies.map((e) => ({ valor: e, texto: NOMBRE_ESPECIE[e] }))} valor={especie} onCambio={setEspecie} />}
          <Contar filas={categoriasParaContar(q, enPotrero, especie)} cuantos={cuantos} setCuantos={(v) => { setCuantos(v); setCaravanas([]) }} potrero={potrero.nombre} sacan={!!sacan} />
        </div>
      )}

      {paso === 'adonde' && (
        <>
          {mov && (
            <div className="mb-5">
              <Movimiento m={mov} />
            </div>
          )}
          <div className="mb-4 rounded-[18px] bg-superficie p-4">
            <ElegirCampo titulo="Llegan a" identidad={identidad} campos={campos} valor={destCampoId} onCambio={(id) => { setDestCampoId(id); setDestinoId(null); setTropaDestino('') }} excepto={campoId} />
          </div>
          {destCampo && <Potreros campo={destCampo} elegido={destinoId} onElegir={setDestinoId} />}
        </>
      )}

      {paso === 'revisa' && q && potrero && mov && (
        <Revisa
          mov={mov}
          q={q}
          items={items}
          antes={[...(enPotrero?.values() ?? [])].reduce((s, h) => s + h.total, 0)}
          potrero={potrero.nombre}
          destino={destino ? `${destino.nombre} de ${destCampo?.nombre}` : null}
          pendientes={q.modo === 'salieron' && q.que !== 'otroCampo' ? pendientesDeIdentificar(items.map((it) => ({ ...it, cantidad: it.cantidad - identificadasPor(it.categoria) })), enPotrero) : 0}
          caravanas={
            puedeIdentificar && posibles.length > 0 ? (
              <CaravanasQueSalieron posibles={posibles} elegidas={caravanas} onCambio={setCaravanas} cuantas={total} puedeElegir={puedeElegir} traslado={!!mueve} conDespues={!mueve} />
            ) : null
          }
          cuando={cuando}
          setCuando={setCuando}
          fecha={fecha}
          setFecha={setFecha}
        />
      )}

      {paso === 'revisa' && mueve && (
        <>
          <p className="mt-3 text-sm text-texto-suave">Las caravanas que elegís viajan con el movimiento. Si faltan animales, Troppero completa por categoría.</p>
          {requiereTropa && (
            <CampoTexto className="mt-3" etiqueta="Nombre de la nueva tropa en destino" value={tropaDestino} onChange={(e) => setTropaDestino(e.target.value)} />
          )}
        </>
      )}
      {paso === 'listo' && hecho && q && (
        <div>
          <span className="grid size-12 place-items-center rounded-full bg-estado-bien text-superficie">
            <Icono nombre="Guardar" />
          </span>
          <div className="mt-5">
            <Movimiento m={hecho.mov} hecho />
          </div>
          <ul className="mt-5 divide-y divide-borde border-y border-borde">
            {hecho.sinIdentificar > 0 && (
              <Siguiente icono="Caravana" titulo={`${hecho.sinIdentificar} sin identificar`} bajada="Ya se restaron del número; las fichas no cambian. Cuando sepas cuál fue, lo decís desde la ficha del animal o desde Hacienda." />
            )}
            {q.modo === 'salieron' && q.que === 'venta' && <Siguiente icono="Comprobante" titulo="La liquidación" bajada="Cuando llegue, sacale una foto desde Plata." />}
            {q.modo === 'entraron' && q.que === 'compra' && <Siguiente icono="Comprobante" titulo="La liquidación" bajada="Cuando llegue, sacale una foto desde Plata." />}
            {q.modo === 'entraron' && (q.que === 'compra' || q.que === 'nacimiento' || q.que === 'correccion') && (
              <Siguiente icono="Caravana" titulo="Caravanearlos" bajada="Entran sin caravana: cuando se las pongas, las cargás con la planilla." />
            )}
            {sacan && (
              <li className="flex items-center gap-4 py-3.5">
                <span className="text-principal">
                  <Icono nombre="Agregar" />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block text-[15px] font-bold text-texto">Sumar de otro potrero</span>
                  <span className="block text-[13.5px] text-texto-suave">Lo mismo, con hacienda de otro potrero.</span>
                </span>
                <button
                  type="button"
                  onClick={() => {
                    const que = q
                    reiniciar()
                    elegirQue(que)
                  }}
                  className="inline-flex h-9 items-center rounded-full border-[1.5px] border-principal px-3.5 text-[14px] font-bold text-principal hover:bg-principal-suave"
                >
                  Sumar
                </button>
              </li>
            )}
          </ul>
        </div>
      )}

      {error && <p className="mt-5 rounded-[14px] bg-estado-problema-suave px-4 py-3 text-[14px] font-semibold text-estado-problema-texto">{error}</p>}
    </PanelLateral>
  )
}

/**
 * El croquis si el campo está dibujado; los potreros sin dibujar, como botones
 * debajo con su aviso y el atajo para dibujarlos (no traban la carga).
 * `grande`: el croquis llena el alto del panel (el paso de elegir el potrero).
 */
export function Potreros(props: React.ComponentProps<typeof CroquisDibujo> & { onElegir: (id: string) => void; grande?: boolean }) {
  const { campo, grande, ...resto } = props
  const navigate = useNavigate()
  const sueltos = campo.potreros.filter((p) => !p.poligono || p.poligono.length < 3)
  const todosSueltos = sueltos.length === campo.potreros.length
  return (
    <div className="flex flex-col gap-3">
      {!todosSueltos && <CroquisDibujo {...resto} campo={campo} llenar={grande} className={grande ? 'h-[min(46dvh,440px)]' : undefined} />}
      {sueltos.length > 0 && (
        <div className={cn('flex flex-col gap-2', !todosSueltos && 'rounded-[16px] border-[1.5px] border-dashed border-borde p-3')}>
          {!todosSueltos && (
            <p className="flex flex-wrap items-baseline justify-between gap-x-3 text-[13.5px] text-texto-suave">
              <span>Sin dibujar en el mapa</span>
              <button
                type="button"
                onClick={() => {
                  elegirCampo(campo.id)
                  navigate('/campos')
                }}
                className="inline-flex h-9 items-center gap-1.5 rounded-full border-[1.5px] border-borde bg-superficie px-3.5 text-[14px] font-bold text-texto transition-colors hover:border-principal hover:text-principal"
              >
                Dibujarlos en Campos
              </button>
            </p>
          )}
          <BotonesPotrero {...props} potreros={sueltos} />
        </div>
      )}
    </div>
  )
}

function BotonesPotrero({ potreros, elegido, onElegir, dato, apagado }: React.ComponentProps<typeof Potreros> & { potreros: CampoMapa['potreros'] }) {
  return (
    <div className="flex flex-wrap gap-2">
      {potreros.map((p) => {
        const off = apagado?.(p) ?? false
        const d = dato?.(p)
        return (
          <button
            key={p.id}
            type="button"
            disabled={off}
            aria-pressed={elegido === p.id}
            onClick={() => onElegir(p.id)}
            className={cn(
              'flex min-w-[64px] flex-col items-center rounded-[14px] border-[1.5px] px-3 py-2 transition-colors disabled:opacity-40',
              elegido === p.id ? 'border-principal bg-principal text-principal-texto' : 'border-borde bg-superficie text-texto hover:border-neutro-300',
            )}
          >
            <span className="t-cifra font-bold">{p.nombre}</span>
            {d && <span className="mt-0.5 text-[11.5px] font-semibold opacity-80">{d}</span>}
          </button>
        )
      })}
    </div>
  )
}

type Identidad = { id: string; nombre: string; letra: string; color: string }

function Letra({ c }: { c: Identidad | undefined }) {
  if (!c) return null
  return (
    <span className="grid size-[22px] shrink-0 place-items-center rounded-[6px] text-[11px] font-extrabold text-white" style={{ background: c.color }}>
      {c.letra}
    </span>
  )
}

/** Qué campo: con su letra y su color, los mismos de la barra lateral. */
export function ElegirCampo({
  titulo,
  identidad,
  campos,
  valor,
  onCambio,
  excepto,
  apagado,
  nota,
  compacto = false,
}: {
  apagado?: (id: string) => boolean
  nota?: (id: string) => string
  /** Con un campo ya elegido, una línea «El Bajo · Cambiar» en vez de todos los botones. */
  compacto?: boolean
  titulo: string
  identidad: Identidad[]
  campos: CampoMapa[]
  valor: string | null
  onCambio: (id: string) => void
  excepto?: string | null
}) {
  const opciones = campos.filter((c) => c.id !== excepto)
  const de = (id: string) => identidad.find((i) => i.id === id)
  const [abierto, setAbierto] = useState(false)
  const actual = opciones.find((c) => c.id === valor)
  if (compacto && actual && !abierto && opciones.length <= 4)
    return (
      <p className="flex items-center gap-2 text-[15px] font-bold text-texto">
        <Letra c={de(actual.id)} />
        {actual.nombre}
        {opciones.length > 1 && (
          <button type="button" onClick={() => setAbierto(true)} className="ml-1.5 inline-flex h-9 items-center gap-1.5 rounded-full border-[1.5px] border-borde bg-superficie px-3.5 text-[14px] font-bold text-texto transition-colors hover:border-principal hover:text-principal">
            Cambiar
          </button>
        )}
      </p>
    )
  if (opciones.length > 4)
    return (
      <label className="mb-3 flex items-center gap-3">
        <span className="w-[92px] shrink-0 text-[14px] font-semibold text-texto-suave">{titulo}</span>
        <Letra c={valor ? de(valor) : undefined} />
        <select
          aria-label="Campo"
          value={valor ?? ''}
          onChange={(e) => onCambio(e.target.value)}
          className="h-11 min-w-0 flex-1 rounded-full border-[1.5px] border-borde bg-superficie px-4 text-[15px] font-semibold text-texto"
        >
          {!valor && <option value="">Elegí el campo</option>}
          {opciones.map((c) => (
            <option key={c.id} value={c.id}>
              {c.nombre}
            </option>
          ))}
        </select>
      </label>
    )
  return (
    <div>
      <p className="mb-2.5 text-[14.5px] font-bold text-texto">{titulo}</p>
      <div role="radiogroup" aria-label={titulo} className="flex flex-wrap gap-2">
        {opciones.map((c) => (
          <button
            key={c.id}
            type="button"
            role="radio"
            aria-checked={valor === c.id}
            disabled={apagado?.(c.id)}
            onClick={() => onCambio(c.id)}
            className={cn(
              'inline-flex h-11 items-center gap-2 rounded-full border-[1.5px] px-3.5 text-[15px] font-bold transition-colors disabled:cursor-not-allowed disabled:opacity-45',
              valor === c.id ? 'border-tinta bg-tinta text-superficie' : 'border-borde bg-superficie text-texto hover:border-neutro-300',
            )}
          >
            <Letra c={de(c.id)} />
            {c.nombre}
            {nota && <span className={cn('text-[12.5px] font-semibold', valor === c.id ? 'text-superficie/75' : 'text-texto-suave')}>{nota(c.id)}</span>}
          </button>
        ))}
      </div>
    </div>
  )
}


/** Cuántos de cada categoría: − número + (en una salida, hasta lo que hay). */
function Contar({
  filas,
  cuantos,
  setCuantos,
  potrero,
  sacan,
}: {
  filas: { categoria: Categoria; max: number | null; hay: number }[]
  cuantos: Partial<Record<Categoria, number>>
  setCuantos: (f: (c: Partial<Record<Categoria, number>>) => Partial<Record<Categoria, number>>) => void
  potrero: string
  sacan: boolean
}) {
  if (filas.length === 0) return <p className="text-[14.5px] text-texto-suave">En el {potrero} no hay hacienda.</p>
  // Una ficha por categoría, en grilla: entran todas a la vista, sin una lista larga.
  return (
    <ul className="grid grid-cols-2 gap-2.5 sm:grid-cols-3">
      {filas.map((f) => {
        const n = cuantos[f.categoria] ?? 0
        const tope = f.max ?? 9999
        const poner = (v: number) => setCuantos((c) => ({ ...c, [f.categoria]: Math.max(0, Math.min(tope, v)) }))
        const nombre = categoriaNombre(f.categoria, 2)
        return (
          <li key={f.categoria} className={cn('flex flex-col gap-2 rounded-[16px] border-[1.5px] p-3 transition-colors', n ? 'border-principal bg-principal-suave/50' : 'border-borde bg-superficie')}>
            <span className="min-w-0">
              <span className="block truncate text-[15px] font-bold text-texto">{nombre}</span>
              <span className="block truncate text-[12.5px] text-texto-suave">
                {sacan ? `de ${f.hay}${f.max !== null && f.max < f.hay ? ` · ${f.max} sin caravana` : ''}` : f.hay > 0 ? `hoy hay ${f.hay}` : '\u00a0'}
              </span>
            </span>
            <span className="flex items-center justify-between gap-1">
              <button type="button" aria-label={`Uno menos: ${nombre}`} onClick={() => poner(n - 1)} disabled={n === 0} className="grid size-9 shrink-0 place-items-center rounded-full bg-superficie-hundida text-[18px] font-bold text-texto disabled:opacity-30">
                −
              </button>
              <input
                aria-label={`Cuántos ${nombre.toLowerCase()}`}
                inputMode="numeric"
                value={n || ''}
                placeholder="0"
                onFocus={(e) => e.target.select()}
                onChange={(e) => poner(Number(e.target.value.replace(/\D/g, '')) || 0)}
                className={cn('cifra w-12 min-w-0 bg-transparent text-center text-[24px] font-bold outline-none placeholder:text-texto-suave/50', n ? 'text-texto' : 'text-texto-suave')}
              />
              <button type="button" aria-label={`Uno más: ${nombre}`} onClick={() => poner(n + 1)} disabled={n >= tope} className="grid size-9 shrink-0 place-items-center rounded-full bg-principal text-[18px] font-bold text-principal-texto disabled:opacity-30">
                +
              </button>
            </span>
          </li>
        )
      })}
    </ul>
  )
}

function Revisa({
  q,
  items,
  antes,
  potrero,
  destino,
  pendientes,
  cuando,
  setCuando,
  fecha,
  setFecha,
  caravanas,
  mov,
}: {
  mov: Mov
  caravanas: React.ReactNode
  q: Que
  items: { categoria: Categoria; cantidad: number }[]
  antes: number
  potrero: string
  destino: string | null
  pendientes: number
  cuando: 'hoy' | 'otro'
  setCuando: (v: 'hoy' | 'otro') => void
  fecha: string
  setFecha: (v: string) => void
}) {
  void items
  void antes
  void potrero
  void destino
  return (
    <div>
      <Movimiento m={mov} />
      {q.modo === 'salieron' && q.que !== 'otroCampo' && (
        <Grupo titulo="Cuándo" className="mt-6">
          <Segmentos etiqueta="Cuándo" opciones={[{ valor: 'hoy', texto: 'Hoy' }, { valor: 'otro', texto: 'Otro día' }]} valor={cuando} onCambio={setCuando} />
          {cuando === 'otro' && (
            <div className="mt-3">
              <CampoFecha value={fecha} onChange={setFecha} ariaLabel="Qué día" max={hoyLocal()} />
              <p className="mt-2 text-sm text-texto-suave">La fecha se guarda en el historial. Las caravanas disponibles corresponden al potrero de hoy.</p>
            </div>
          )}
        </Grupo>
      )}
      {caravanas && (
        <Grupo titulo="Las caravanas" className="mt-6">
          {caravanas}
        </Grupo>
      )}
      {pendientes > 0 && (
        <p className="mt-6 rounded-[14px] bg-superficie px-4 py-3 text-[14.5px] text-texto">
          Salen primero los que no tienen caravana. De los que tienen, <b>{pendientes}</b> {pendientes === 1 ? 'queda' : 'quedan'} «sin identificar»: se restan del número ahora y las fichas no cambian hasta que digas cuál fue.
        </p>
      )}
      {q.modo === 'salieron' && q.que === 'correccion' && (
        <p className="mt-6 rounded-[14px] bg-superficie px-4 py-3 text-[14.5px] text-texto-suave">No cuenta como venta ni como muerte: es un error de carga. Quedan en la historia como «corregidos».</p>
      )}
    </div>
  )
}

function Siguiente({ icono, titulo, bajada }: { icono: NombreIcono; titulo: string; bajada: string }) {
  return (
    <li className="flex items-center gap-4 py-3.5">
      <span className="text-principal">
        <Icono nombre={icono} />
      </span>
      <span className="min-w-0 flex-1">
        <span className="block text-[15px] font-bold text-texto">{titulo}</span>
        <span className="block text-[13.5px] text-texto-suave">{bajada}</span>
      </span>
    </li>
  )
}

const NOMBRE_ESPECIE: Record<Especie, string> = { bovino: 'Vacunos', ovino: 'Ovinos', equino: 'Equinos' }

type Lado = { letra?: Identidad; campo: string; potrero: string; antes: number; despues: number }
type Mov = { que: string; origen?: Lado; destino?: Lado; inicio?: { texto: string; icono: NombreIcono }; fin?: { texto: string; icono: NombreIcono } }

/**
 * Lo que pasa, a la vista: de qué campo y potrero salen, a dónde llegan y cómo
 * cambia cada número. El mismo dibujo arma el paso, lo revisa y confirma que
 * quedó hecho.
 */
function CajaLado({ l, rol, hecho }: { l?: Lado; rol: string; hecho: boolean }) {
  if (!l) return <div className="min-w-0 flex-1 rounded-[16px] border border-dashed border-borde px-4 py-3 text-[14px] text-texto-suave">{rol === 'Llegan a' ? 'Elegí a dónde' : 'Elegí de dónde'}</div>
  return (
    <div className="min-w-0 flex-1 rounded-[16px] border border-borde bg-superficie px-4 py-3">
      <p className="text-[12.5px] font-semibold tracking-[0.02em] text-texto-suave uppercase">{rol}</p>
      <p className="mt-1 flex items-center gap-1.5 truncate text-[13.5px] font-semibold text-texto-suave">
        <Letra c={l.letra} />
        {l.campo}
      </p>
      <p className="cifra mt-1 text-[26px] leading-none font-bold text-texto">{l.potrero}</p>
      <p className="mt-2 flex items-center gap-1.5 text-[15px]">
        <span className={cn('cifra font-bold text-texto-suave', hecho && 'line-through')}>{l.antes}</span>
        <Icono nombre="Siguiente" tamano={16} />
        <span className="t-cifra font-bold text-texto">{l.despues}</span>
        <span className="text-[13px] text-texto-suave">cab</span>
      </p>
    </div>
  )
}

function Punta({ p }: { p: { texto: string; icono: NombreIcono } }) {
  return (
    <div className="flex w-[104px] shrink-0 flex-col items-center justify-center gap-1.5 rounded-[16px] bg-superficie-hundida px-2 py-3 text-center">
      <Icono nombre={p.icono} />
      <span className="text-[13.5px] font-bold text-texto">{p.texto}</span>
    </div>
  )
}

function Movimiento({ m, hecho = false }: { m: Mov; hecho?: boolean }) {
  return (
    <div className="flex items-stretch gap-2">
      {m.inicio ? <Punta p={m.inicio} /> : <CajaLado l={m.origen} rol="Salen de" hecho={hecho} />}
      <div className="flex shrink-0 flex-col items-center justify-center gap-1 px-1">
        <span className="max-w-[92px] text-center text-[12.5px] leading-tight font-bold text-principal">{m.que}</span>
        <span className="text-principal">
          <Icono nombre="Siguiente" />
        </span>
      </div>
      {m.fin ? <Punta p={m.fin} /> : <CajaLado l={m.destino} rol="Llegan a" hecho={hecho} />}
    </div>
  )
}
