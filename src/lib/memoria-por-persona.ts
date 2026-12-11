import { queryClient } from '@/lib/query-client'

/**
 * Lo que la app guardó en memoria es de quien estaba (Lau, 10/12: salió de Orka Pruebas, entró como
 * Grancar y Campos buscaba Malujaje entre los campos de la otra cuenta: «Todavía no hay campos»; y
 * podía mostrar campos ajenos). Al salir, o si entra otra persona, se borra todo.
 */
let persona: string | null | undefined

/** Quién está al abrir la app: no borra nada. */
export function personaInicial(userId: string | null) {
  if (persona === undefined) persona = userId
}

/** Entró o salió alguien: si no es la misma persona, se olvida lo de la anterior. */
export function olvidarSiCambioDePersona(userId: string | null) {
  if (persona !== undefined && persona !== userId) queryClient.clear()
  persona = userId
}
