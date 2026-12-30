import { useQuery } from '@tanstack/react-query'
import { hoyLocal } from '@/lib/fecha'
import { supabase } from '@/lib/supabase/client'
import { todasLasFilas } from '@/lib/todas-las-filas'
import type { EventoHacienda, Labor } from './historia'
import type { Lluvia, Observacion } from './panorama'

// Lo que se cargó de un campo, para Campos de la compu y del celular.

/** Una fecha `n` días antes de `hoy` (AAAA-MM-DD). */
export const antes = (hoy: string, n: number) => new Date(Date.parse(hoy) - n * 86_400_000).toISOString().slice(0, 10)
export const ddmm = (f: string) => `${f.slice(8, 10)}/${f.slice(5, 7)}`
const diaAR = (iso: string) => new Date(Date.parse(iso) - 3 * 3600_000).toISOString().slice(0, 10)

/** Lo que se cargó del campo: movimientos (días), recorridas (pasto y agua) y lluvia. */
export function useDatosDelCampo(empresaId: string, campoId: string, potreroIds: string[]) {
  return useQuery({
    queryKey: ['campo-datos', campoId, potreroIds.join(',')],
    enabled: !!empresaId && !!campoId,
    queryFn: async () => {
      const desde = antes(hoyLocal(), 365)
      const [movs, obs, ll, hac, lab] = await Promise.all([
        // Los eventos son uno por animal: pasan las 1000 y la base corta ahí sin avisar («Entró 1 vaca», 30/12).
        todasLasFilas((a, b) => supabase.from('evento').select('animal_id, fecha, datos').eq('empresa_id', empresaId).eq('tipo', 'movimiento').order('id').range(a, b)),
        potreroIds.length ? supabase.from('observacion_potrero').select('potrero_id, created_at, pasto, agua, electrico, novedad, created_by, canal').in('potrero_id', potreroIds).order('created_at', { ascending: false }).limit(500) : Promise.resolve({ data: [], error: null }),
        supabase.from('lluvia').select('fecha, mm').eq('campo_id', campoId).gte('fecha', desde),
        // Ronda 7: las altas, ventas y muertes de los animales de estos potreros, y las altas que se deshicieron.
        potreroIds.length ? todasLasFilas((a, b) => supabase.from('evento').select('tipo, fecha, datos, nota, created_at, created_by, canal, animal!inner(categoria, potrero_id)').in('tipo', ['alta', 'baja', 'nota']).in('animal.potrero_id', potreroIds).gte('fecha', desde).order('created_at', { ascending: false }).order('id').range(a, b)) : [],
        potreroIds.length ? supabase.from('labor_potrero').select('potrero_id, fecha, tipo, cultivo, nota, kg_cosechados, created_by, canal').in('potrero_id', potreroIds).order('fecha', { ascending: false }).limit(300) : Promise.resolve({ data: [], error: null }),
      ])
      if (lab.error) throw lab.error
      if (obs.error) throw obs.error
      if (ll.error) throw ll.error
      return {
        movimientos: movs.map((e) => {
          const d = (e.datos ?? {}) as Record<string, unknown>
          return {
            animalId: e.animal_id,
            fecha: e.fecha,
            origen: (d.potrero_origen_id as string) ?? null,
            destino: (d.potrero_destino_id as string) ?? null,
            origenNombre: (d.potrero_origen as string) ?? null,
            destinoNombre: (d.potrero_destino as string) ?? null,
          }
        }),
        labores: (lab.data ?? []).map((l): Labor => ({ potreroId: l.potrero_id, fecha: l.fecha, tipo: l.tipo, cultivo: l.cultivo, nota: l.nota, kg: l.kg_cosechados, createdBy: l.created_by, canal: l.canal })),
        // El día en hora argentina (a la noche, el UTC ya es mañana).
        observaciones: (obs.data ?? []).map((o): Observacion => ({ potreroId: o.potrero_id, fecha: diaAR(o.created_at), pasto: o.pasto, agua: o.agua, electrico: o.electrico, novedad: o.novedad, createdBy: o.created_by, canal: o.canal, createdAt: o.created_at })),
        hacienda: hac.flatMap((e): EventoHacienda[] => {
          const d = (e.datos ?? {}) as Record<string, unknown>
          const a = e.animal as unknown as { categoria: string; potrero_id: string | null } | null
          if (!a?.potrero_id) return []
          const tipo = e.tipo === 'alta' ? 'alta' : e.tipo === 'baja' ? 'baja' : d.deshace && /alta/i.test(e.nota ?? '') ? 'deshecha' : null
          if (!tipo) return []
          return [{ potreroId: a.potrero_id, tipo, categoria: a.categoria, motivo: (d.motivo as string) ?? (d.estado as string) ?? null, fecha: e.fecha, createdAt: e.created_at, createdBy: e.created_by, canal: e.canal }]
        }),
        lluvias: (ll.data ?? []) as Lluvia[],
      }
    },
  })
}

