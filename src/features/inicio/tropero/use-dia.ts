import { useQuery } from '@tanstack/react-query'
import { useCampoElegido } from '@/features/campos/campo-elegido'
import { useMapaPendiente } from '@/features/mapa/bloqueo'
import { supabase } from '@/lib/supabase/client'
import { hoyEnArgentina } from '@/features/cotizaciones/api'
import { useTiempo } from '@/features/cotizaciones/hooks'
import { usePanoramaInicio } from '../hooks'
import { useParaAtender } from '../para-atender-api'
import { cosasParaHoy, delCampo, inicioDeCampania, lluviaDelMes } from './dia'
import { useEmpresa } from '@/features/empresa/use-empresa'
import { esDueno, puedeVer, veePlata } from '@/features/empresa/secciones'
import { useAuth } from '@/features/auth/auth-context'
import { useTareas } from '@/features/tareas/hooks'
import { tareasParaAtender } from '@/features/tareas/tareas'
import { hoyLocal } from '@/lib/fecha'
import { errorDeBase } from '@/lib/error-de-base'

/**
 * La lluvia del último mes (30 días que terminan ayer) en la ubicación del campo,
 * según Open-Meteo. Es la única fuente de la lluvia: el saludo, la tarjeta, el
 * clima y el Hoy dicen el mismo número. No se carga a mano (decisión del 10/10).
 * Sale de la misma consulta que el clima y el pronóstico.
 */
export const useLluviaDelMes = (ubicacion: { lat: number; lon: number } | null) =>
  useTiempo(ubicacion, (t) => lluviaDelMes(t.pasado, hoyEnArgentina()))

/**
 * La última lluvia que cargó la gente del campo (pluviómetro), de los últimos 30 días. No reemplaza al pronóstico, que
 * sigue siendo el dato principal (Lau, 01/12: «nos basamos principalmente en el pronóstico, no en lo que carga el
 * usuario, pero debemos dejar anotado lo que carga»): se muestra al lado, como «tu pluviómetro».
 */
export const useUltimaLluviaCargada = (campoId: string | null) =>
  useQuery({
    queryKey: ['inicio', 'lluvia-cargada', campoId],
    enabled: !!campoId,
    queryFn: async (): Promise<{ mm: number; fecha: string } | null> => {
      const desde = new Date(Date.parse(hoyEnArgentina()) - 30 * 86_400_000).toISOString().slice(0, 10)
      const { data, error } = await supabase.from('lluvia').select('mm, fecha').eq('campo_id', campoId!).gte('fecha', desde)
        .order('fecha', { ascending: false }).order('created_at', { ascending: false }).limit(1).maybeSingle()
      if (error) throw errorDeBase(error)
      return data ? { mm: Number(data.mm), fecha: data.fecha } : null
    },
  })

/** Lo que entró menos lo que salió desde el 1 de julio (la campaña), de un campo o de todos. */
export const useGanadoCampania = (campoId: string | null = null) =>
  useQuery({
    queryKey: ['inicio', 'ganado-campania', campoId],
    queryFn: async (): Promise<number> => {
      let q = supabase.from('v_flujo_caja').select('neto').gte('mes', inicioDeCampania(new Date()))
      if (campoId) q = q.eq('campo_id', campoId)
      const { data, error } = await q
      if (error) throw errorDeBase(error)
      return (data ?? []).reduce((s, f) => s + (f.neto ?? 0), 0)
    },
  })

/** Cuántas cosas hay para atender hoy: lo mismo que lista el Inicio (y el número de la barra). */
export function useCuantasHoy(): number {
  const panorama = usePanoramaInicio()
  const atender = useParaAtender()
  // Lo mismo que muestra el Inicio: del campo elegido en la barra, o de todos.
  const campoId = useCampoElegido().elegido?.id ?? null
  // Mientras falta el mapa, el Inicio pide una sola cosa: terminarlo (lo demás es adelanto).
  const pendiente = useMapaPendiente()
  const { data: membresia } = useEmpresa()
  const { user } = useAuth()
  const tareasQ = useTareas()
  if (pendiente) return 1
  if (!panorama.data || !atender.data) return 0
  const v = delCampo(campoId, panorama.data, atender.data)
  const campos = puedeVer(membresia, 'campos')
  const hoy = hoyLocal()
  const tareas = tareasParaAtender(tareasQ.data ?? [], hoy, user?.id ?? null, esDueno(membresia))
  return cosasParaHoy(campos ? v.potreros : [], veePlata(membresia) ? v.vencimientos : [], campos ? v.sinRecorrer : [], undefined, tareas, hoy).length
}

