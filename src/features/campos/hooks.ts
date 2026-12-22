import { useCallback } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import * as api from '@/features/campos/api'
import type { TablesUpdate } from '@/lib/supabase/types'
import { useEmpresa } from '@/features/empresa/use-empresa'
import { usePermiso } from '@/features/empresa/use-permiso'
import { usoVisible } from '@/features/campos/use-campo-mapa'

export const useCampos = () =>
  useQuery({ queryKey: ['campos'], queryFn: api.listCampos })

// La cuenta va en la clave (Lau, 10/12): con varias cuentas, o si entra otra persona, nunca se muestran los campos
// de otra (Campos decía «Todavía no hay campos» buscando el campo elegido entre los de la cuenta anterior).
export function useCamposConPotreros() {
  const empresaId = useEmpresa().data?.empresa_id ?? null
  return useQuery({
    queryKey: ['campos-con-potreros', empresaId],
    queryFn: api.listCamposConPotreros,
    enabled: !!empresaId,
  })
}

/**
 * Qué se muestra de cada potrero, igual en la compu y en el celular (CAM-02). Las cabezas son ciertas cuando se ve
 * Hacienda y la cuenta ya tiene animales cargados: recién ahí un potrero «ganadero» con 0 cabezas se muestra
 * descansando. Sin eso se respeta el estado que se eligió a mano.
 */
export function useUsoVisible() {
  const hacienda = usePermiso('hacienda')
  const { data } = useCamposConPotreros()
  const ciertas = hacienda.ve && (data ?? []).some((c) => c.totalCabezas > 0)
  return useCallback((p: Parameters<typeof usoVisible>[0]) => usoVisible(p, ciertas), [ciertas])
}

export const useCampo = (id: string) =>
  useQuery({
    queryKey: ['campo', id],
    queryFn: () => api.getCampo(id),
    enabled: !!id,
  })

// Sin campo elegido no hay nada que pedir: la consulta salía con
// `campo_id=eq.` vacío y Postgres la rechazaba con un 400 ("invalid input
// syntax for type uuid"). No rompía nada visible, pero ensuciaba la consola y
// gastaba un viaje en cada apertura del diálogo de carga.
export const usePotreros = (campoId: string) =>
  useQuery({
    queryKey: ['potreros-campo', campoId],
    queryFn: () => api.listPotreros(campoId),
    enabled: !!campoId,
  })

export function useCrearCampo() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: api.crearCampo,
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['campos'] })
      qc.invalidateQueries({ queryKey: ['campos-con-potreros'] })
    },
  })
}

export function useActualizarCampo() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: api.actualizarCampo,
    onSuccess: (_d, vars) => {
      qc.invalidateQueries({ queryKey: ['campos'] })
      qc.invalidateQueries({ queryKey: ['campo', vars.id] })
      qc.invalidateQueries({ queryKey: ['campos-con-potreros'] })
    },
  })
}

export function useCrearPotrero(campoId: string) {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: api.crearPotrero,
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['potreros-campo', campoId] })
      qc.invalidateQueries({ queryKey: ['campo-mapa', campoId] })
      qc.invalidateQueries({ queryKey: ['campos'] })
      qc.invalidateQueries({ queryKey: ['campos-con-potreros'] })
      qc.invalidateQueries({ queryKey: ['potreros'] }) // dropdown del alta de animal
      qc.invalidateQueries({ queryKey: ['panorama-inicio'] })
    },
  })
}

export function useActualizarPotreroMapa(campoId: string) {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: api.actualizarPotreroMapa,
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['campo-mapa', campoId] })
      qc.invalidateQueries({ queryKey: ['potreros-campo', campoId] })
      qc.invalidateQueries({ queryKey: ['campos-con-potreros'] })
      qc.invalidateQueries({ queryKey: ['panorama-inicio'] })
      qc.invalidateQueries({ queryKey: ['potrero-detalle'] })
    },
  })
}

