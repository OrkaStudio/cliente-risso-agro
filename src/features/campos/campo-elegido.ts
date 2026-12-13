import { useEffect, useRef, useSyncExternalStore } from 'react'
import { useLocation, useSearchParams } from 'react-router-dom'
import { colorDeCampo } from '@/features/campos/use-campo-mapa'
import { claveDeCuenta } from '@/features/empresa/cuenta-activa'
import { useEmpresa } from '@/features/empresa/use-empresa'
import { useMapa } from '@/features/mapa/api'
import { pasoUrl } from '@/features/campos/campo-en-url'

/**
 * Qué campo mira la Oficina: uno, o todos juntos. Se elige sólo desde la barra
 * izquierda y es el primer filtro de todas las pantallas (Lau, 29/10): Inicio,
 * Hacienda, Campos, Plata, Agenda y el clima de arriba. Con un solo campo no hay
 * nada que elegir. Entrar de cero arranca en «Todos los campos» (Lau, 25/11:
 * Campos tiene que abrir mostrando todos): en el equipo no se guarda nada.
 * En la Oficina, el campo elegido va en la dirección (`?campo=`): recargar,
 * compartir el link o volver «atrás» lo conservan (auditoría del 7/12, TRA-02).
 */
const CLAVE = 'inicio-campo-id' // el nombre viejo se conserva: no se pierde lo elegido
const TODOS = 'todos'
const oyentes = new Set<() => void>()
// Los que esperan que se elija OTRO campo (`useAlElegirCampo`): no se enteran de lo que vuelve al recargar.
const alElegir = new Set<() => void>()

// Sólo en memoria, uno por cuenta (varias cuentas, 14/11); al recargar vuelve desde la dirección (TRA-02).
const elegidos = new Map<string, string>()
function leer(): string | null {
  return elegidos.get(claveDeCuenta(CLAVE)) ?? null
}
// Lo que quedó guardado de antes en el dispositivo ya no se usa: se borra una vez.
try {
  for (const k of Object.keys(localStorage)) if (k.startsWith(CLAVE)) localStorage.removeItem(k)
} catch {
  /* sin storage: nada que borrar */
}
/** El id elegido tal como está guardado (`'todos'`, un id o nada), para quien no necesita los campos. */
export function useCampoElegidoId(): string | null {
  const v = useSyncExternalStore(suscribir, leer, () => null)
  return v && v !== TODOS ? v : null
}

/**
 * Elegir un campo (o null para todos) desde cualquier lado. Volver a tocar el que
 * ya estaba también avisa: en Campos limpia lo seleccionado, como siempre.
 */
export function elegirCampo(id: string | null) {
  guardar(id ?? TODOS, true, true)
}

function guardar(v: string, eligio = true, aunqueSeaElMismo = false) {
  const clave = claveDeCuenta(CLAVE)
  const igual = elegidos.get(clave) === v
  // Lo que repite la dirección (ver `useCampoEnLaUrl`) no es elegir: si no cambia, no se avisa.
  if (igual && !aunqueSeaElMismo) return
  if (!igual) {
    elegidos.set(clave, v)
    oyentes.forEach((f) => f())
  }
  if (eligio) alElegir.forEach((f) => f())
}

/** Escucha cada vez que se elige un campo (la base de `useAlElegirCampo`). Devuelve cómo dejar de escuchar. */
export function escucharElecciones(f: (id: string | null) => void): () => void {
  const avisar = () => {
    const v = leer()
    f(v && v !== TODOS ? v : null)
  }
  alElegir.add(avisar)
  return () => {
    alElegir.delete(avisar)
  }
}
function suscribir(f: () => void) {
  oyentes.add(f)
  return () => oyentes.delete(f)
}

/**
 * Avisa cuando se elige otro campo (en la barra o desde un link), no al cargar.
 * Para las pantallas de una sola cosa, como la ficha de un animal, que tienen
 * que irse si lo que muestran no está en el campo nuevo (Lau, 03/11).
 */
export function useAlElegirCampo(f: (id: string | null) => void) {
  const ultimo = useRef(f)
  useEffect(() => {
    ultimo.current = f
  })
  useEffect(() => escucharElecciones((id) => ultimo.current(id)), [])
}

export type CampoElegible = { id: string; nombre: string; letra: string; color: string }

export function useCampoElegido(): {
  campos: CampoElegible[]
  /** El campo elegido, o null para todos. */
  elegido: CampoElegible | null
  elegir: (id: string | null) => void
  /** Ya llegaron los campos (antes, `campos` vacío no quiere decir que no haya). */
  cargados: boolean
} {
  const { data: membresia } = useEmpresa()
  const { data, isSuccess } = useMapa(membresia?.empresa_id)
  const guardado = useSyncExternalStore(suscribir, leer, () => null)
  const campos = (data ?? []).map((c) => {
    const color = colorDeCampo(c.colorIdx ?? 0)
    return { id: c.id, nombre: c.nombre, letra: color.letra, color: color.hex }
  })
  const elegido = campos.length === 1 ? campos[0]! : guardado && guardado !== TODOS ? (campos.find((c) => c.id === guardado) ?? null) : null
  const elegir = elegirCampo
  return { campos, elegido, elegir, cargados: isSuccess }
}

/**
 * Un link que trae `?campo=` (el tutorial, el asistente, un aviso, recargar)
 * elige ese campo en la barra. El `?campo=` queda en la dirección: la barra
 * sigue siendo la única que elige, y la dirección la acompaña (TRA-02).
 */
export function useCampoDesdeUrl() {
  const [params] = useSearchParams()
  const pedido = params.get('campo')
  useEffect(() => {
    // Si ya es el elegido (la barra lo acaba de poner en la dirección) no se vuelve a avisar.
    if (pedido) guardar(pedido)
  }, [pedido])
  return pedido
}

/**
 * La dirección acompaña al campo elegido (auditoría del 7/12, TRA-02): con un
 * campo elegido, cada pantalla de la Oficina lleva `?campo=<id>`; con «Todos»,
 * nada. Así recargar, compartir el link o volver «atrás» mantienen el campo, y
 * entrar de cero sigue arrancando en «Todos» (Lau, 25/11). Va una sola vez, en
 * la barra lateral, que está en todas las pantallas de la Oficina.
 */
export function useCampoEnLaUrl() {
  const [params, setParams] = useSearchParams()
  const location = useLocation()
  const { campos, elegido, cargados } = useCampoElegido()
  const crudo = useSyncExternalStore(suscribir, leer, () => null)
  const guardado = crudo && crudo !== TODOS ? crudo : null
  const enUrl = params.get('campo')
  const quiero = campos.length > 1 && elegido ? elegido.id : null
  const escrito = useRef<string | null>(null)
  const estado = location.state as unknown
  useEffect(() => {
    const paso = pasoUrl({ enUrl, escrito: escrito.current, guardado, quiero, cargados })
    if (!paso) {
      if (cargados) escrito.current = enUrl
      return
    }
    escrito.current = paso.id
    // Recién entrando (recargar, un link nuevo) el campo vuelve, no se elige otro: la pantalla
    // abierta no reacciona (la ficha de un animal no se va antes de saber dónde está).
    if (paso.tipo === 'adoptar') return guardar(paso.id, crudo !== null)
    setParams(
      (p) => {
        if (paso.id) p.set('campo', paso.id)
        else p.delete('campo')
        return p
      },
      // Sin otra entrada en el historial, y sin perder lo que trajo la pantalla (por qué se llegó acá).
      { replace: true, state: estado },
    )
  }, [enUrl, guardado, crudo, quiero, cargados, setParams, estado])
}
