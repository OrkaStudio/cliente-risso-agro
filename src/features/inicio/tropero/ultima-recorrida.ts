import { useQuery } from '@tanstack/react-query'
import { supabase } from '@/lib/supabase/client'
import type { Database } from '@/lib/supabase/types'
import { errorDeBase } from '@/lib/error-de-base'

// «Última recorrida» en el Inicio (INI-03, auditoría del 7/12): la tarjeta sólo bajaba
// la página. Ahora abre la recorrida: qué se vio en cada potrero y cuáles quedaron
// para mirar. Lo puro va acá para probarlo sin base.

type Enums = Database['public']['Enums']

export type ObservacionVista = {
  id: string
  potreroId: string
  potrero: string
  agua: Enums['agua_estado'] | null
  pasto: Enums['pasto_estado'] | null
  electrico: Enums['electrico_estado'] | null
  cultivo: Enums['cultivo_obs_estado'] | null
  conteo: number | null
  enTratamiento: boolean
  novedad: string | null
}

export type UltimaRecorrida = {
  /** AAAA-MM-DD de la recorrida más nueva (puede haber una por campo ese día). */
  fecha: string
  campos: string[]
  /** Quién la mandó y por dónde (la primera de ese día). */
  createdBy: string | null
  canal: string | null
  observaciones: ObservacionVista[]
}

export type Visto = { texto: string; tono: 'problema' | 'atencion' | 'bien' }

const AGUA: Record<Enums['agua_estado'], Visto> = {
  llena: { texto: 'Aguada llena', tono: 'bien' },
  normal: { texto: 'Agua normal', tono: 'bien' },
  baja: { texto: 'Aguada bajando', tono: 'atencion' },
  seca: { texto: 'Sin agua', tono: 'problema' },
}
const PASTO: Record<Enums['pasto_estado'], Visto> = {
  abundante: { texto: 'Pasto abundante', tono: 'bien' },
  normal: { texto: 'Pasto normal', tono: 'bien' },
  escaso: { texto: 'Pasto justo', tono: 'atencion' },
  pelado: { texto: 'Sin pasto', tono: 'problema' },
}
const ELECTRICO: Record<Enums['electrico_estado'], Visto> = {
  ok: { texto: 'Eléctrico bien', tono: 'bien' },
  cortado: { texto: 'Eléctrico cortado', tono: 'problema' },
}
const CULTIVO: Record<Enums['cultivo_obs_estado'], Visto> = {
  bien: { texto: 'Cultivo bien', tono: 'bien' },
  regular: { texto: 'Cultivo regular', tono: 'atencion' },
  mal: { texto: 'Cultivo en problemas', tono: 'problema' },
}

/** Lo que se vio en un potrero, en palabras cortas y en el orden de la recorrida (agua, pasto, eléctrico…). */
export function loQueSeVio(o: ObservacionVista): Visto[] {
  const v: Visto[] = []
  if (o.agua) v.push(AGUA[o.agua])
  if (o.pasto) v.push(PASTO[o.pasto])
  if (o.electrico) v.push(ELECTRICO[o.electrico])
  if (o.cultivo) v.push(CULTIVO[o.cultivo])
  if (o.conteo != null && o.conteo > 0) v.push({ texto: `Contó ${o.conteo} ${o.conteo === 1 ? 'animal' : 'animales'}`, tono: 'bien' })
  if (o.enTratamiento) v.push({ texto: 'Animales en tratamiento', tono: 'atencion' })
  return v
}

const PESO = { problema: 0, atencion: 1, bien: 2 } as const

/** Primero los potreros con problemas, después los de atención y al final los que estaban bien; a igual cosa, por nombre (1A, 2A, 11B). */
export function ordenarObservaciones(obs: ObservacionVista[]): ObservacionVista[] {
  const peor = (o: ObservacionVista) => Math.min(2, ...loQueSeVio(o).map((x) => PESO[x.tono]))
  return [...obs].sort((a, b) => peor(a) - peor(b) || a.potrero.localeCompare(b.potrero, 'es', { numeric: true }))
}

const DIAS = ['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado']
const MESES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre']

/** «Martes 9 de diciembre». */
export function fechaDeRecorrida(fecha: string): string {
  const [a, m, d] = fecha.split('-').map(Number)
  const f = new Date(a!, m! - 1, d!)
  const dia = DIAS[f.getDay()]!
  return `${dia.charAt(0).toUpperCase()}${dia.slice(1)} ${d} de ${MESES[m! - 1]}`
}

/**
 * La última recorrida (del campo elegido o de todos): las del día más nuevo y lo que se
 * anotó de cada potrero. Se pide recién al abrir el panel: el Inicio no espera por esto.
 */
export const useUltimaRecorrida = (campoId: string | null, abierto: boolean) =>
  useQuery({
    queryKey: ['inicio', 'ultima-recorrida', campoId],
    enabled: abierto,
    queryFn: async (): Promise<UltimaRecorrida | null> => {
      let q = supabase
        .from('recorrida')
        .select('id, fecha, created_by, canal, campo:campo_id(nombre)')
        .order('fecha', { ascending: false })
        .order('created_at', { ascending: false })
        .limit(20)
      if (campoId) q = q.eq('campo_id', campoId)
      const { data: recs, error } = await q
      if (error) throw errorDeBase(error)
      const fecha = recs?.[0]?.fecha
      if (!fecha) return null
      const delDia = (recs ?? []).filter((r) => r.fecha === fecha)
      const { data: obs, error: eObs } = await supabase
        .from('observacion_potrero')
        .select('id, potrero_id, agua, pasto, electrico, cultivo, conteo, en_tratamiento, novedad, potrero:potrero_id(nombre)')
        .in('recorrida_id', delDia.map((r) => r.id))
      if (eObs) throw errorDeBase(eObs)
      const campos = [...new Set(delDia.map((r) => (r.campo as { nombre: string } | null)?.nombre).filter((x): x is string => !!x))]
      return {
        fecha,
        campos,
        createdBy: delDia[0]!.created_by,
        canal: delDia[0]!.canal,
        observaciones: ordenarObservaciones(
          (obs ?? []).map((o) => ({
            id: o.id,
            potreroId: o.potrero_id,
            potrero: (o.potrero as { nombre: string } | null)?.nombre ?? 'Potrero',
            agua: o.agua,
            pasto: o.pasto,
            electrico: o.electrico,
            cultivo: o.cultivo,
            conteo: o.conteo,
            enTratamiento: o.en_tratamiento,
            novedad: o.novedad?.trim() || null,
          })),
        ),
      }
    },
  })
