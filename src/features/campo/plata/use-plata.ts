import { useCallback, useEffect, useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { platadb, type PlataItem } from './db'
import { comoDeshacer } from './deshacer'
import { sembrarPlata } from '@/features/campo/seed-offline'
import {
  insertarMovimiento,
  pathAudioMovimiento,
  subirAudioMovimiento,
  subirFoto,
  type MedioPago,
  type TipoMov,
} from './api'
import { hoyLocal } from '@/lib/fecha'

// Campo por defecto (el último usado): sobrevive entre sesiones.
const CAMPO_KEY = 'plata-campo-default'

/**
 * Lo que se le dice cuando algo cargado sin señal no se pudo subir. Si mientras tanto el
 * dueño le sacó el permiso de cargar la plata, la base lo rechaza: se dice eso, no el
 * error en inglés de Postgres (Lau, 19/11).
 */
function motivoDelFallo(e: unknown): string {
  const x = (e ?? {}) as { code?: string; message?: string }
  if (x.code === '42501' || /row-level security|permission denied/i.test(x.message ?? '')) return 'Ya no tenés permiso para cargar la plata. Hablá con el dueño.'
  return e instanceof Error ? e.message : (x.message ?? 'No se pudo subir')
}

export type NuevoGasto = {
  tipo: TipoMov
  monto: number
  categoriaId: string
  categoriaNombre: string
  campoId: string
  empresaId: string
  descripcion?: string
  medioPago?: MedioPago | null
  foto?: Blob | null
  audio?: Blob | null
}

// Lock a nivel módulo (mismo patrón que la recorrida): un drenado a la vez.
let draining = false
let rerun = false
let drainPromise: Promise<void> | null = null

function useOnline(): boolean {
  const [online, setOnline] = useState(() => navigator.onLine)
  useEffect(() => {
    const on = () => setOnline(true)
    const off = () => setOnline(false)
    window.addEventListener('online', on)
    window.addEventListener('offline', off)
    return () => {
      window.removeEventListener('online', on)
      window.removeEventListener('offline', off)
    }
  }, [])
  return online
}

/**
 * Sube lo que quedó en la cola de Plata. Vive FUERA del hook para que el shell
 * pueda drenar sin tener la pantalla de Plata montada: antes esta cola sólo
 * subía si el productor entraba a Plata, así que volvía del campo, veía
 * "Listo" y los gastos quedaban en el teléfono.
 */
export async function drenarPlata(): Promise<void> {
  if (!navigator.onLine) return
  if (draining) {
    rerun = true
    await drainPromise
    return
  }
  const loop = async () => {
    try {
      do {
        rerun = false
        const pendientes = await platadb.outbox
          .where('estado')
          .equals('pendiente')
          .toArray()
        for (const item of pendientes) {
          // Deshecho mientras esperaba su turno (MOV-05): ya no se sube.
          if (!(await platadb.outbox.get(item.id))) continue
          try {
            if (item.foto && !item.foto_subida) {
              await subirFoto(item)
              await platadb.outbox.update(item.id, { foto_subida: 1 })
            }
            let audioPath = item.audio_path
            if (item.audio && !item.audio_subido) {
              await subirAudioMovimiento(item)
              audioPath = pathAudioMovimiento(item)
              await platadb.outbox.update(item.id, {
                audio_subido: 1,
                audio_path: audioPath,
              })
            }
            await insertarMovimiento({ ...item, audio_path: audioPath })
            // Subido: soltamos los Blobs para no acumular en el teléfono.
            await platadb.outbox.update(item.id, {
              estado: 'sincronizada',
              error: null,
              foto: null,
              audio: null,
            })
          } catch (e) {
            await platadb.outbox.update(item.id, {
              estado: 'error',
              error: motivoDelFallo(e),
            })
          }
        }
      } while (rerun)
    } finally {
      draining = false
      drainPromise = null
    }
  }
  draining = true
  drainPromise = loop()
  await drainPromise
}

/** Espera a que termine la subida en curso, si hay una (para no deshacer a mitad de camino). */
export async function esperarSubida(): Promise<void> {
  if (drainPromise) await drainPromise
}

export function usePlata() {
  const online = useOnline()
  const refsArr = useLiveQuery(() => platadb.refs.toArray(), [])
  const outbox = useLiveQuery(
    () => platadb.outbox.orderBy('created_at').reverse().toArray(),
    [],
  )
  const refs = refsArr?.[0] ?? null
  const [error, setError] = useState<string | null>(null)

  /** Refresca categorías/campos (cache para operar sin señal). Reusa el
   *  sembrado central (misma implementación que el seeding del CampoShell). */
  const cargarRefs = useCallback(async () => {
    try {
      await sembrarPlata()
    } catch (e) {
      setError(
        e instanceof Error ? e.message : 'No se pudieron cargar los datos',
      )
    }
  }, [])

  // Drena la cola: foto primero (idempotente), después el insert (id de
  // cliente → reintentar no duplica). Un ítem con error no frena el resto.
  const sincronizar = useCallback(() => drenarPlata(), [])

  // Refresca refs al entrar con señal (diferido: lint react-hooks).
  useEffect(() => {
    if (!online) return
    const t = setTimeout(() => {
      void cargarRefs()
      void sincronizar()
    }, 0)
    return () => clearTimeout(t)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [online])

  // Refresco por oportunidad: la app vuelve al frente con señal.
  useEffect(() => {
    const onVisible = () => {
      if (document.visibilityState === 'visible' && navigator.onLine) {
        void cargarRefs()
        void sincronizar()
      }
    }
    document.addEventListener('visibilitychange', onVisible)
    return () => document.removeEventListener('visibilitychange', onVisible)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  /** Encola el movimiento (local) y dispara el sync. */
  const guardar = useCallback(
    async (n: NuevoGasto): Promise<string> => {
      const id = crypto.randomUUID()
      await platadb.outbox.add({
        id,
        empresa_id: n.empresaId,
        campo_id: n.campoId,
        tipo: n.tipo,
        monto: n.monto,
        categoria_id: n.categoriaId,
        categoria_nombre: n.categoriaNombre,
        fecha: hoyLocal(),
        descripcion: n.descripcion?.trim() || null,
        medio_pago: n.medioPago ?? null,
        audio: n.audio ?? null,
        audio_path: null,
        audio_subido: 0,
        foto: n.foto ?? null,
        foto_subida: 0,
        estado: 'pendiente',
        error: null,
        created_at: Date.now(),
      })
      localStorage.setItem(CAMPO_KEY, n.campoId)
      void sincronizar()
      return id
    },
    [sincronizar],
  )

  /** Deshace el último SOLO si todavía no subió (si ya subió, se corrige en
   *  Oficina — acá no borramos plata ya registrada). */
  const deshacer = useCallback(async (id: string) => {
    const item = await platadb.outbox.get(id)
    if (item && item.estado === 'pendiente') await platadb.outbox.delete(id)
  }, [])

  /**
   * Deshace una carga de este teléfono, haya subido o no (MOV-05). `anular` es el de la
   * compu (anularMovimiento): lo que ya está en la base no se borra, se anula.
   * Devuelve qué hizo, para decirlo con palabras.
   */
  const deshacerCarga = useCallback(async (id: string, anular: (id: string) => Promise<void>) => {
    await esperarSubida()
    const item = await platadb.outbox.get(id)
    const como = comoDeshacer(item?.estado)
    if (como === 'borrar') await platadb.outbox.delete(id)
    if (como === 'anular') {
      await anular(id)
      await platadb.outbox.delete(id)
    }
    return como
  }, [])

  /** Reintenta los que fallaron (los vuelve a la cola). */
  const reintentarErrores = useCallback(async () => {
    const errs = await platadb.outbox.where('estado').equals('error').toArray()
    for (const e of errs) {
      await platadb.outbox.update(e.id, { estado: 'pendiente', error: null })
    }
    void sincronizar()
  }, [sincronizar])

  // Derivados
  const lista = outbox ?? []
  const cargando = refsArr === undefined || outbox === undefined
  const sinSubir = lista.filter((o) => o.estado === 'pendiente').length
  const errores = lista.filter((o) => o.estado === 'error')
  const ultimo: PlataItem | null = lista[0] ?? null

  // Resumen del día (lo cargado HOY desde este teléfono, sin errores):
  // gasto suma negativo, ingreso positivo — el productor ve cuánto lleva.
  const hoyISO = hoyLocal()
  const deHoy = lista.filter((o) => o.fecha === hoyISO && o.estado !== 'error')
  const hoyCantidad = deHoy.length
  const hoyGastos = deHoy
    .filter((o) => o.tipo === 'gasto')
    .reduce((s, o) => s + o.monto, 0)
  const hoyIngresos = deHoy
    .filter((o) => o.tipo === 'ingreso')
    .reduce((s, o) => s + o.monto, 0)

  // El último campo usado, si es de esta cuenta (un veterinario puede estar en varias, 14/11).
  const ultimoCampo = localStorage.getItem(CAMPO_KEY)
  const campoDefault =
    (refs?.campos.some((c) => c.id === ultimoCampo) ? ultimoCampo : null) ?? refs?.campos[0]?.id ?? ''

  // Montos frecuentes: los que más se repiten en el historial local; hasta
  // completar 4 con redondos típicos. Un toque carga el monto.
  const frecuencia = new Map<number, number>()
  for (const o of lista) {
    if (o.estado === 'error') continue
    frecuencia.set(o.monto, (frecuencia.get(o.monto) ?? 0) + 1)
  }
  const aprendidos = [...frecuencia.entries()]
    .sort((a, b) => b[1] - a[1] || b[0] - a[0])
    .map(([monto]) => monto)
  const montosFrecuentes = [...new Set([...aprendidos, 10000, 20000, 50000, 100000])].slice(0, 4)

  return {
    online,
    cargando,
    error,
    categorias: refs?.categorias ?? [],
    campos: refs?.campos ?? [],
    campoDefault,
    sinSubir,
    errores,
    ultimo,
    hoyCantidad,
    hoyGastos,
    hoyIngresos,
    montosFrecuentes,
    guardar,
    deshacer,
    deshacerCarga,
    reintentarErrores,
    sincronizar,
    cargarRefs,
  }
}
