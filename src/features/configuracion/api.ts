import { textoInvitacion } from '@/features/acceso/invitacion-textos'
import { useAuth } from '@/features/auth/auth-context'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import type { Niveles, Rol } from '@/features/empresa/secciones'
import { supabase } from '@/lib/supabase/client'
import { formatearCelularAR } from '@/lib/telefono'
import { nombrePersona } from './nombre-persona'

/** Alguien de la empresa: ya entra (userId) o está invitado y no aceptó (invitacionId). */
export type Persona = {
  userId: string | null
  invitacionId: string | null
  nombre: string
  /** Ni la base ni tu cuenta tienen un nombre: se muestra «Sin nombre cargado» (CFG-06). */
  sinNombre: boolean
  /** E.164 sin «+» (549…). */
  /** Null si su cuenta no tiene celular (una cuenta vieja que entraba por mail). */
  celular: string | null
  rol: string
  /** El nivel en cada sección (null = el dueño, todo). */
  niveles: Niveles | null
  /** «app» o «whatsapp» (sólo manda por WhatsApp). */
  acceso: string
  desde: string
  venceAt: string | null
  token: string | null
  soyYo: boolean
  /** La invitación la rechazó (desde el bot, si ya usaba Troppero en otra cuenta). */
  rechazada: boolean
}

export function usePersonas(activo: boolean) {
  const { user } = useAuth()
  return useQuery({
    queryKey: ['personas'],
    enabled: activo,
    queryFn: async (): Promise<Persona[]> => {
      const { data, error } = await supabase.rpc('personas_de_empresa')
      if (error) throw error
      return (data ?? []).map((p) => ({
        userId: p.user_id,
        invitacionId: p.invitacion_id,
        // Tu fila, si la base no tiene tu nombre: el de tu cuenta o tu mail (CFG-06).
        ...nombrePersona(p.nombre, p.soy_yo ? user : null),
        celular: p.celular?.replace(/\D/g, '') || null,
        rol: p.rol,
        niveles: (p.niveles as Niveles | null) ?? null,
        acceso: p.acceso,
        desde: p.desde,
        venceAt: p.vence_at,
        token: p.token,
        soyYo: p.soy_yo,
        rechazada: p.rechazada ?? false,
      }))
    },
  })
}

export function useInvitar() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async (x: { nombre: string; celular: string; rol: Rol; niveles: Niveles; acceso: 'app' | 'whatsapp' }) => {
      const { data, error } = await supabase.rpc('crear_invitacion', { p_celular: x.celular, p_nombre: x.nombre, p_rol: x.rol, p_niveles: x.niveles, p_acceso: x.acceso })
      if (error) throw error
      return data
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ['personas'] }),
  })
}

export function useCambiarNiveles() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async (x: { userId: string; niveles: Niveles }) => {
      const { error } = await supabase.rpc('cambiar_niveles', { p_user: x.userId, p_niveles: x.niveles })
      if (error) throw error
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ['personas'] }),
  })
}

export function useQuitarPersona() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async (p: Pick<Persona, 'userId' | 'invitacionId'>) => {
      const { error } = await supabase.rpc('quitar_persona', { p_user: p.userId, p_invitacion: p.invitacionId })
      if (error) throw error
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ['personas'] }),
  })
}

/** El nombre de quien usa la cuenta (lo usa el asistente para saludar). */
export function useCambiarNombre() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async (nombre: string) => {
      const { error } = await supabase.auth.updateUser({ data: { nombre: nombre.trim() } })
      if (error) throw error
    },
    // Tu nombre también se ve en Personas.
    onSuccess: () => qc.invalidateQueries({ queryKey: ['personas'] }),
  })
}

/** El link de la invitación y el WhatsApp ya escrito para mandarlo. */
export function linkInvitacion(token: string) {
  return `${window.location.origin}/invitacion/${token}`
}
export function whatsappInvitacion(p: { celular: string | null; nombre: string; empresa: string; token: string }) {
  // Muestra C (Lau, 05/12): corto, el campo en negrita y el link una sola vez; la tarjeta la arma la vista previa.
  const texto = textoInvitacion({ nombre: p.nombre, empresa: p.empresa, link: linkInvitacion(p.token) })
  // Sin número, WhatsApp abre para elegir a quién mandárselo.
  return `https://wa.me/${p.celular ?? ''}?text=${encodeURIComponent(texto)}`
}

/**
 * Invitado «Solo por WhatsApp»: no hay link a la app. El dueño le manda el número
 * de Troppero; con su primer mensaje el bot le arma la cuenta y lo vincula.
 */
export function whatsappInvitacionBot(p: { celular: string; nombre: string; empresa: string; bot: string }) {
  const texto = `Hola ${p.nombre.split(' ')[0]}, te sumé a ${p.empresa} en Troppero. No necesitás bajarte nada: mandale cualquier mensaje a este número de WhatsApp y empezás: https://wa.me/${p.bot}`
  return `https://wa.me/${p.celular}?text=${encodeURIComponent(texto)}`
}

/** «+54 9 2244 42-9015» para mostrar un número guardado como 549…, con la característica bien cortada. */
export function celularLindo(c: string | null) {
  return c ? formatearCelularAR(`+${c.replace(/\D/g, '')}`) : null
}

// ---------------------------------------------------------------- Desde cuándo está en la cuenta (CFG-02)

/**
 * Desde cuándo está en esta cuenta: su fila de `miembro_empresa`, la misma fecha que
 * Personas muestra para cada uno. No el alta del usuario en Auth, que puede ser
 * anterior a la cuenta. La RLS (`miembro_select`) deja leer sólo la fila propia.
 */
export function useMiAlta(userId: string | undefined, empresaId: string | undefined) {
  return useQuery({
    queryKey: ['mi-alta', userId, empresaId],
    enabled: !!userId && !!empresaId,
    staleTime: Infinity,
    queryFn: async (): Promise<string | null> => {
      const { data, error } = await supabase.from('miembro_empresa').select('created_at').eq('user_id', userId!).eq('empresa_id', empresaId!).maybeSingle()
      if (error) throw error
      return data?.created_at ?? null
    },
  })
}

// ---------------------------------------------------------------- Baja (Lau, 13/11)

export type Baja = { id: number; pedidaAt: string; borrarDesde: string }

/** La baja en curso de la empresa, si hay (la ve sólo el dueño). */
export function useBaja(empresaId: string | undefined) {
  return useQuery({
    queryKey: ['baja', empresaId],
    enabled: !!empresaId,
    queryFn: async (): Promise<Baja | null> => {
      const { data, error } = await supabase.from('baja').select('id, pedida_at, borrar_desde').eq('empresa_id', empresaId!).is('deshecha_at', null).maybeSingle()
      if (error) throw error
      return data ? { id: data.id, pedidaAt: data.pedida_at, borrarDesde: data.borrar_desde } : null
    },
  })
}

export function usePedirBaja(empresaId: string | undefined) {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async () => {
      const { error } = await supabase.rpc('pedir_baja')
      if (error) throw error
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ['baja', empresaId] }),
  })
}

export function useDeshacerBaja(empresaId: string | undefined) {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async () => {
      const { error } = await supabase.rpc('deshacer_baja')
      if (error) throw error
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ['baja', empresaId] }),
  })
}
