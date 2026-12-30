import { useQuery } from '@tanstack/react-query'
import { useState } from 'react'
import { supabase } from '@/lib/supabase/client'
import { todasLasFilas } from '@/lib/todas-las-filas'
import { loCargado, type Crudo, type EventoCrudo } from './lo-cargado'

const DIAS = 7
const LIMITE = 60

/**
 * Lo que se cargó en la cuenta los últimos días (bot y app), para «Lo que se cargó» del Inicio. Cada sección sólo si
 * la persona la ve (permisos, 13/11): lo que no ve no se pide.
 */
export function useLoCargado({ empresaId, ve }: { empresaId: string; campoId?: string | null; ve: { campos: boolean; hacienda: boolean; plata: boolean } }) {
  return useQuery({
    queryKey: ['lo-cargado', empresaId, ve.campos, ve.hacienda, ve.plata],
    enabled: !!empresaId,
    staleTime: 60_000,
    queryFn: async (): Promise<Crudo> => {
      const desde = new Date(Date.now() - DIAS * 86_400_000).toISOString()
      const nada = Promise.resolve({ data: [] as never[], error: null })
      const [ev, ob, ll, mf, lb] = await Promise.all([
        ve.hacienda
          ? // Uno por animal: una carga de hacienda pasa las 1000 y la base corta ahí («Entraron 82 vacas» y eran 150, 30/12).
            todasLasFilas((a, b) => supabase.from('evento').select('id, tipo, datos, nota, created_at, created_by, canal, animal_id, animal!inner(categoria, potrero_id, potrero(nombre, campo_id))').eq('empresa_id', empresaId).in('tipo', ['alta', 'baja', 'movimiento', 'sanidad']).gte('created_at', desde).order('created_at', { ascending: false }).order('id').range(a, b))
          : ([] as never[]),
        ve.campos
          ? supabase.from('observacion_potrero').select('id, created_at, created_by, canal, pasto, agua, electrico, novedad, potrero_id, potrero!inner(nombre, campo_id)').eq('empresa_id', empresaId).gte('created_at', desde).order('created_at', { ascending: false }).limit(LIMITE)
          : nada,
        ve.campos ? supabase.from('lluvia').select('id, created_at, created_by, canal, mm, campo_id, campo(nombre)').eq('empresa_id', empresaId).gte('created_at', desde).order('created_at', { ascending: false }).limit(LIMITE) : nada,
        ve.plata
          ? supabase.from('movimiento_financiero').select('id, created_at, created_by, canal, tipo, estado, monto, descripcion, contraparte, fecha_vencimiento, campo_id').eq('empresa_id', empresaId).neq('estado', 'anulado').gte('created_at', desde).order('created_at', { ascending: false }).order('fecha_vencimiento').limit(LIMITE)
          : nada,
        ve.campos ? supabase.from('labor_potrero').select('id, created_at, created_by, canal, tipo, cultivo, potrero_id, potrero!inner(nombre, campo_id)').eq('empresa_id', empresaId).gte('created_at', desde).order('created_at', { ascending: false }).limit(LIMITE) : nada,
      ])
      for (const r of [ob, ll, mf, lb]) if (r.error) throw r.error
      type Pot = { nombre: string; campo_id: string | null } | null
      return {
        eventos: ev.map((e): EventoCrudo => {
          const a = e.animal as unknown as { categoria: string; potrero_id: string | null; potrero: Pot }
          return { id: e.id, tipo: e.tipo, datos: (e.datos ?? null) as Record<string, unknown> | null, nota: e.nota, created_at: e.created_at, created_by: e.created_by, canal: e.canal, animal_id: e.animal_id, categoria: a.categoria, potreroId: a.potrero_id, potrero: a.potrero?.nombre ?? null, campoId: a.potrero?.campo_id ?? null }
        }),
        observaciones: (ob.data ?? []).map((o) => {
          const p = o.potrero as unknown as Pot
          return { id: o.id, created_at: o.created_at, created_by: o.created_by, canal: o.canal, pasto: o.pasto, agua: o.agua, electrico: o.electrico, novedad: o.novedad, potreroId: o.potrero_id, potrero: p?.nombre ?? '', campoId: p?.campo_id ?? null }
        }),
        lluvias: (ll.data ?? []).map((l) => ({ id: l.id, created_at: l.created_at, created_by: l.created_by, canal: l.canal, mm: Number(l.mm), campoId: l.campo_id, campo: (l.campo as unknown as { nombre: string } | null)?.nombre ?? null })),
        movimientos: (mf.data ?? []).map((m) => ({ id: m.id, created_at: m.created_at, created_by: m.created_by, canal: m.canal, tipo: m.tipo, estado: m.estado, monto: Number(m.monto), descripcion: m.descripcion, contraparte: m.contraparte, fecha_vencimiento: m.fecha_vencimiento, campoId: m.campo_id })),
        labores: (lb.data ?? []).map((l) => {
          const p = l.potrero as unknown as Pot
          return { id: l.id, created_at: l.created_at, created_by: l.created_by, canal: l.canal, tipo: l.tipo, cultivo: l.cultivo, potreroId: l.potrero_id, potrero: p?.nombre ?? '', campoId: p?.campo_id ?? null }
        }),
      }
    },
  })
}

/** Las filas del campo elegido, listas para mostrar. */
export function useFilasCargadas(args: Parameters<typeof useLoCargado>[0]) {
  const q = useLoCargado(args)
  return { ...q, filas: q.data ? loCargado(q.data, args.campoId ?? null) : [] }
}

/**
 * La visita anterior (Lau, muestra C: «desde la última vez que abriste la app»). Se guarda en este navegador: la
 * primera vez que se abre el Inicio después de media hora, la última visita pasa a ser la anterior. Sin guardado
 * (ventana privada), null: cuenta lo de hoy.
 */
export function useVisitaAnterior(userId: string | null, empresaId: string): string | null {
  const [anterior] = useState<string | null>(() => {
    if (!userId || !empresaId) return null
    const clave = `troppero-visita:${userId}:${empresaId}`
    const ahora = new Date().toISOString()
    try {
      const v = JSON.parse(localStorage.getItem(clave) ?? 'null') as { anterior: string | null; ultima: string } | null
      if (!v) {
        localStorage.setItem(clave, JSON.stringify({ anterior: null, ultima: ahora }))
        return null
      }
      if (Date.now() - Date.parse(v.ultima) > 30 * 60_000) {
        localStorage.setItem(clave, JSON.stringify({ anterior: v.ultima, ultima: ahora }))
        return v.ultima
      }
      localStorage.setItem(clave, JSON.stringify({ ...v, ultima: ahora }))
      return v.anterior
    } catch {
      return null
    }
  })
  return anterior
}
