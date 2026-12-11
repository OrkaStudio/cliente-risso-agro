// Las tareas del campo (10/12): las crea el bot de WhatsApp o el asistente («recordale a Juan vacunar la recría del
// 7B el jueves»); la app sólo las muestra en la Agenda y en el Inicio, y deja marcarlas hechas. Puro: sin React ni red.

export type EstadoTarea = 'pendiente' | 'aceptada' | 'completa'

export type Tarea = {
  id: string
  descripcion: string
  /** El día que vence, 'YYYY-MM-DD'. */
  vence: string
  estado: EstadoTarea
  campoId: string
  campo: string | null
  potreroId: string | null
  potrero: string | null
  responsableId: string
  createdBy: string
  completadaAt: string | null
  version: number
}

const MS_DIA = 86_400_000
const dia = (ymd: string) => Date.parse(`${ymd}T12:00:00`)
const diasEntre = (desde: string, hasta: string) => Math.round((dia(hasta) - dia(desde)) / MS_DIA)

/** Abierta: todavía hay que hacerla (pendiente o aceptada). Una anulada no es una tarea y no llega acá. */
export const abierta = (t: Pick<Tarea, 'estado'>) => t.estado === 'pendiente' || t.estado === 'aceptada'
export const vencida = (t: Pick<Tarea, 'estado' | 'vence'>, hoy: string) => abierta(t) && t.vence < hoy

/** Cuándo, corto: «Hoy», «Mañana», «En 3 días», «Venció ayer», «Venció hace 2 días», «Hecha». */
export function cuandoTarea(t: Pick<Tarea, 'estado' | 'vence'>, hoy: string): string {
  if (!abierta(t)) return 'Hecha'
  const d = diasEntre(hoy, t.vence)
  if (d < 0) return d === -1 ? 'Venció ayer' : `Venció hace ${-d} días`
  if (d === 0) return 'Hoy'
  if (d === 1) return 'Mañana'
  return `En ${d} días`
}

/** Dónde: el potrero («7B»: su letra ya dice el campo) o, sin potrero, el campo. */
export const dondeTarea = (t: Pick<Tarea, 'potrero' | 'campo'>): string | null => t.potrero || t.campo || null

const primerNombre = (s: string) => s.trim().split(/\s+/)[0] || s

/** La línea de debajo, corta (Lau, 10/12: poco texto): «Hoy · Juan · 7B». Siempre el nombre, nunca «Vos». */
export function metaTarea(t: Tarea, hoy: string, nombreDe: (id: string) => string): string {
  return [cuandoTarea(t, hoy), primerNombre(nombreDe(t.responsableId)), dondeTarea(t)].filter(Boolean).join(' · ')
}

/**
 * Quién puede marcarla, lo mismo que dice la base (RLS de UPDATE en campo_tarea, 20261210170000): quien carga en
 * Campos (el dueño, siempre), la persona responsable o quien la pidió (Lau, 10/12). A los demás, la fila sólo informa.
 */
export const puedeMarcar = (t: Pick<Tarea, 'responsableId' | 'createdBy'>, yo: string | null, cargaCampos: boolean) =>
  cargaCampos || (!!yo && (t.responsableId === yo || t.createdBy === yo))

/**
 * Las del Inicio («Para atender»): abiertas, que vencen hoy o ya vencieron, de quien mira; el dueño ve todas las de
 * la cuenta. Las más atrasadas primero.
 */
export function tareasParaAtender(tareas: Tarea[], hoy: string, yo: string | null, dueno: boolean): Tarea[] {
  return tareas
    .filter((t) => abierta(t) && t.vence <= hoy && (dueno || (!!yo && t.responsableId === yo)))
    .sort((a, b) => a.vence.localeCompare(b.vence) || a.descripcion.localeCompare(b.descripcion))
}

/** El cambio que pide «Listo» o su Deshacer, con la versión siguiente (la regla de la base la exige +1). */
export function cambioDeEstado(t: Pick<Tarea, 'version'>, estado: EstadoTarea, ahora: string) {
  return { estado, completada_at: estado === 'completa' ? ahora : null, version: t.version + 1 }
}

/**
 * El color de las tareas: ocre (trigo), en todos lados. No es plata: nunca el verde de lo que entra ni el rojo de lo
 * que se debe. Lo hecho, en gris como lo pagado.
 */
export const TONO_TAREA = {
  icono: 'bg-estado-atencion-suave text-estado-atencion-texto',
  hecha: 'bg-superficie-hundida text-texto-suave',
} as const
