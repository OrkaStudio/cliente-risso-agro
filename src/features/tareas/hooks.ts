import { useMemo } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { toast } from 'sonner'
import { Motivo, useAccion } from '@/components/tropero/use-accion'
import { useCampoElegido } from '@/features/campos/campo-elegido'
import { useEmpresa } from '@/features/empresa/use-empresa'
import { usePermiso } from '@/features/empresa/use-permiso'
import { useAuth } from '@/features/auth/auth-context'
import { supabase } from '@/lib/supabase/client'
import { errorDeBase } from '@/lib/error-de-base'
import { abierta, cambioDeEstado, filaDeTarea, puedeMarcar, type BorradorTarea, type EstadoTarea, type Tarea } from './tareas'

/** Las completadas que todavía se ven en la Agenda: las de la última semana. */
const DIAS_COMPLETADAS = 7

const uno = <T,>(x: T | T[] | null): T | null => (Array.isArray(x) ? (x[0] ?? null) : x)

async function listarTareas(empresaId: string): Promise<Tarea[]> {
  const desde = new Date(Date.now() - DIAS_COMPLETADAS * 86_400_000).toISOString()
  const { data, error } = await supabase
    .from('campo_tarea')
    .select('id, descripcion, vence, estado, campo_id, potrero_id, responsable_id, created_by, completada_at, version, campo:campo_id(nombre), potrero:potrero_id(nombre)')
    .eq('empresa_id', empresaId)
    // Abiertas, más las hechas en la última semana. Las anuladas no son tareas.
    .or(`estado.in.(pendiente,aceptada),and(estado.eq.completa,completada_at.gte.${desde})`)
    .order('vence')
    .limit(500)
  if (error) throw errorDeBase(error)
  return (data ?? []).map((x) => ({
    id: x.id,
    descripcion: x.descripcion.trim(),
    vence: x.vence,
    estado: x.estado as EstadoTarea,
    campoId: x.campo_id,
    campo: uno(x.campo)?.nombre ?? null,
    potreroId: x.potrero_id,
    potrero: uno(x.potrero)?.nombre ?? null,
    responsableId: x.responsable_id,
    createdBy: x.created_by,
    completadaAt: x.completada_at,
    version: x.version,
  }))
}

/**
 * Las tareas de la cuenta: abiertas y las completadas en los últimos 7 días, del campo elegido en la barra (o de
 * todos). La cuenta va en la clave: al cambiar de cuenta no se ven las de la otra.
 */
export function useTareas() {
  const empresaId = useEmpresa().data?.empresa_id ?? null
  const elegido = useCampoElegido().elegido
  const q = useQuery({
    queryKey: ['tareas', empresaId],
    enabled: !!empresaId,
    queryFn: () => listarTareas(empresaId!),
  })
  const data = useMemo(() => (q.data ? q.data.filter((t) => !elegido || t.campoId === elegido.id) : undefined), [q.data, elegido])
  return { ...q, data }
}

/** Lo que pasó cuando no sale, en palabras: qué pasó (el botón y el título del aviso) y qué hacer. */
export class NoSalioTarea extends Motivo {
  queHacer: string
  constructor(corto: string, queHacer: string) {
    // Reintentar no cambia nada: la tarea ya está distinta o no le toca.
    super(corto, { reintentar: false })
    this.queHacer = queHacer
  }
}

function traducir(error: { message: string; code?: string | null }, volviendo: boolean): Error {
  // La regla de estados de la base (wa_piloto_integridad) rechazó el paso.
  if (error.code === '23514' && /transici/i.test(error.message))
    return volviendo
      ? new NoSalioTarea('Ya no se puede', 'Pasó más de un día desde que se marcó hecha, o alguien la cambió. Si hay que hacerla de nuevo, pedila por WhatsApp.')
      : new NoSalioTarea('Ya cambió', 'Alguien la cambió recién. Actualizá la página y fijate cómo quedó.')
  if (error.code === '42501') return new NoSalioTarea('No te toca', 'Sólo la puede marcar quien la tiene a cargo o quien carga en Campos.')
  return errorDeBase(error)
}

/**
 * Pasa una tarea a otro estado: «Listo» (completa) o su Deshacer (vuelve a como estaba). Con la versión que se leyó:
 * si alguien la cambió en el medio, o la base no deja (RLS), no se toca nada y se dice qué pasó.
 */
