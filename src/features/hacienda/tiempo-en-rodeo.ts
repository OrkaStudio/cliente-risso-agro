// Cuánto estuvo (o está) un animal en el rodeo, para la ficha de la compu y del celular (TASK-080).
// Lau, revisión del 09/12: «en algunas apareció y en otras no». Antes se decidía por la existencia de un
// evento «baja»: un animal que ya no estaba sin ese evento (un alta deshecha, uno corregido por otra vía)
// o la ficha mientras cargaba los eventos decían «En el rodeo · desde …» contando hasta hoy. Ahora se
// decide por el estado del animal, y la fecha de salida sale del mejor dato que haya. Puro.

export type EventoRodeo = { tipo: string; fecha: string; created_at: string; datos?: unknown; nota?: string | null }

export type TiempoEnRodeo = { nombre: string; valor: string | null; sub?: string }

const ddmmaa = (f: string) => `${f.slice(8, 10)}/${f.slice(5, 7)}/${f.slice(2, 4)}`

/** «Desde hoy», «1 día», «12 días», «4 meses», «2 años». */
export function cuantoTiempo(desde: string, hasta: string): string {
  const d = Math.round((Date.parse(hasta.slice(0, 10)) - Date.parse(desde.slice(0, 10))) / 86_400_000)
  return d <= 0 ? 'Desde hoy' : d === 1 ? '1 día' : d < 60 ? `${d} días` : d < 730 ? `${Math.floor(d / 30.4)} meses` : `${Math.floor(d / 365.25)} años`
}

const deshace = (e: EventoRodeo) => !!(e.datos && typeof e.datos === 'object' && (e.datos as Record<string, unknown>).deshace)

/** Cuándo salió: la baja más reciente; si no hay, la carga que lo deshizo; si no, la última vez que cambió. */
export function fechaDeSalida(eventos: EventoRodeo[], updatedAt: string | null | undefined): string | null {
  const ultima = (xs: EventoRodeo[]) => [...xs].sort((a, b) => b.created_at.localeCompare(a.created_at))[0]
  const baja = ultima(eventos.filter((e) => e.tipo === 'baja'))
  if (baja) return baja.fecha
  const reversa = ultima(eventos.filter(deshace))
  if (reversa) return reversa.fecha
  return updatedAt ? updatedAt.slice(0, 10) : null
}

/**
 * El dato de la ficha. `cargando`: los eventos todavía no llegaron. Si el animal ya no está, no se dice
 * nada hasta tenerlos (antes se veía un instante «En el rodeo»).
 */
export function tiempoEnRodeo({ estado, eventos, createdAt, updatedAt, hoy, cargando = false }: {
  estado: string
  eventos: EventoRodeo[]
  createdAt: string | null | undefined
  updatedAt: string | null | undefined
  hoy: string
  cargando?: boolean
}): TiempoEnRodeo {
  const alta = [...eventos.filter((e) => e.tipo === 'alta')].sort((a, b) => a.fecha.localeCompare(b.fecha))[0]?.fecha ?? createdAt?.slice(0, 10) ?? null
  if (estado === 'activo') return { nombre: 'En el rodeo', valor: alta ? cuantoTiempo(alta, hoy) : null, sub: alta ? `desde el ${ddmmaa(alta)}` : undefined }
  const nombre = estado === 'corregido' ? 'Estuvo cargado' : 'Estuvo en el rodeo'
  if (cargando) return { nombre, valor: null }
  const salida = fechaDeSalida(eventos, updatedAt)
  if (!alta || !salida) return { nombre, valor: null }
  return { nombre, valor: cuantoTiempo(alta, salida).replace('Desde hoy', 'Menos de un día'), sub: `del ${ddmmaa(alta)} al ${ddmmaa(salida)}` }
}
