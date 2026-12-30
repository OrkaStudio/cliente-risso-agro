/** Lo que el que paga tiene en Troppero: cuánto lleva anotado y cuál de sus campos mostrar. */
import { useQuery } from '@tanstack/react-query'
import type { CampoMapa, LatLng } from '@/features/mapa/reglas'
import { supabase } from '@/lib/supabase/client'

export function useAnotado(empresa: string | undefined) {
  return useQuery({
    queryKey: ['anotado-en-troppero', empresa],
    enabled: !!empresa,
    staleTime: 60_000,
    queryFn: async () => {
      const contar = async (soloWhatsapp: boolean) => {
        // Lo anulado no cuenta, como en Plata.
        let q = supabase.from('movimiento_financiero').select('id', { count: 'exact', head: true }).eq('empresa_id', empresa!).neq('estado', 'anulado')
        if (soloWhatsapp) q = q.eq('canal', 'whatsapp')
        const { count, error } = await q
        if (error) throw error
        return count ?? 0
      }
      const deCampo = async (tabla: 'recorrida' | 'lluvia') => {
        const { count, error } = await supabase.from(tabla).select('id', { count: 'exact', head: true }).eq('empresa_id', empresa!).eq('canal', 'whatsapp')
        if (error) throw error
        return count ?? 0
      }
      const pendientes = async () => {
        const { count, error } = await supabase.from('movimiento_financiero').select('id', { count: 'exact', head: true }).eq('empresa_id', empresa!).eq('estado', 'pendiente').not('fecha_vencimiento', 'is', null)
        if (error) throw error
        return count ?? 0
      }
      const [plata, agenda, ...wa] = await Promise.all([contar(false), pendientes(), contar(true), deCampo('recorrida'), deCampo('lluvia')])
      return { plata, agenda, whatsapp: wa.reduce((s, x) => s + x, 0) }
    },
  })
}

/** El campo con más potreros dibujados: es el que más se reconoce. */
export const elMasDibujado = (campos: CampoMapa[] | undefined): CampoMapa | undefined => [...(campos ?? [])].sort((a, b) => dibujados(b).length - dibujados(a).length)[0]
export const seVe = (c: CampoMapa) => !!c.contorno || dibujados(c).length > 0
export const dibujados = (c: CampoMapa) => c.potreros.filter((p): p is typeof p & { poligono: LatLng[] } => !!p.poligono && p.poligono.length >= 3)