export async function cambiarEstadoTarea(t: Pick<Tarea, 'id' | 'version'>, estado: EstadoTarea): Promise<Pick<Tarea, 'id' | 'version' | 'estado'>> {
  const volviendo = estado !== 'completa'
  const { data, error } = await supabase
    .from('campo_tarea')
    .update(cambioDeEstado(t, estado, new Date().toISOString()))
    .eq('id', t.id)
    .eq('version', t.version)
    .select('id, version, estado')
    .maybeSingle()
  if (error) throw traducir(error, volviendo)
  if (!data) throw new NoSalioTarea('Ya cambió', 'Alguien la cambió recién, o ya no te toca a vos. Actualizá la página y fijate cómo quedó.')
  return { id: data.id, version: data.version, estado: data.estado as EstadoTarea }
}

/**
 * «Listo» de una tarea: la marca hecha; se ve el «Listo» en el botón y después el aviso con Deshacer (que la vuelve a
 * como estaba), y recién ahí se actualizan las listas: la fila no se va antes de confirmar. Si no sale, el botón dice
 * el motivo corto y el aviso, qué pasó y qué hacer.
 */
export function useListoTarea(t: Tarea) {
  const qc = useQueryClient()
  const invalidar = () => qc.invalidateQueries({ queryKey: ['tareas'] })
  // Deshacer corre desde el aviso, cuando la fila ya puede no estar: sin hooks, con lo que quedó en el cierre.
  const deshacer = (hecha: Pick<Tarea, 'id' | 'version'>) =>
    cambiarEstadoTarea(hecha, t.estado)
      .then(() => toast.success('Volvió a estar pendiente', { description: t.descripcion }))
      .catch((e: unknown) => avisarError(e, 'No se pudo deshacer'))
      .finally(() => void invalidar())
  return useAccion(async () => {
    try {
      const hecha = await cambiarEstadoTarea(t, 'completa')
      return () => {
        void invalidar()
        toast.success('Listo: tarea hecha', {
          description: t.descripcion,
          action: { label: 'Deshacer', onClick: () => void deshacer(hecha) },
        })
      }
    } catch (e) {
      avisarError(e, 'No se pudo marcar la tarea')
      void invalidar()
      throw e
    }
  })
}

function avisarError(e: unknown, titulo: string) {
  const sinSenal = typeof navigator !== 'undefined' && !navigator.onLine
  toast.error(titulo, {
    description: sinSenal ? 'No hay señal. Probá de nuevo cuando tengas conexión.' : e instanceof NoSalioTarea ? e.queHacer : 'Algo falló del otro lado. Probá de nuevo en un rato.',
  })
}

/** ¿Le toca a quien mira marcarla? Lo mismo que deja la base. */
export function usePuedeMarcar(t: Tarea) {
  const { user } = useAuth()
  const { carga } = usePermiso('campos')
  return abierta(t) && puedeMarcar(t, user?.id ?? null, carga)
}

/**
 * Anotar una tarea desde la app (AGE-01): hasta ahora sólo las creaban el bot de WhatsApp y el asistente. La base deja
 * crearlas a quien carga en Campos (RLS tarea_crear) y revisa que el potrero sea del campo y que quien la hace sea de
 * la cuenta (wa_piloto_integridad). Sin migración: la tabla y los permisos ya estaban.
 */
export async function crearTarea(empresaId: string, b: BorradorTarea, potrerosDelCampo: string[], yo: string): Promise<{ id: string }> {
  const r = filaDeTarea(b, potrerosDelCampo)
  if (!r.ok) throw new NoSalioTarea('Falta un dato', r.falta)
  const { data, error } = await supabase
    .from('campo_tarea')
    .insert({ ...r.fila, empresa_id: empresaId, created_by: yo })
    .select('id')
    .single()
  if (error) {
    if (error.code === '42501') throw new NoSalioTarea('No te toca', 'Las tareas las anota quien carga en Campos. Pedísela al dueño de la cuenta.')
    if (error.code === '23514' && /responsable/i.test(error.message)) throw new NoSalioTarea('Ya no está en la cuenta', 'Esa persona ya no está en la cuenta. Elegí a otra.')
    if (error.code === '23514' && /potrero/i.test(error.message)) throw new NoSalioTarea('Ese potrero no va', 'El potrero no es de ese campo. Elegilo de nuevo.')
    throw errorDeBase(error)
  }
  return { id: data.id }
}

/** El aviso cuando no sale anotar una tarea: qué pasó y qué hacer. */
export function avisarErrorTarea(e: unknown) {
  avisarError(e, 'No se pudo anotar la tarea')
}
