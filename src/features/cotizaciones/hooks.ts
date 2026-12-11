import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import {
  cargarGordo,
  getDolarBlue,
  getGordoActual,
  getNovilloCanuelas,
  getTiempoDelCampo,
  hoyEnArgentina,
  type Clima,
  type TiempoDelCampo,
  type UbicacionClima,
} from '@/features/cotizaciones/api'

/**
 * Dólar Blue. Cambia pocas veces al día → cacheo generoso y refetch
 * cada 30 min. Sin reintentos agresivos: si la fuente está caída, el
 * ticker simplemente no muestra el dato (nunca un valor inventado).
 */
export const useDolarBlue = () =>
  useQuery({
    queryKey: ['dolar-blue'],
    queryFn: getDolarBlue,
    staleTime: 30 * 60 * 1000,
    refetchInterval: 30 * 60 * 1000,
    retry: 1,
  })

/**
 * La última respuesta de Open-Meteo de cada ubicación, guardada en el equipo (INI-04, auditoría del 7/12: el
 * Inicio mostraba unos 4 s de relleno esperando el clima). Al volver a abrir la app se ve enseguida y se
 * actualiza por detrás como siempre (`staleTime`). Sólo si es de hoy y de las últimas 3 horas: nunca el clima
 * de ayer. Si el equipo no deja guardar (modo privado, sin lugar), sigue como antes.
 */
const GUARDADO = 'troppero:tiempo:'
const GUARDADO_VALE_MS = 3 * 60 * 60 * 1000
type TiempoGuardado = { hoy: string; en: number; t: TiempoDelCampo }
const claveTiempo = (u: { lat: number; lon: number }) => `${GUARDADO}${u.lat.toFixed(3)},${u.lon.toFixed(3)}`

export function leerTiempoGuardado(u: { lat: number; lon: number } | null, ahora = Date.now()): TiempoGuardado | undefined {
  if (!u || typeof localStorage === 'undefined') return undefined
  try {
    const raw = localStorage.getItem(claveTiempo(u))
    if (!raw) return undefined
    const g = JSON.parse(raw) as TiempoGuardado
    if (g.hoy !== hoyEnArgentina(new Date(ahora)) || ahora - g.en > GUARDADO_VALE_MS || ahora < g.en || !g.t?.ahora) return undefined
    return g
  } catch {
    return undefined
  }
}

function guardarTiempo(u: { lat: number; lon: number }, t: TiempoDelCampo) {
  if (typeof localStorage === 'undefined') return
  try {
    localStorage.setItem(claveTiempo(u), JSON.stringify({ hoy: hoyEnArgentina(), en: Date.now(), t } satisfies TiempoGuardado))
  } catch {
    // Sin lugar o sin permiso: no pasa nada, la próxima vez se pide de nuevo.
  }
}

/**
 * El tiempo del campo (Open-Meteo): UNA consulta por ubicación que comparten el
 * clima de ahora, el pronóstico y la lluvia del mes. Cache 15 min. Sin ubicación
 * (ningún campo con centro) no consulta: `data` queda undefined y la UI pide
 * cargar la ubicación en vez de mostrar un clima ajeno.
 */
export const useTiempo = <T,>(u: { lat: number; lon: number } | null, select: (t: TiempoDelCampo) => T) =>
  useQuery({
    queryKey: ['tiempo', u?.lat, u?.lon],
    queryFn: async () => {
      const t = await getTiempoDelCampo(u!)
      guardarTiempo(u!, t)
      return t
    },
    enabled: u !== null,
    select,
    // Lo último que se trajo para esta ubicación, si es de hoy y reciente: se ve ya y se refresca por detrás.
    initialData: () => leerTiempoGuardado(u)?.t,
    initialDataUpdatedAt: () => leerTiempoGuardado(u)?.en,
    staleTime: 15 * 60 * 1000,
    refetchInterval: 15 * 60 * 1000,
    // Un corte de red de un segundo (cambio de wifi, el 4G en el campo) no
    // puede dejar la ficha sin clima para siempre: reintenta con espera.
    retry: 4,
    retryDelay: (n) => Math.min(1000 * 2 ** n, 8000),
  })

/** El clima de ahora y del día del campo elegido. */
export const useClima = (u: UbicacionClima | null) => useTiempo(u, (t): Clima => ({ ...t.ahora, lugar: u?.nombre ?? '' }))

/** El pronóstico de 7 días (desde hoy) del campo elegido. */
export const usePronostico = (u: UbicacionClima | null) => useTiempo(u, (t) => t.dias)

/** Último precio del gordo (carga manual). enabled hasta tener empresa. */
/** Novillo de Cañuelas, automático. Se refresca cada 12 h; si falla, el ticker cae al manual. */
export const useNovilloCanuelas = () =>
  useQuery({
    queryKey: ['novillo-canuelas'],
    queryFn: getNovilloCanuelas,
    staleTime: 12 * 60 * 60 * 1000,
    retry: 1,
  })

export const useGordoActual = (empresaId: string) =>
  useQuery({
    queryKey: ['gordo-actual', empresaId],
    queryFn: getGordoActual,
    enabled: Boolean(empresaId),
    staleTime: 5 * 60 * 1000,
  })

export function useCargarGordo() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: cargarGordo,
    onSuccess: () => qc.invalidateQueries({ queryKey: ['gordo-actual'] }),
  })
}