export function useActualizarPotrero(campoId: string) {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: api.actualizarPotrero,
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['potreros-campo', campoId] })
      qc.invalidateQueries({ queryKey: ['campo-mapa', campoId] })
      qc.invalidateQueries({ queryKey: ['potreros'] })
      qc.invalidateQueries({ queryKey: ['campos-con-potreros'] })
      qc.invalidateQueries({ queryKey: ['panorama-inicio'] })
      qc.invalidateQueries({ queryKey: ['potrero-detalle'] })
    },
  })
}

// ===== Geometría =====

export function useSetCampoContorno(campoId: string) {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (contorno: api.LatLng[] | null) =>
      api.setCampoContorno(campoId, contorno),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['campos-con-potreros'] })
      qc.invalidateQueries({ queryKey: ['campo', campoId] })
      qc.invalidateQueries({ queryKey: ['campo-mapa', campoId] })
    },
  })
}

export function useSetPotreroPoligono(campoId: string) {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (vars: { potreroId: string; poligono: api.LatLng[] | null }) =>
      api.setPotreroPoligono(vars.potreroId, vars.poligono),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['potreros-campo', campoId] })
      qc.invalidateQueries({ queryKey: ['campo-mapa', campoId] })
      qc.invalidateQueries({ queryKey: ['campos-con-potreros'] })
    },
  })
}

// ===== Infraestructura =====

export const useInfraestructura = (campoId: string) =>
  useQuery({
    queryKey: ['infraestructura', campoId],
    queryFn: () => api.listInfraestructura(campoId),
    enabled: !!campoId,
  })

export function useCrearInfraestructura(campoId: string) {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: api.crearInfraestructura,
    onSuccess: () =>
      qc.invalidateQueries({ queryKey: ['infraestructura', campoId] }),
  })
}

export function useActualizarInfraestructura(campoId: string) {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (vars: {
      id: string
      patch: TablesUpdate<'infraestructura'>
    }) => api.actualizarInfraestructura(vars.id, vars.patch),
    onSuccess: () =>
      qc.invalidateQueries({ queryKey: ['infraestructura', campoId] }),
  })
}

export function useBorrarInfraestructura(campoId: string) {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: api.borrarInfraestructura,
    onSuccess: () =>
      qc.invalidateQueries({ queryKey: ['infraestructura', campoId] }),
  })
}

// ===== Lotes =====

export const useLotesDeCampo = (campoId: string) =>
  useQuery({
    queryKey: ['lotes-campo', campoId],
    queryFn: () => api.listLotes(campoId),
    enabled: !!campoId,
  })

/** Lotes del campo con composición (categorías) y dispersión (potreros). */
export const useLotesReparto = (campoId: string) =>
  useQuery({
    queryKey: ['lotes-reparto', campoId],
    queryFn: () => api.getLotesDelCampo(campoId),
    enabled: !!campoId,
  })

export function useCrearLote(campoId: string) {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: api.crearLote,
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['lotes-campo', campoId] })
      qc.invalidateQueries({ queryKey: ['campos-con-potreros'] })
    },
  })
}

export function useActualizarLote(campoId: string) {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (vars: { id: string; patch: TablesUpdate<'lote'> }) =>
      api.actualizarLote(vars.id, vars.patch),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['lotes-campo', campoId] }),
  })
}

export function useBorrarLote(campoId: string) {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: api.borrarLote,
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['lotes-campo', campoId] })
      qc.invalidateQueries({ queryKey: ['campos-con-potreros'] })
    },
  })
}

export function useAsignarAnimalesALote(campoId: string) {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (vars: { loteId: string | null; animalIds: string[] }) =>
      api.asignarAnimalesALote(vars.loteId, vars.animalIds),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['lotes-campo', campoId] })
      qc.invalidateQueries({ queryKey: ['lotes-reparto', campoId] })
      qc.invalidateQueries({ queryKey: ['campos-con-potreros'] })
      qc.invalidateQueries({ queryKey: ['panorama-inicio'] })
    },
  })
}
